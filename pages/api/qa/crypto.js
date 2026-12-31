/**
 * QA-only EVM crypto payment flow.
 *
 * POST { action: "quote", network, asset }
 * POST { action: "confirm", quoteId, txHash }
 *
 * This endpoint never creates bookings, tickets, referrals, partner events,
 * revenue records, or customer notifications. It writes only to
 * qa_crypto_payments and is disabled unless explicitly enabled in a TESTNET
 * environment.
 */
import { turso } from '@/lib/turso'
import { WALLETS } from '@/lib/crypto/addresses'
import { isMockAddress } from '@/lib/crypto/networks'
import { isCryptoAsset } from '@/lib/crypto/tokens'
import { getMxnRate, quoteAmount } from '@/lib/crypto/rates'
import { verifyPaymentForServer } from '@/lib/crypto/verify'
import { checkRateLimit, rateLimitHeaders } from '@/lib/booking/rateLimit'

export const config = { runtime: 'nodejs' }

const NETWORKS = ['ETHEREUM', 'BASE', 'ARBITRUM', 'OPTIMISM']
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/
const QUOTE_TTL_MS = 30 * 60 * 1000

let schemaReady = null
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await turso.execute({
        sql: `CREATE TABLE IF NOT EXISTS qa_crypto_payments (
          id TEXT PRIMARY KEY,
          network TEXT NOT NULL,
          asset TEXT NOT NULL,
          wallet TEXT NOT NULL,
          fiat_total REAL NOT NULL,
          crypto_amount TEXT NOT NULL,
          base_units TEXT NOT NULL,
          rate_mxn REAL NOT NULL,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING',
          tx_hash TEXT,
          confirmed_at TEXT
        )`,
        args: [],
      })
      await turso.execute({
        sql: `CREATE UNIQUE INDEX IF NOT EXISTS idx_qa_crypto_network_tx
              ON qa_crypto_payments(network, tx_hash) WHERE tx_hash IS NOT NULL`,
        args: [],
      })
    })().catch((error) => {
      schemaReady = null
      throw error
    })
  }
  return schemaReady
}

function qaEnabled() {
  return (
    process.env.CRYPTO_QA_ENABLED === 'true' &&
    process.env.CRYPTO_CHAIN_MODE === 'TESTNET' &&
    (process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV !== 'production')
  )
}

function respondError(res, status, error, code) {
  return res.status(status).json({ ok: false, error, ...(code ? { code } : {}) })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return respondError(res, 405, 'Method not allowed')
  }
  if (!qaEnabled()) {
    return respondError(res, 404, 'QA crypto flow is not enabled', 'QA_DISABLED')
  }

  const rl = await checkRateLimit(req)
  if (!rl.allowed) {
    return res.status(429).json({
      ok: false,
      error: rl.message || 'Demasiadas solicitudes. Intenta más tarde.',
      retryAfter: rl.remainingSeconds,
      ...rateLimitHeaders(rl),
    })
  }

  const body = req.body || {}
  await ensureSchema()

  if (body.action === 'quote') {
    const network = String(body.network || '').toUpperCase()
    const asset = body.asset
    if (!NETWORKS.includes(network)) return respondError(res, 400, 'Red no soportada')
    if (!isCryptoAsset(asset) || !['ETH', 'USDC'].includes(asset)) {
      return respondError(res, 400, 'En QA solo se aceptan ETH o USDC')
    }
    const wallet = WALLETS.find((item) => item.network === network)
    if (!wallet?.address) return respondError(res, 503, 'Wallet de recepción no configurada')

    try {
      const rateMxn = await getMxnRate(asset)
      const amount = quoteAmount(10, asset, rateMxn)
      const now = new Date()
      const expiresAt = new Date(now.getTime() + QUOTE_TTL_MS)
      const id = crypto.randomUUID()
      await turso.execute({
        sql: `INSERT INTO qa_crypto_payments
          (id, network, asset, wallet, fiat_total, crypto_amount, base_units,
           rate_mxn, created_at, expires_at, status)
          VALUES (?, ?, ?, ?, 10, ?, ?, ?, ?, ?, 'PENDING')`,
        args: [
          id,
          network,
          asset,
          wallet.address,
          amount.cryptoAmount,
          amount.baseUnits,
          rateMxn,
          now.toISOString(),
          expiresAt.toISOString(),
        ],
      })
      return res.status(200).json({
        ok: true,
        quoteId: id,
        network,
        asset,
        fiatTotal: 10,
        fiatCurrency: 'MXN',
        cryptoAmount: amount.cryptoAmount,
        wallet: wallet.address,
        expiresAt: expiresAt.toISOString(),
        note: 'Pago de QA: no genera reservas ni tickets.',
      })
    } catch (error) {
      console.error('[qa.crypto.quote]', error)
      return respondError(res, 503, 'No se pudo generar la cotización')
    }
  }

  if (body.action === 'confirm') {
    const quoteId = String(body.quoteId || '')
    const txHash = String(body.txHash || '').trim()
    if (!/^[0-9a-f-]{36}$/i.test(quoteId)) return respondError(res, 400, 'Cotización inválida')
    if (!TX_HASH_RE.test(txHash)) return respondError(res, 400, 'Hash de transacción inválido')

    const result = await turso.execute({
      sql: 'SELECT * FROM qa_crypto_payments WHERE id = ? LIMIT 1',
      args: [quoteId],
    })
    const row = result.rows[0]
    if (!row) return respondError(res, 404, 'Cotización no encontrada')
    if (
      String(row.status) === 'CONFIRMED' &&
      String(row.tx_hash).toLowerCase() === txHash.toLowerCase()
    ) {
      return res
        .status(200)
        .json({ ok: true, confirmed: true, idempotent: true, status: 'CONFIRMED' })
    }
    if (String(row.status) !== 'PENDING')
      return respondError(res, 409, 'Esta cotización ya fue utilizada')
    if (Date.parse(String(row.expires_at)) < Date.now())
      return respondError(res, 410, 'La cotización expiró')

    const network = String(row.network)
    if (!NETWORKS.includes(network)) return respondError(res, 400, 'Red inválida')
    const wallet = WALLETS.find((item) => item.network === network)
    if (!wallet?.address || wallet.address.toLowerCase() !== String(row.wallet).toLowerCase()) {
      return respondError(res, 409, 'La wallet de la cotización ya no coincide')
    }
    if (isMockAddress(String(row.wallet))) {
      return respondError(res, 409, 'La wallet de la cotización no es válida para QA')
    }

    const verified = await verifyPaymentForServer({
      network,
      address: String(row.wallet),
      txHash,
      allowMock: false,
      expected: {
        asset: String(row.asset),
        minBaseUnits: ((BigInt(String(row.base_units)) * 97n) / 100n).toString(),
        notBeforeUnix: Math.floor(Date.parse(String(row.created_at)) / 1000) - 120,
      },
    })
    if (!verified.confirmed) {
      const status = verified.status === 'ERROR' ? 502 : 402
      return res.status(status).json({
        ok: false,
        confirmed: false,
        status: verified.status,
        error: verified.message,
      })
    }

    try {
      const updated = await turso.execute({
        sql: `UPDATE qa_crypto_payments
              SET status = 'CONFIRMED', tx_hash = ?, confirmed_at = ?
              WHERE id = ? AND status = 'PENDING' AND tx_hash IS NULL`,
        args: [txHash.toLowerCase(), new Date().toISOString(), quoteId],
      })
      if (Number(updated.rowsAffected || 0) !== 1) {
        const current = await turso.execute({
          sql: 'SELECT status, tx_hash FROM qa_crypto_payments WHERE id = ? LIMIT 1',
          args: [quoteId],
        })
        const saved = current.rows[0]
        if (
          String(saved?.status) === 'CONFIRMED' &&
          String(saved?.tx_hash).toLowerCase() === txHash.toLowerCase()
        ) {
          return res
            .status(200)
            .json({ ok: true, confirmed: true, idempotent: true, status: 'CONFIRMED' })
        }
        return respondError(res, 409, 'La cotización ya fue procesada')
      }
      return res.status(200).json({
        ok: true,
        confirmed: true,
        status: 'CONFIRMED',
        fiatTotal: 10,
        fiatCurrency: 'MXN',
        network,
        asset: String(row.asset),
        txHash: txHash.toLowerCase(),
        note: 'QA confirmado. No se creó ninguna reserva ni ticket.',
      })
    } catch (error) {
      console.error('[qa.crypto.confirm.persist]', error)
      return respondError(
        res,
        409,
        'No se pudo registrar el resultado de QA; consulta el estado antes de reintentar'
      )
    }
  }

  return respondError(res, 400, 'Acción no válida')
}
