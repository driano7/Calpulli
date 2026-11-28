// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX
// POST /api/partners/dashboard/payment-link
// Genera una liga de pago de Stripe (Payment Link) para el socio:
//  - mode 'quote': cotización nueva (journey, fecha, personas). El precio se
//    calcula en el servidor con el descuento de invitado del socio y la
//    metadata replica la del checkout: al pagarse, el webhook crea la
//    reserva con su atribución (o /confirm al volver el cliente).
//  - mode 'booking': cobra una reserva existente del socio que está
//    pendiente de pago (p. ej. efectivo). La metadata trae booking_id y al
//    pagarse el webhook marca esa reserva como pagada.
// Solo socios con permiso 'links' (OWNER/MANAGER/STAFF).
import { getStripeClient } from '@/lib/stripe'
import { turso } from '@/lib/turso'
import { JOURNEYS } from '@/data/journeysData'
import { getPartnerContext, partnerApiError } from '@/lib/partners/authGuard'
import { ensurePartnerAccountSchema } from '@/lib/partners/accounts'
import { priceForExperience } from '@/lib/partners'
import { applyDiscount } from '@/lib/partners/pricing'

export const config = { runtime: 'nodejs' }

const getBaseUrl = (req) => {
  const origin = req.headers.origin
  if (origin) return origin
  return process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
}

const tourTitleFor = (experienceId) => {
  const journey = JOURNEYS.find((j) => j.experience === String(experienceId))
  return journey ? journey.title_es || journey.title_en || 'Journey' : `Experience ${experienceId}`
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  try {
    await ensurePartnerAccountSchema()
    const ctx = await getPartnerContext(req, {
      requestedPartnerId: typeof req.body?.partnerId === 'string' ? req.body.partnerId : null,
      action: 'links',
    })
    const partner = ctx.partner
    const stripe = getStripeClient()
    const baseUrl = getBaseUrl(req)
    const mode = req.body?.mode === 'booking' ? 'booking' : 'quote'

    let amountMxn
    let productName
    let metadata
    let redirectUrl

    if (mode === 'booking') {
      const bookingId = String(req.body?.bookingId || '')
      if (!bookingId) return res.status(400).json({ error: 'Falta bookingId' })
      const found = await turso.execute({
        sql: `SELECT b.id, b.total_amount, b.payment_status, b.booking_reference
              FROM bookings b
              JOIN booking_attributions a ON a.booking_id = b.id
              WHERE b.id = ? AND a.partner_id = ?
              LIMIT 1`,
        args: [bookingId, ctx.partnerId],
      })
      const booking = found.rows[0]
      if (!booking) {
        return res.status(404).json({ error: 'Reserva no encontrada para este socio' })
      }
      if (booking.payment_status === 'paid') {
        return res.status(409).json({ error: 'Esa reserva ya está pagada' })
      }
      amountMxn = Number(booking.total_amount) || 0
      productName = `Calpulli — Reserva ${booking.booking_reference}`
      metadata = {
        source: 'calpulli-payment-link',
        booking_id: String(booking.id),
        partner_ref: partner.referralCode,
        partner_id: partner.id,
      }
      redirectUrl = `${baseUrl}/bookings`
    } else {
      const { experienceId, date, time, customerName } = req.body || {}
      const peopleCount = Math.max(1, Number(req.body?.peopleCount) || 1)
      const participantNames = Array.isArray(req.body?.participantNames)
        ? req.body.participantNames.map((n) => String(n || '').trim()).filter(Boolean)
        : []
      const unit = priceForExperience(experienceId)
      if (!experienceId || !unit) {
        return res.status(400).json({ error: 'Journey inválido' })
      }
      const discountedUnit = applyDiscount(unit, partner.guestDiscountPct).finalAmount
      amountMxn = discountedUnit * peopleCount
      productName = tourTitleFor(experienceId)
      metadata = {
        source: 'calpulli-payment-link',
        locale: 'es',
        ...(customerName ? { customer_name: String(customerName) } : {}),
        partner_ref: partner.referralCode,
        partner_id: partner.id,
        partner_discount_pct: String(partner.guestDiscountPct),
        items: JSON.stringify([
          {
            experienceId: String(experienceId),
            date: date || '',
            time: time || '',
            peopleCount,
            participantNames,
          },
        ]),
      }
      redirectUrl = `${baseUrl}/checkout?status=success&session_id={CHECKOUT_SESSION_ID}`
    }

    if (!amountMxn || amountMxn <= 0) {
      return res.status(400).json({ error: 'Monto inválido' })
    }

    const link = await stripe.paymentLinks.create({
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'mxn',
            unit_amount: Math.round(amountMxn * 100),
            product_data: { name: productName },
          },
        },
      ],
      metadata,
      payment_intent_data: { metadata },
      after_payment: { type: 'redirect', redirect: { url: redirectUrl } },
    })

    return res.status(200).json({ url: link.url, paymentLinkId: link.id, amountMxn, mode })
  } catch (err) {
    // Errores del guard de socios traen .status; los de Stripe se muestran
    // tal cual (p. ej. si a la llave restringida le falta un permiso).
    if (err && typeof err === 'object' && 'status' in err) {
      return partnerApiError(res, err)
    }
    console.error('[partners.payment-link] error:', err)
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'No se pudo crear la liga de pago',
    })
  }
}
