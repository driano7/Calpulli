// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX
// Aviso de reserva (tarjeta, cripto o efectivo). Se comparte entre los
// endpoints de confirmación para que todos manden el mismo correo.
//
// El correo ES el boleto: se construye completo en código (foto del journey,
// método y estatus de pago, datos del participante, QR y código), un correo
// por ticket. Al comprador le llega un correo por CADA ticket de su reserva;
// a cada participante secundario le llega solo el suyo. No depende de la
// plantilla guardada en la BD (el cuerpo se manda como htmlOverride).
import { trySend } from './service'
import { BRAND } from '../brand'
import { qrImageUrl } from './qr'
import { JOURNEYS } from '../../data/journeysData'
import { findParticipantsByReference } from '../booking/turso'

/** Escapa lo que va dentro del correo (nombres de personas). */
function escapeHtml(value: unknown): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface ParticipantContact {
  name?: string | null
  email?: string | null
}

export interface NotifyBookingOptions {
  paymentMethod?: string | null
  customerPhone?: string | null
  userEmail?: string | null
  userId?: string | null
  locale?: string
  /** Correos de participantes (transitorio, no se persiste). */
  participants?: ParticipantContact[]
  /** Mapa nombre->email o lista paralela a tickets. */
  participantEmails?: Array<{ name?: string; email?: string } | string>
}

interface TicketLike {
  participantName?: string
  ticketCode?: string
  isResponsible?: boolean
}

/** '2026-12-05' -> 'sábado, 5 de diciembre de 2026' (mediodía UTC: sin corrimiento). */
function formatDateLong(startDate: string, isEn: boolean): string {
  const raw = String(startDate || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  try {
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${raw}T12:00:00Z`))
  } catch {
    return raw
  }
}

/** Avisa al cliente según cómo pagó. Si falla el correo, la reserva sigue. */
export async function notifyBooking(booking: any, options: NotifyBookingOptions): Promise<void> {
  // Sin NEXT_PUBLIC_SITE_URL configurada, la foto del journey salía con URL
  // relativa y en el correo se veía rota: el respaldo es el dominio en vivo.
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') || 'https://donovan-amx.vercel.app'
  const whatsappUrl = BRAND.social.whatsapp
  const rawMeetingPoint = String(
    booking.meetingPoint || booking.meeting_point || booking.location || ''
  ).trim()
  const meetingPoint = rawMeetingPoint || 'Te lo confirmamos por WhatsApp'

  const locale = options.locale || 'es'
  const isEn = locale === 'en'
  const isCash = options.paymentMethod === 'cash'
  const isCrypto = options.paymentMethod === 'crypto'

  // Método y estatus de pago, por separado: el correo los muestra como dos
  // datos del boleto, además del sello grande.
  const methodLabel = isCash
    ? isEn
      ? 'Cash (at the meeting point)'
      : 'Efectivo (en el punto de encuentro)'
    : isCrypto
    ? isEn
      ? 'Crypto'
      : 'Cripto'
    : isEn
    ? 'Card · Stripe'
    : 'Tarjeta · Stripe'
  const statusLabel = isCash
    ? isEn
      ? 'Reserved · Pay on arrival'
      : 'Reservado · Pagas al llegar'
    : isEn
    ? 'PAID'
    : 'PAGADO'
  const badgeLabel = isCash ? statusLabel : `${statusLabel} · ${methodLabel}`

  // Foto principal del journey: la misma del listado de /journeys.
  const journeyData = (JOURNEYS as any[]).find((j) => j.experience === booking.experienceId)
  const rawImage = String(journeyData?.heroImage || booking.imageUrl || '').trim()
  const photoUrl = rawImage
    ? rawImage.startsWith('http')
      ? rawImage
      : `${origin}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`
    : ''

  const title = String(booking.experienceTitle || 'Tu tour')
  const subtitle = String((journeyData as any)?.[isEn ? 'subtitle_en' : 'subtitle_es'] || '')
  const dateLong = formatDateLong(booking.startDate, isEn)
  const time = String(booking.time || booking.startTime || '10:00')
  const reference = String(booking.bookingReference || '')

  // Tickets autoritativos: los que trae el booking; si el flujo que avisa no
  // los trae (p. ej. el webhook), se cargan de la BD por la referencia.
  let tickets: TicketLike[] = Array.isArray(booking.tickets) ? booking.tickets : []
  if (!tickets.length && reference) {
    try {
      tickets = (await findParticipantsByReference(reference)) as TicketLike[]
    } catch {
      tickets = []
    }
  }

  const rowHtml = (label: string, value: string) => `
          <tr>
            <td style="padding:7px 0;color:#78716c;font-size:12px;text-transform:uppercase;letter-spacing:1px">${label}</td>
            <td style="padding:7px 0 7px 16px;font-size:15px;font-weight:600">${escapeHtml(
              value
            )}</td>
          </tr>`

  /** El boleto completo de UNA persona, como cuerpo del correo. */
  const buildTicketHtml = (ticket: TicketLike | null) => {
    const name = ticket?.participantName || booking.customerName || ''
    const code = ticket?.ticketCode || reference
    return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#fafaf9">
  <div style="max-width:600px;margin:0 auto;padding:28px 18px;font-family:Arial,Helvetica,sans-serif;color:#1c1917">
    <div style="font-weight:800;font-size:13px;letter-spacing:3px;color:#E4007C">CALPULLI CDMX</div>
    <p style="margin:16px 0 0;font-size:16px">${isEn ? 'Hi' : '¡Hola'}, ${escapeHtml(name)}! 👋</p>
    <p style="margin:2px 0 0;color:#57534e;font-size:14px">${
      isEn
        ? 'Your booking is all set — here is your ticket.'
        : 'Tu reserva está lista — aquí tienes tu boleto.'
    }</p>
    <h1 style="font-size:26px;line-height:1.2;margin:12px 0 4px">${escapeHtml(title)}</h1>
    ${
      subtitle
        ? `<p style="margin:0 0 4px;color:#57534e;font-size:15px;font-style:italic">${escapeHtml(
            subtitle
          )}</p>`
        : ''
    }
    <p style="margin:0 0 16px;color:#57534e;font-size:15px">${escapeHtml(dateLong)} · ${escapeHtml(
      time
    )}</p>
    ${
      photoUrl
        ? `<img src="${photoUrl}" alt="" width="600" style="width:100%;max-width:600px;border-radius:14px;display:block;margin:0 0 18px">`
        : ''
    }
    <p style="margin:0 0 18px"><span style="display:inline-block;background:${
      isCash ? '#fef3c7' : '#E4007C'
    };color:${
      isCash ? '#92400e' : '#ffffff'
    };font-weight:800;font-size:14px;padding:7px 14px;border-radius:999px">${escapeHtml(
      badgeLabel
    )}</span></p>
    <table style="width:100%;border-collapse:collapse;border-top:1px solid #e7e5e4">
      ${rowHtml(isEn ? 'Participant' : 'Participante', name)}
      ${rowHtml(isEn ? 'Date' : 'Fecha', dateLong)}
      ${rowHtml(isEn ? 'Time' : 'Hora', time)}
      ${rowHtml(isEn ? 'Meeting point' : 'Punto de encuentro', meetingPoint)}
      ${rowHtml(isEn ? 'Payment method' : 'Método de pago', methodLabel)}
      ${rowHtml(isEn ? 'Payment status' : 'Estatus de pago', statusLabel)}
      ${rowHtml('Booking ID', reference)}
    </table>
    <div style="text-align:center;padding:22px 0 6px;border-top:1px solid #e7e5e4;margin-top:10px">
      <div style="font-weight:700;font-size:16px">${escapeHtml(name)}${
      ticket?.isResponsible
        ? ` <span style="font-size:12px;color:#E4007C">(${
            isEn ? 'responsible' : 'responsable'
          })</span>`
        : ''
    }</div>
      <img src="${qrImageUrl(code)}" width="210" height="210" alt="QR ${escapeHtml(
      code
    )}" style="display:block;margin:12px auto">
      <div style="font-family:monospace;font-size:17px;letter-spacing:1px">${escapeHtml(code)}</div>
      <p style="margin:12px 0 0;color:#78716c;font-size:12px">${
        isEn ? 'Show this QR code when you arrive.' : 'Muestra este código QR al llegar.'
      }</p>
    </div>
    <p style="margin:18px 0 0;color:#78716c;font-size:12px">${
      isEn ? '💬 Questions or changes? WhatsApp: ' : '💬 ¿Dudas o cambios? WhatsApp: '
    }<a href="${whatsappUrl}" style="color:#E4007C">${escapeHtml(
      whatsappUrl.replace('https://wa.me/', '+')
    )}</a></p>
  </div>
</body></html>`
  }

  const buildTicketText = (ticket: TicketLike | null) => {
    const name = ticket?.participantName || booking.customerName || ''
    const code = ticket?.ticketCode || reference
    const lines = [
      `CALPULLI CDMX — ${title}`,
      `${isEn ? 'Hi' : '¡Hola'}, ${name}!`,
      `${dateLong} · ${time}`,
      `${isEn ? 'Participant' : 'Participante'}: ${name}${
        ticket?.isResponsible ? (isEn ? ' (responsible)' : ' (responsable)') : ''
      }`,
      `${isEn ? 'Meeting point' : 'Punto de encuentro'}: ${meetingPoint}`,
      `${isEn ? 'Payment method' : 'Método de pago'}: ${methodLabel}`,
      `${isEn ? 'Payment status' : 'Estatus de pago'}: ${statusLabel}`,
      `Booking ID: ${reference}`,
      `${isEn ? 'Your ticket code' : 'Tu código de boleto'}: ${code}`,
      isEn
        ? 'Show the QR code from this email when you arrive.'
        : 'Muestra el código QR de este correo al llegar.',
    ]
    return lines.join('\n')
  }

  const subjectFor = (ticket: TicketLike | null) =>
    ticket?.ticketCode
      ? isEn
        ? `Your ticket ${ticket.ticketCode} · ${title} — Calpulli CDMX`
        : `Tu boleto ${ticket.ticketCode} · ${title} — Calpulli CDMX`
      : isEn
      ? `Your booking ${reference} · ${title} — Calpulli CDMX`
      : `Tu reserva ${reference} · ${title} — Calpulli CDMX`

  const vars = {
    firstName: escapeHtml(String(booking.customerName || '').split(' ')[0] || 'viajera'),
    bookingReference: escapeHtml(reference),
    experienceTitle: escapeHtml(title),
    startDate: String(booking.startDate || '').slice(0, 10),
    startTime: time,
    guests: booking.guests,
    total: booking.totalAmount,
    currency: booking.currency,
    meetingPoint: escapeHtml(meetingPoint),
    whatsappUrl,
  }

  const extrasFor = (ticket: TicketLike | null) => ({
    htmlOverride: buildTicketHtml(ticket),
    textOverride: buildTicketText(ticket),
    subjectOverride: subjectFor(ticket),
    ticketCode: ticket?.ticketCode ?? null,
    bookingReference: reference,
  })

  // Al comprador: un correo por CADA ticket de la reserva (todos).
  const buyerKey = isCash ? 'booking_cash_reserved' : 'booking_confirmed'
  const buyerList: Array<TicketLike | null> = tickets.length ? tickets : [null]
  for (const ticket of buyerList) {
    await trySend(buyerKey, options.userEmail, options.userId, vars, locale, extrasFor(ticket))
  }

  // A cada participante secundario: solo SU ticket. Los correos llegan
  // transitorios en options (nunca se guardan en la BD) y se deduplican
  // contra el comprador y entre sí.
  const contacts: ParticipantContact[] = []
  if (Array.isArray(options.participants)) {
    for (const p of options.participants) {
      if (p && typeof p === 'object' && (p as any).email) {
        contacts.push({ name: (p as any).name || '', email: String((p as any).email).trim() })
      }
    }
  }
  if (Array.isArray(options.participantEmails)) {
    for (const p of options.participantEmails) {
      if (typeof p === 'string' && p.includes('@')) {
        contacts.push({ email: p.trim() })
      } else if (p && typeof p === 'object' && (p as any).email) {
        contacts.push({ name: (p as any).name || '', email: String((p as any).email).trim() })
      }
    }
  }
  const buyerEmail = String(options.userEmail || '')
    .trim()
    .toLowerCase()
  const seen = new Set<string>()
  for (const [index, contact] of contacts.entries()) {
    const email = String(contact.email || '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue
    const key = email.toLowerCase()
    if (key === buyerEmail || seen.has(key)) continue
    seen.add(key)
    // El ticket del participante: por posición, o por nombre si no coincide.
    const ticket =
      tickets[index] ||
      tickets.find(
        (t) =>
          String(t.participantName || '').toLowerCase() === String(contact.name || '').toLowerCase()
      ) ||
      tickets[0]
    if (!ticket) continue

    await trySend('ticket_participant', email, null, vars, locale, extrasFor(ticket))
  }
}
