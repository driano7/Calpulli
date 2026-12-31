import { getStripeClient, resolveStripeSecretKey, isStripeTestKey } from '@/lib/stripe'
import {
  createBookingInTurso,
  findBookingsByStripeSession,
  findParticipantsByReference,
  countBookingsByExperienceAndIdentity,
} from '@/lib/booking/turso'
import { checkRateLimit, rateLimitHeaders } from '@/lib/booking/rateLimit'
import { recordConversion } from '@/lib/referrals'
import { notifyBooking } from '@/lib/mail/bookingNotice'
import { getSessionUser } from '@/lib/auth'
import { getSessionOptional } from '@/lib/auth/session'
import { isLuchaDateValid } from '@/lib/db/schema'
import {
  resolvePartnerForRequest,
  priceForExperience,
  createAttribution,
  recordPartnerEvent,
  attributionMetaFromRequest,
} from '@/lib/partners'
import { applyDiscount } from '@/lib/partners/pricing'
import { getEditorialJourneyItems, EDITORIAL_JOURNEY_MESSAGE } from '@/lib/journeys/editorialPolicy'

function bearerToken(req) {
  const header = req.headers.authorization
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim() || null
  }
  return null
}

/** WhatsApp: al menos 10 dígitos (MX local o con lada). */
function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits : null
}

/**
 * Crea las reservas en Turso (fuente de verdad) y devuelve los tickets con QR.
 * Idempotente: si la sesión de Stripe ya generó reservas, las devuelve tal cual.
 */
export async function persistBookings({
  items,
  userId,
  customerName,
  customerEmail,
  customerPhone,
  currency,
  paymentMethod,
  stripe,
  responsiblePosition = 1,
  partner = null,
  partnerSource = 'PARTNER_LINK',
  attributionMeta = {},
}) {
  const created = []
  for (const item of items) {
    // Server-side price recalculation: client unitPrice is never trusted.
    // Original = public MXN price × people; partner discount applied here.
    const peopleCount = Math.max(1, Number(item.peopleCount) || 1)
    const originalUnit = priceForExperience(item.experienceId)
    const discountedUnit = partner
      ? applyDiscount(originalUnit, partner.guestDiscountPct).finalAmount
      : originalUnit
    const booking = await createBookingInTurso({
      experienceId: item.experienceId,
      userId,
      date: item.date,
      time: item.time,
      peopleCount,
      totalAmount: discountedUnit * peopleCount,
      currency,
      customerName: item.customerName || customerName,
      // Un ticket por persona: cada quien con su codigo y su QR.
      participants: (Array.isArray(item.participantNames) && item.participantNames.length
        ? item.participantNames
        : [item.customerName || customerName]
      )
        .map((name) => (typeof name === 'string' ? name.trim() : ''))
        .filter(Boolean)
        .map((name) => ({ name })),
      responsiblePosition,
      customerEmail: userId ? customerEmail : null,
      customerPhone: customerPhone || null,
      paymentMethod: paymentMethod || 'card',
      specialRequests: item.specialRequests || null,
      stripeSessionId: stripe?.sessionId || null,
      stripePaymentIntentId: stripe?.paymentIntentId || null,
      paid: paymentMethod !== 'cash',
    })
    // Partner attribution: UNIQUE(booking_id) makes retries/webhooks idempotent.
    if (partner) {
      try {
        const status = paymentMethod === 'cash' ? 'PENDING' : 'CONFIRMED'
        await createAttribution({
          bookingId: booking.id,
          partner,
          source: partnerSource,
          originalAmount: originalUnit * peopleCount,
          currency: currency || 'MXN',
          status,
          placement: attributionMeta.placement || null,
          campaign: attributionMeta.campaign || null,
        })
        if (status === 'CONFIRMED') {
          await recordPartnerEvent({
            partner,
            eventType: 'BOOKING_CONFIRMED',
            eventKey: `${booking.id}:BOOKING_CONFIRMED`,
          })
        }
      } catch (err) {
        console.error('[partners] attribution failed:', err)
      }
    }
    created.push(booking)
  }
  return created
}

export const config = { runtime: 'nodejs' }

// ─── MOCK MODE ────────────────────────────────────────────────────────────────
// Si la session_id empieza con "mock_cs_", no consultamos Stripe: simulamos que
// el pago fue exitoso y creamos los bookings directamente (tickets con QR).
const isMockSession = (sessionId) =>
  typeof sessionId === 'string' && sessionId.startsWith('mock_cs_')

const createMockBookings = (sessionId, user) => {
  // En el mock, los items se pasan en el query/body porque no hay sesión real de Stripe.
  // El checkout mock redirige a /checkout?status=success&session_id=... y el cliente
  // re-envía los items del carrito en el body de confirm.
  return { mock: true }
}
// ───────────────────────────────────────────────────────────────────────────────

/** Atribuye las conversiones a los referidos que trajeron al cliente. */
export async function registerReferralConversions(
  bookings,
  { userId, sessionId, paymentIntentId, currency }
) {
  for (const booking of bookings) {
    try {
      await recordConversion({
        bookingId: booking.id,
        referredUserId: userId,
        stripeSessionId: sessionId,
        paymentIntentId,
        amount: booking.totalAmount ?? 0,
        currency,
        status: booking.status,
      })
    } catch (error) {
      console.error('[referrals] conversión no registrada:', error)
    }
  }
}

/**
 * Las reservas leídas de la base (findBookingsByStripeSession) traen la forma
 * de consulta: startDate/startTime, sin tickets ni date/time. El cliente
 * (boleto padre y guardado local) espera la forma completa. Aquí se unifica
 * la respuesta de /confirm venga del camino que venga.
 */
async function enrichBookingsForClient(bookings) {
  const enriched = []
  for (const b of bookings || []) {
    let tickets = Array.isArray(b.tickets) ? b.tickets : []
    if (!tickets.length && b.bookingReference) {
      try {
        tickets = await findParticipantsByReference(b.bookingReference)
      } catch {
        tickets = []
      }
    }
    enriched.push({
      ...b,
      id: b.id ?? b.bookingId ?? null,
      date: b.date || (b.startDate ? String(b.startDate).slice(0, 10) : ''),
      time: b.time || b.startTime || '',
      peopleCount: b.peopleCount ?? b.guests ?? 1,
      tickets,
    })
  }
  return enriched
}

// Convierte la sesión de Stripe en bookings persistidos (tickets con QR).
// Soporta dos paths:
//  - Autenticado: Authorization Bearer + session.user.id -> userId real
//  - Invitado: sin token, con guestEmail/guestName + participantNames -> guest_<random> (no guarda PII más allá del ticket temporal, pero sí genera métricas)
export default async function handler(req, res) {
  // Rate limiting: proteger contra bots/crapping (máx. 50 reservas / 10 min por IP)
  const rl = await checkRateLimit(req)
  if (!rl.allowed) {
    return res.status(429).json({
      error: rl.message || 'Demasiadas solicitudes. Intenta de nuevo más tarde.',
      blocked: rl.reason === 'blocked',
      retryAfter: rl.remainingSeconds,
      ...rateLimitHeaders(rl),
    })
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const session = await getSessionOptional(req)
  const {
    sessionId,
    items,
    guestEmail,
    guestName,
    participantNamesMap,
    currency,
    acquisitionChannel,
    paymentMethod,
    customerPhone,
    guestPhone,
    responsiblePosition,
    locale = 'es',
  } = req.body || {}

  if (typeof sessionId !== 'string' || !sessionId) {
    return res.status(400).json({ error: 'Falta session_id' })
  }

  if (getEditorialJourneyItems(items).length > 0) {
    return res.status(400).json({ error: EDITORIAL_JOURNEY_MESSAGE[locale === 'en' ? 'en' : 'es'] })
  }

  // Límite de fecha Lucha (server-side)
  if (Array.isArray(items)) {
    for (const item of items) {
      if (item?.experienceId === 'luchas' && item.date) {
        const ok = await isLuchaDateValid(String(item.date).slice(0, 10))
        if (!ok) {
          return res.status(400).json({
            error:
              locale === 'es'
                ? 'Selecciona una fecha de función válida para Lucha Libre'
                : 'Select a valid Lucha Libre show date',
          })
        }
      }
    }
  }

  // Límite de 3 reservas por journey por usuario/identidad
  const experienceId = Array.isArray(items) && items[0] ? items[0].experienceId : null
  if (experienceId) {
    const isLoggedIn = Boolean(session?.user?.id)
    const limit = await countBookingsByExperienceAndIdentity({
      experienceId,
      userId: isLoggedIn ? String(session.user.id) : undefined,
      customerEmail: isLoggedIn ? undefined : String(guestEmail || ''),
      customerPhone: isLoggedIn ? undefined : String(customerPhone || guestPhone || ''),
    })
    if (limit.atLimit) {
      return res.status(429).json({
        error:
          locale === 'es'
            ? `Has alcanzado el límite de ${limit.limit} reservas para este journey.`
            : `You have reached the ${limit.limit}-booking limit for this journey.`,
        atLimit: true,
      })
    }
  }

  try {
    // ─── MOCK MODE: sin Stripe ───
    if (isMockSession(sessionId)) {
      const mockItems = Array.isArray(items) ? items : []
      if (mockItems.length === 0) {
        return res.status(400).json({ error: 'No hay items en la sesión' })
      }

      const isGuest = !session?.user?.id
      if (isGuest) {
        const email = typeof guestEmail === 'string' ? guestEmail.trim() : ''
        const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        if (!emailOk) {
          return res.status(400).json({ error: 'Email de invitado requerido' })
        }
      }

      const customerEmail =
        session?.user?.email || (typeof guestEmail === 'string' ? guestEmail.trim() : '')
      const customerName = session?.user?.firstName
        ? `${session.user.firstName} ${session.user.lastName || ''}`.trim()
        : typeof guestName === 'string' && guestName.trim()
        ? guestName.trim()
        : Array.isArray(mockItems[0]?.participantNames) && mockItems[0].participantNames[0]
        ? mockItems[0].participantNames[0]
        : 'Invitado'

      const mockPartner = await resolvePartnerForRequest(req, req.body || {})
      const mockBookings = await persistBookings({
        items: mockItems.map((item) => ({
          experienceId: item.experienceId,
          date: item.date,
          time: item.time,
          peopleCount: Math.max(1, Number(item.peopleCount) || 1),
          customerName:
            (Array.isArray(item.participantNames) && item.participantNames[0]) || customerName,
        })),
        userId: session?.user?.id || null,
        customerName,
        customerEmail: session?.user?.id ? customerEmail : '',
        customerPhone: customerPhone || guestPhone || null,
        paymentMethod: paymentMethod || 'card',
        currency: typeof currency === 'string' ? currency : 'USD',
        stripe: { sessionId },
        responsiblePosition: Number(responsiblePosition) || 1,
        partner: mockPartner,
        partnerSource: req.body?.referralCode ? 'REFERRAL_CODE' : 'PARTNER_LINK',
        attributionMeta: attributionMetaFromRequest(req, req.body || {}),
      })

      await registerReferralConversions(mockBookings, {
        userId: session?.user?.id || null,
        sessionId,
        paymentIntentId: null,
        currency: typeof currency === 'string' ? currency : 'USD',
      })

      console.log('[stripe.mock] Reservas creadas en Turso:', mockBookings.length)

      for (const booking of mockBookings) {
        await notifyBooking(booking, {
          paymentMethod,
          customerPhone,
          userEmail: session?.user?.email || guestEmail || null,
          userId: session?.user?.id || null,
          locale: locale === 'en' ? 'en' : 'es',
          participantEmails: Array.isArray(req.body?.participantEmails)
            ? req.body.participantEmails
            : undefined,
        })
      }
      return res.status(200).json({ ok: true, bookings: mockBookings, mock: true, isGuest })
    }

    // ─── MODO REAL: Stripe ───
    const stripe = getStripeClient()
    const checkout = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ['payment_intent'],
    })

    if (checkout.payment_status !== 'paid') {
      return res.status(402).json({ error: 'El pago no está confirmado todavía' })
    }

    let parsedItems = Array.isArray(items) ? items : []
    if (parsedItems.length === 0) {
      // Fallback (2026-11-28): el cliente volvió de Stripe sin estado en
      // memoria (redirect cross-domain / recarga) y el body llegó sin items.
      // La metadata de la sesión de Stripe trae los items completos.
      try {
        const metaItems = JSON.parse(checkout.metadata?.items || '[]')
        if (Array.isArray(metaItems) && metaItems.length) parsedItems = metaItems
      } catch {
        /* metadata sin items */
      }
    }
    if (parsedItems.length === 0) {
      return res.status(400).json({ error: 'No hay items en la sesión' })
    }

    if (getEditorialJourneyItems(parsedItems).length > 0) {
      return res
        .status(400)
        .json({ error: EDITORIAL_JOURNEY_MESSAGE[locale === 'en' ? 'en' : 'es'] })
    }

    const customerEmail =
      session?.user?.email ||
      checkout.customer_details?.email ||
      checkout.customer_email ||
      guestEmail ||
      ''
    const customerName = session?.user?.firstName
      ? `${session.user.firstName} ${session.user.lastName || ''}`.trim()
      : checkout.metadata?.customer_name || guestName || ''

    // Idempotencia: si ya se crearon reservas para esta sesión, no duplicamos.
    const alreadyBooked = await findBookingsByStripeSession(sessionId)
    if (alreadyBooked.length > 0) {
      return res.status(200).json({
        ok: true,
        bookings: await enrichBookingsForClient(alreadyBooked),
        idempotent: true,
      })
    }

    // Server-side partner resolve: body (manual code) + Stripe metadata + cookie.
    const realPartner = await resolvePartnerForRequest(req, {
      ...(req.body || {}),
      referralCode: req.body?.referralCode || checkout.metadata?.partner_ref || undefined,
    })

    await persistBookings({
      responsiblePosition: Number(checkout.metadata?.responsible_position) || 1,
      items: parsedItems.map((item) => ({
        experienceId: item.experienceId,
        date: item.date,
        time: item.time,
        peopleCount: Math.max(1, Number(item.peopleCount) || 1),
        customerName: customerName,
        participantNames: Array.isArray(item.participantNames) ? item.participantNames : [],
        specialRequests: item.specialRequests,
      })),
      userId: session?.user?.id || null,
      customerName,
      customerEmail,
      customerPhone: customerPhone || guestPhone || null,
      paymentMethod: paymentMethod || 'card',
      currency: typeof currency === 'string' ? currency : 'USD',
      stripe: {
        sessionId,
        paymentIntentId:
          typeof checkout.payment_intent === 'string'
            ? checkout.payment_intent
            : checkout.payment_intent?.id || null,
      },
      partner: realPartner,
      partnerSource: req.body?.referralCode ? 'REFERRAL_CODE' : 'PARTNER_LINK',
      attributionMeta: attributionMetaFromRequest(req, req.body || {}),
    })

    const bookings = await findBookingsByStripeSession(sessionId)

    // Correos de participantes: del body o de metadata de Stripe
    let participantEmails = Array.isArray(req.body?.participantEmails)
      ? req.body.participantEmails
      : undefined
    if (!participantEmails) {
      try {
        const metaEmails = JSON.parse(
          checkout.metadata?.participant_emails || checkout.metadata?.guest_emails || '[]'
        )
        if (Array.isArray(metaEmails) && metaEmails.length) participantEmails = metaEmails
      } catch {
        /* metadata sin emails */
      }
    }

    for (const booking of bookings) {
      await notifyBooking(booking, {
        paymentMethod,
        customerPhone,
        userEmail: session?.user?.email || customerEmail || null,
        userId: session?.user?.id || null,
        locale: locale === 'en' ? 'en' : 'es',
        participantEmails,
      })
    }

    await registerReferralConversions(bookings, {
      userId: session?.user?.id || null,
      sessionId,
      paymentIntentId:
        typeof checkout.payment_intent === 'string'
          ? checkout.payment_intent
          : checkout.payment_intent?.id || null,
      currency: typeof currency === 'string' ? currency : 'USD',
    })

    return res.status(200).json({ ok: true, bookings: await enrichBookingsForClient(bookings) })
  } catch (error) {
    console.error('stripe.confirm error:', error)
    // En modo test se devuelve el error real: sin dinero real en juego,
    // ocultar el detalle solo estorba el diagnóstico.
    const testMode = isStripeTestKey(resolveStripeSecretKey())
    return res.status(500).json({
      error: testMode && error instanceof Error ? error.message : 'No pudimos confirmar tu pago',
    })
  }
}
