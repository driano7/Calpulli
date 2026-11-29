// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX
// POST /api/webhooks/brevo — Webhook transaccional de Brevo.
//
// Brevo avisa el destino final de cada correo (entregado, rebote duro o
// suave, bloqueado, spam...). Aquí se guarda en email_log ligado por el
// provider_id (messageId) que se registró al enviar, para poder mostrar en
// el panel si el correo de una reserva llegó o rebotó.
//
// Seguridad: si BREVO_WEBHOOK_SECRET está en el entorno, se exige como
// ?token= en la URL registrada en Brevo. Sin secreto, solo se actualizan
// filas cuyo messageId ya existe (nadie puede inventar estados).
import { turso } from '@/lib/turso'

// Evento de Brevo -> estado guardado.
const EVENT_STATUS = {
  delivered: 'delivered',
  hardBounce: 'bounced',
  softBounce: 'soft_bounced',
  blocked: 'blocked',
  invalid: 'invalid',
  spam: 'spam',
  deferred: 'deferred',
  opened: 'opened',
  click: 'clicked',
  unsubscribed: 'unsubscribed',
}

// Qué tan "fuerte" es un estado: un rebote nunca debe pisarse con un
// "abierto" tardío, y "entregado" no debe pisarse con eventos menores.
const PRIORITY = {
  bounced: 5,
  invalid: 5,
  blocked: 5,
  spam: 4,
  soft_bounced: 4,
  delivered: 3,
  deferred: 2,
  unsubscribed: 2,
  opened: 1,
  clicked: 1,
}

let schemaReady = false
async function ensureSchema() {
  if (schemaReady) return
  const alters = [
    'ALTER TABLE email_log ADD COLUMN booking_reference TEXT',
    'ALTER TABLE email_log ADD COLUMN delivery_status TEXT',
    'ALTER TABLE email_log ADD COLUMN delivery_event TEXT',
    'ALTER TABLE email_log ADD COLUMN delivery_at TEXT',
  ]
  for (const sql of alters) {
    try {
      await turso.execute(sql)
    } catch {
      /* la columna ya existe */
    }
  }
  schemaReady = true
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const secret = process.env.BREVO_WEBHOOK_SECRET
  if (secret && req.query.token !== secret) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  try {
    await ensureSchema()
    const events = Array.isArray(req.body) ? req.body : [req.body]
    for (const ev of events) {
      const status = EVENT_STATUS[ev?.event]
      const messageId = String(ev?.messageId || ev?.['message-id'] || '').trim()
      if (!status || !messageId) continue

      const found = await turso.execute({
        sql: 'SELECT id, delivery_status FROM email_log WHERE provider_id IN (?, ?) LIMIT 1',
        args: [messageId, `<${messageId.replace(/^<|>$/g, '')}>`],
      })
      const row = found.rows[0]
      if (!row) continue

      const currentPriority = PRIORITY[row.delivery_status] || 0
      if ((PRIORITY[status] || 0) < currentPriority) continue

      await turso.execute({
        sql: 'UPDATE email_log SET delivery_status = ?, delivery_event = ?, delivery_at = ? WHERE id = ?',
        args: [status, String(ev.event), new Date().toISOString(), row.id],
      })
    }
    return res.status(200).json({ ok: true })
  } catch (error) {
    // Brevo reintenta si no recibe 200: se registra y se responde ok para no
    // perder el webhook por un error pasajero de BD.
    console.error('[brevo webhook] error:', error)
    return res.status(200).json({ ok: false })
  }
}
