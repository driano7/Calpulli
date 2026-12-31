// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
/**
 * POST /api/qa/crypto
 *
 * Flujo de QA aislado para verificar un pago real de 10 MXN en testnet.
 * No crea bookings, tickets, conversiones, atribuciones ni notificaciones.
 * Requiere CRYPTO_QA_ENABLED=true y un bearer token privado.
 */
import { timingSafeEqual } from 'crypto'
import { turso } from '@/lib/turso'
import { WALLETS } from '@/lib/crypto/addresses'
import { getMxnRate, quoteAmount } from '@/lib/crypto/rates'
import { createQuote, getQuote, consumeQuote, fingerprintItems } from '@/lib/crypto/quotes'
import { verifyPaymentForServer } from '@/lib/crypto/verify'

export const config = { runtime: 'nodejs' }

const QA_TOTAL_MXN = 10
const QA_NETWORKS = ['ETHEREUM', 'BASE', 'ARBITRUM', 'OPTIMISM']
const QA_FINGERPRINT = fingerprintItems([
  { experienceId: '__calpulli_crypto_qa_10mxn__', peopleCount: 1 },
])

function secureTokenMatch(received, expected) {
  if (typeof received !== 'string' || typeof expected !== 'string') return false
  const a = Buffer.from(received)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function isQaEnvironment() {
  const previewOrLocal =
    process.env.VERCEL_ENV === 'preview' ||
    (process.env.NODE_ENV !== 'production' && !process.env.VERCEL_ENV)
  return (
    process.env.CRYPTO_QA_ENABLED === 'true' &&
    process.env.NEXT_PUBLIC_CHAIN_MODE !== 'MAINNET' &&
    previewOrLocal
  )
}

async function ensureQaSchema() {
  await turso.execute({
    sql: `CREATE TABLE IF NOT EXISTS crypto_qa_payments (
      id TEXT PRIMARY KEY,
      quote_id TEXT NOT NULL UNIQUE,
      network TEXT NOT NULL,
      asset TEXT NOT NULL,
      wallet TEXT NOT NULL,
      fiat_total REAL NOT NULL,
      crypto_amount TEXT NOT NULL,
      tx_hash TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    args: [],
  })
}

async function getQaPayment(quoteId) {
  const result = await turso.execute({
    sql: 'SELECT * FROM crypto_qa_payments WHERE quote_id = ?',
    args: [quoteId],
  })
  const row = result.rows[0]
  if (!row) return null
  return {
    id: String(row.id),
    quoteId: String(row.quote_id),
    network: String(row.network),
    asset: String(row.asset),
    wallet: String(row.wallet),
    fiatTotal: Number(row.fiat_total),
    cryptoAmount: String(row.crypto_amount),
    txHash: String(row.tx_hash),
    status: String(row.status),
    createdAt: String(row.created_at),
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!isQaEnvironment()) {
    return res.status(404).json({ error: 'QA crypto flow is not enabled in this environment.' })
  }

  const expectedToken = process.env.CRYPTO_QA_TOKEN
  const receivedToken = String(req.headers.authorization || '').replace(/^Bearer\\s+/i, '')
  if (!expectedToken || !secureTokenMatch(receivedToken, expectedToken)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const { action } = req.body || {}

  if (action === 'quote') {
    const network = String(req.body?.network || 'BASE').toUpperCase()
    if (!QA_NETWORKS.includes(network)) {
      return res.status(400).json({ error: 'Unsupported testnet network' })
    }
    const wallet = WALLETS.find((entry) => entry.network === network)
    if (!wallet?.address) {
      return res.status(503).json({ error: 'Testnet receiving wallet is not configured' })
    }

    try {
      const rateMxn = await getMxnRate('ETH')
      const amount = quoteAmount(QA_TOTAL_MXN, 'ETH', rateMxn)
      const quote = await createQuote({
        network,
        asset: 'ETH',
        wallet: wallet.address,
        fiatTotal: QA_TOTAL_MXN,
        cryptoAmount: amount.cryptoAmount,
        baseUnits: amount.baseUnits,
        rateMxn,
        fingerprint: QA_FINGERPRINT,
        partnerId: null,
        ttlMinutes: 30,
      })
      return res.status(200).json({
        ok: true,
        mode: 'QA_TESTNET',
        quoteId: quote.id,
        network,
        asset: 'ETH',
        wallet: wallet.address,
        fiatTotal: QA_TOTAL_MXN,
        fiatCurrency: 'MXN',
        cryptoAmount: quote.cryptoAmount,
        expiresAt: quote.expiresAt,
        instructions:
          'Send the exact quoted ETH amount on the selected testnet. This is not a booking.',
      })
    } catch (error) {
      console.error('[crypto.qa] quote failed:', error)
      return res.status(502).json({ error: 'Could not create QA quote' })
    }
  }

  if (action === 'status') {
    const quoteId = String(req.body?.quoteId || '')
    if (!quoteId) return res.status(400).json({ error: 'Missing quoteId' })
    try {
      await ensureQaSchema()
      const payment = await getQaPayment(quoteId)
      return res.status(200).json({ ok: true, payment })
    } catch (error) {
      console.error('[crypto.qa] status failed:', error)
      return res.status(500).json({ error: 'Could not read QA payment status' })
    }
  }

  if (action === 'confirm') {
    const quoteId = String(req.body?.quoteId || '')
    const txHash = String(req.body?.txHash || '').trim()
    if (!quoteId || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return res
        .status(400)
        .json({ error: 'A valid quoteId and EVM transaction hash are required' })
    }

    try {
      await ensureQaSchema()
      const existing = await getQaPayment(quoteId)
      if (existing) return res.status(200).json({ ok: true, payment: existing, idempotent: true })

      const reusedHash = await turso.execute({
        sql: 'SELECT quote_id FROM crypto_qa_payments WHERE tx_hash = ?',
        args: [txHash],
      })
      if (reusedHash.rows.length) {
        return res
          .status(409)
          .json({ error: 'This transaction hash was already used for another QA quote' })
      }

      const quote = await getQuote(quoteId)
      if (
        !quote ||
        quote.fiatTotal !== QA_TOTAL_MXN ||
        quote.fingerprint !== QA_FINGERPRINT ||
        quote.asset !== 'ETH' ||
        !QA_NETWORKS.includes(quote.network)
      ) {
        return res.status(400).json({ error: 'Invalid QA quote' })
      }
      if (quote.consumedAt) {
        return res.status(409).json({ error: 'This QA quote has already been used' })
      }
      if (Date.parse(quote.expiresAt) <= Date.now()) {
        return res.status(410).json({ error: 'QA quote expired; create a new quote' })
      }

      const verification = await verifyPaymentForServer({
        network: quote.network,
        address: quote.wallet,
        txHash,
        expected: {
          asset: 'ETH',
          minBaseUnits: quote.baseUnits,
          notBeforeUnix: Math.floor(Date.parse(quote.createdAt) / 1000) - 120,
        },
      })
      if (!verification.confirmed) {
        return res.status(402).json({
          ok: false,
          status: verification.status,
          error: verification.message,
        })
      }

      const consumed = await consumeQuote(quote.id, txHash)
      if (!consumed) {
        const raced = await getQaPayment(quoteId)
        if (raced) return res.status(200).json({ ok: true, payment: raced, idempotent: true })
        return res.status(409).json({ error: 'QA quote was consumed by another request' })
      }

      const payment = {
        id: crypto.randomUUID(),
        quoteId: quote.id,
        network: quote.network,
        asset: quote.asset,
        wallet: quote.wallet,
        fiatTotal: QA_TOTAL_MXN,
        cryptoAmount: quote.cryptoAmount,
        txHash,
        status: 'CONFIRMED',
        createdAt: new Date().toISOString(),
      }
      await turso.execute({
        sql: `INSERT INTO crypto_qa_payments
          (id, quote_id, network, asset, wallet, fiat_total, crypto_amount, tx_hash, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          payment.id,
          payment.quoteId,
          payment.network,
          payment.asset,
          payment.wallet,
          payment.fiatTotal,
          payment.cryptoAmount,
          payment.txHash,
          payment.status,
          payment.createdAt,
        ],
      })
      return res.status(200).json({ ok: true, payment })
    } catch (error) {
      console.error('[crypto.qa] confirmation failed:', error)
      return res.status(500).json({ error: 'Could not confirm QA payment' })
    }
  }

  return res.status(400).json({ error: 'Unknown action. Use quote, confirm, or status.' })
}
