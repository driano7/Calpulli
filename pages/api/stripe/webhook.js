// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX
import { getStripeClient } from '@/lib/stripe'
import { findBookingsByStripeSession, markBookingPaidFromStripe } from '@/lib/booking/turso'
import { transitionAttribution, resolvePartnerForRequest } from '@/lib/partners'
import { persistBookings, registerReferralConversions } from './confirm'
import { notifyBooking } from '@/lib/mail/bookingNotice'

export const config = { runtime: 'nodejs', api: { bodyParser: false } }

// Stripe firma el payload CRUDO: con el bodyParser de Next el cuerpo llega
// parseado y constructEvent no puede verificar la firma (webhook muerto).
async function readRawBody(req) {
  const chunks = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  return Buffer.concat(chunks)
}

// Webhook de Stripe. Idempotente por stripe_session_id:
// (1) si /api/stripe/confirm no creó las reservas (el cliente pagó y no
//     volvió), este webhook las crea desde la metadata de la sesión;
// (2) reversa comisiones en reembolsos.

/**
 * Red de seguridad (2026-11-28): crea las reservas de una sesión pagada
 * cuando /api/stripe/confirm no corrió. También cobra las ligas de pago:
 * con metadata.booking_id marca pagada la reserva existente (era efectivo)
 * en vez de crear una nueva. Idempotente por stripe_session_id.
 */
async function ensureBookingsFromWebhook(checkout, req) {
  let meta = checkout.metadata || {}
  const paymentIntentId =
    typeof checkout.payment_intent === 'string'
      ? checkout.payment_intent
      : checkout.payment_intent?.id || null

  // Las ligas de pago guardan la metadata también en el PaymentIntent:
  // si la sesión no la trae, se lee de ahí.
  if (!meta.booking_id && !meta.items && paymentIntentId) {
    try {
      const stripe = getStripeClient()
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId)
      if (pi?.metadata && (pi.metadata.booking_id || pi.metadata.items)) {
        meta = { ...pi.metadata, ...meta }
      }
    } catch (err) {
      console.error('[stripe.webhook] no se pudo leer el PaymentIntent:', err)
    }
  }

  // Liga de pago sobre una reserva existente (p. ej. era en efectivo).
  if (meta.booking_id) {
    const updated = await markBookingPaidFromStripe({
      bookingId: meta.booking_id,
      stripeSessionId: checkout.id,
      paymentIntentId,
      amountTotal:
        typeof checkout.amount_total === 'number' ? checkout.amount_total / 100 : null,
    })
    if (updated) {
      try {
        await transitionAttribution({
          bookingId: meta.booking_id,
          toStatus: 'CONFIRMED',
          reason: `Stripe payment link ${checkout.id}`,
          eventType: 'BOOKING_CONFIRMED',
        })
      } catch (err) {
        console.error('[stripe.webhook] attribution confirm failed:', err)
      }
    }
    return { bookingLinked: updated }
  }

  const existing = await findBookingsByStripeSession(checkout.id)
  if (existing.length > 0) return { alreadyBooked: existing.length }

  let items = []
  try {
    items = JSON.parse(meta.items || '[]')
  } catch {
    items = []
  }
  if (!Array.isArray(items) || items.length === 0) {
    console.log('[stripe.webhook] sesión sin metadata de items:', checkout.id)
    return { skipped: 'no items metadata' }
  }

  const customerEmail =
    meta.customer_email || checkout.customer_details?.email || checkout.customer_email || ''
  const customerName = meta.customer_name || checkout.customer_details?.name || ''
  const currency = String(checkout.currency || 'mxn').toUpperCase()
  const partner = await resolvePartnerForRequest(req, {
    referralCode: meta.partner_ref || undefined,
  })

  await persistBookings({
    items: items.map((item) => ({
      experienceId: item.experienceId,
      date: item.date,
      time: item.time,
      peopleCount: Math.max(1, Number(item.peopleCount) || 1),
      customerName,
      participantNames: Array.isArray(item.participantNames) ? item.participantNames : [],
    })),
    userId: null,
    customerName,
    customerEmail,
    customerPhone: null,
    paymentMethod: 'card',
    currency,
    stripe: { sessionId: checkout.id, paymentIntentId },
    responsiblePosition: Number(meta.responsible_position) || 1,
    partner,
    partnerSource: 'PARTNER_LINK',
    attributionMeta: {},
  })

  const bookings = await findBookingsByStripeSession(checkout.id)

  let participantEmails
  try {
    const metaEmails = JSON.parse(meta.participant_emails || meta.guest_emails || '[]')
    if (Array.isArray(metaEmails) && metaEmails.length) participantEmails = metaEmails
  } catch {
    /* metadata sin emails */
  }

  for (const booking of bookings) {
    await notifyBooking(booking, {
      paymentMethod: 'card',
      customerPhone: null,
      userEmail: customerEmail || null,
      userId: null,
      locale: meta.locale === 'en' ? 'en' : 'es',
      participantEmails,
    })
  }

  await registerReferralConversions(bookings, {
    userId: null,
    sessionId: checkout.id,
    paymentIntentId,
    currency,
  })

  return { created: bookings.length }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Fase de pruebas: manda el secreto del sandbox (_TEST); el de
  // producción (sin sufijo) entra en el paso live.
  const webhookSecret =
    process.env.STRIPE_WEBHOOK_SECRET_TEST || process.env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    return res.status(200).json({ received: true, skipped: 'no webhook secret' })
  }

  const signature = req.headers['stripe-signature']
  if (!signature || Array.isArray(signature)) {
    return res.status(400).json({ error: 'Missing stripe-signature header' })
  }

  const stripe = getStripeClient()

  let event
  try {
    const rawBody = await readRawBody(req)
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (err) {
    console.error('stripe.webhook signature error:', err)
    return res.status(400).json({ error: 'Invalid signature' })
  }

  if (event.type === 'checkout.session.completed') {
    const checkout = event.data.object
    if (checkout.payment_status !== 'paid') {
      return res.status(200).json({ received: true })
    }
    try {
      const result = await ensureBookingsFromWebhook(checkout, req)
      console.log('stripe.webhook checkout.session.completed', checkout.id, result)
      return res.status(200).json({ received: true, confirmed: true, ...result })
    } catch (err) {
      console.error('[stripe.webhook fallback] error:', err)
      // 500 a propósito: Stripe reintenta el evento hasta que la reserva exista.
      return res.status(500).json({ error: 'Webhook fallback failed' })
    }
  }

  // Reembolsos: reversal proporcional (full -> REVERSED con motivo).
  if (event.type === 'charge.refunded' || event.type === 'charge.refund.updated') {
    try {
      const charge = event.data.object
      const paymentIntentId =
        typeof charge.payment_intent === 'string'
          ? charge.payment_intent
          : charge.payment_intent?.id || null
      const refundedCents = Number(charge.amount_refunded || 0) // centavos MXN
      if (paymentIntentId && refundedCents > 0) {
        // Localizar bookings por payment_intent via stripe_session lookup:
        // la session id no viaja en el charge; buscamos por intent en Turso.
        const { turso } = await import('@/lib/turso')
        const found = await turso.execute({
          sql: `SELECT id, total_amount, currency FROM bookings WHERE stripe_payment_intent_id = ?`,
          args: [paymentIntentId],
        })
        for (const row of found.rows) {
          const refundedAmount = refundedCents / 100
          await transitionAttribution({
            bookingId: row.id,
            toStatus: 'REVERSED',
            reason: `Stripe refund ${charge.id}`,
            refundedAmount,
            eventType: 'BOOKING_REFUNDED',
          })
        }
      }
    } catch (err) {
      console.error('[stripe.webhook refund] error:', err)
    }
    return res.status(200).json({ received: true })
  }

  return res.status(200).json({ received: true })
}
