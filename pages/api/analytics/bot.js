// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// POST /api/analytics/bot — Registro de visitas de bots/crawlers.
//
// Lo llama el middleware (server-side, vía waitUntil) cuando el User-Agent
// de una petición de página es un bot conocido: los crawlers no ejecutan
// el JS de la analítica pasiva, así que esta es su única vía de registro.
//
// La clasificación se REPITE aquí desde el User-Agent recibido: el body
// nunca trae el nombre del bot, así nadie puede inyectar métricas falsas
// con un nombre inventado (el riesgo residual es inflar conteos con UAs
// de bot reales; es solo métrica interna, sin PII ni dinero de por medio).
//
// Los bots NO crean sesión ni entran a las dimensiones de navegador / OS /
// dispositivo (esas son de sesiones humanas): se guardan en page_analytics
// con visitor_type = 'bot', bot_name y pageCategory = 'bot'.
import { randomBytes } from 'crypto'
import { turso } from '@/lib/turso'
import { classifyBot } from '@/lib/analytics/bots'

let columnsEnsured = false

async function ensureBotColumns() {
  if (columnsEnsured) return
  for (const ddl of [
    "ALTER TABLE page_analytics ADD COLUMN visitor_type TEXT DEFAULT 'human'",
    'ALTER TABLE page_analytics ADD COLUMN bot_name TEXT',
  ]) {
    try {
      await turso.execute(ddl)
    } catch {
      /* la columna ya existe */
    }
  }
  columnsEnsured = true
}

function cleanPath(value) {
  const raw = String(value || '/')
    .split('?')[0]
    .split('#')[0]
  return raw.slice(0, 300) || '/'
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const body = req.body || {}
  const userAgent = String(body.userAgent || req.headers['user-agent'] || '').slice(0, 250)
  const bot = classifyBot(userAgent)
  if (!bot) return res.status(204).end()

  const forwarded = req.headers['x-forwarded-for']
  const ipAddress = forwarded ? String(forwarded).split(',')[0].trim().slice(0, 45) : null

  try {
    await ensureBotColumns()
    await turso.execute({
      sql: `INSERT INTO page_analytics
              (id, "userId", "sessionId", "pagePath", "pageTitle", "pageCategory",
               "timeOnPage", "scrollDepth", bounce, "exitPage",
               "ipAddress", "userAgent", "referrerUrl", "conversionEvent", "conversionValue", "createdAt",
               visitor_type, bot_name)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [
        randomBytes(16).toString('hex'),
        null,
        null,
        cleanPath(body.path),
        '',
        'bot',
        0,
        0,
        0,
        0,
        ipAddress,
        userAgent || null,
        '',
        null,
        null,
        new Date().toISOString(),
        'bot',
        bot.name,
      ],
    })
    return res.status(200).json({ ok: true, bot: bot.name, category: bot.category })
  } catch (err) {
    console.error('[analytics.bot] error:', err)
    return res.status(500).json({ error: 'No se pudo registrar el bot' })
  }
}
