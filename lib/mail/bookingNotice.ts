// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Aviso de reserva (tarjeta, cripto o efectivo). Se comparte entre los
// endpoints de confirmación para que todos manden el mismo correo.
import { trySend, type MailAttachment } from './service'
import { BRAND } from '../brand'
import { qrImageUrl } from './qr'
import { buildTicketPdfBase64 } from './ticketPdf'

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

/** Avisa al cliente según cómo pagó. Si falla el correo, la reserva sigue. */
export async function notifyBooking(booking: any, options: NotifyBookingOptions): Promise<void> {
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '') || ''
  const whatsappUrl = BRAND.social.whatsapp
  const rawMeetingPoint = String(
    booking.meetingPoint || booking.meeting_point || booking.location || ''
  ).trim()
  const meetingPoint = rawMeetingPoint
    ? escapeHtml(rawMeetingPoint)
    : 'Te lo confirmamos por WhatsApp'

  const locale = options.locale || 'es'
  const isEn = locale === 'en'
  const isCash = options.paymentMethod === 'cash'
  const isCrypto = options.paymentMethod === 'crypto'

  // Sello de pago: los flujos en línea (Stripe/cripto) ya cobraron cuando
  // este correo sale; el de efectivo es una reserva que se paga al llegar.
  const paymentLabel = isCash
    ? isEn
      ? 'RESERVED · Pay cash on arrival'
      : 'RESERVADO · Pagas en efectivo al llegar'
    : isEn
    ? `PAID · ${isCrypto ? 'Crypto' : 'Card · Stripe'}`
    : `PAGADO · ${isCrypto ? 'Cripto' : 'Tarjeta · Stripe'}`

  // Los tickets de cada persona. El boleto vive en el correo (QR + PDF
  // adjunto), así que la lista ya NO enlaza a la página pública del ticket.
  const tickets = Array.isArray(booking.tickets) ? booking.tickets : []
  const ticketUrlFor = (ticket: any) => `${origin}/t/${encodeURIComponent(ticket.ticketCode)}`
  const ticketsList = tickets.length
    ? `<ul style="margin:16px 0 0;padding:0;list-style:none">${tickets
        .map(
          (ticket: any) =>
            `<li style="padding:6px 0;border-bottom:1px solid #e7e5e4;font-size:14px">
              <strong>${escapeHtml(ticket.participantName)}</strong>
              ${
                ticket.isResponsible
                  ? '<span style="font-size:12px;color:#c1440e">(responsable)</span>'
                  : ''
              }
              <br><span style="color:#57534e;font-size:13px;font-family:monospace">${escapeHtml(
                ticket.ticketCode
              )}</span>
            </li>`
        )
        .join('')}</ul>`
    : ''

  // Bloque visual que se agrega al final del correo (lo inyecta el servicio
  // de envío, no depende de la plantilla guardada en la BD): foto principal
  // del journey, sello de pago y el QR de cada ticket.
  const rawImage = String(booking.imageUrl || '').trim()
  const photoUrl = rawImage
    ? rawImage.startsWith('http')
      ? rawImage
      : `${origin}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`
    : ''
  const qrBlockFor = (list: any[]) =>
    list
      .map(
        (ticket: any) => `
        <div style="text-align:center;padding:16px 0;border-bottom:1px solid #f5f5f4">
          <div style="font-weight:700;font-size:15px">${escapeHtml(ticket.participantName)}${
          ticket.isResponsible
            ? ' <span style="font-size:12px;color:#c1440e">(responsable)</span>'
            : ''
        }</div>
          <img src="${qrImageUrl(ticket.ticketCode)}" width="190" height="190" alt="QR ${escapeHtml(
          ticket.ticketCode
        )}" style="display:block;margin:10px auto">
          <div style="font-family:monospace;font-size:15px;letter-spacing:1px">${escapeHtml(
            ticket.ticketCode
          )}</div>
        </div>`
      )
      .join('')
  const buildBlock = (list: any[]) => `
    <div style="margin-top:26px;border-top:1px solid #e7e5e4;padding-top:20px">
      ${
        photoUrl
          ? `<img src="${photoUrl}" alt="" width="600" style="width:100%;max-width:600px;border-radius:12px;display:block;margin:0 0 16px">`
          : ''
      }
      <p style="margin:0 0 6px"><span style="display:inline-block;background:${
        isCash ? '#fef3c7' : '#dcfce7'
      };color:${isCash ? '#92400e' : '#166534'};font-weight:800;font-size:13px;padding:6px 12px;border-radius:999px">${paymentLabel}</span></p>
      ${qrBlockFor(list)}
      <p style="margin:14px 0 0;color:#78716c;font-size:12px">${
        isEn
          ? 'Your ticket is also attached to this email as a PDF.'
          : 'Tu boleto también va adjunto a este correo en PDF.'
      }</p>
    </div>`

  const pdfInput = {
    bookingReference: String(booking.bookingReference || ''),
    experienceTitle: String(booking.experienceTitle || 'Tu tour'),
    startDate: String(booking.startDate || '').slice(0, 10),
    startTime: String(booking.time || '10:00'),
    meetingPoint: rawMeetingPoint || 'Te lo confirmamos por WhatsApp',
    paymentLabel,
  }

  const vars = {
    firstName: escapeHtml(String(booking.customerName || '').split(' ')[0] || 'viajera'),
    bookingReference: escapeHtml(booking.bookingReference),
    experienceTitle: escapeHtml(booking.experienceTitle || 'Tu tour'),
    startDate: String(booking.startDate || '').slice(0, 10),
    startTime: booking.time || '10:00',
    guests: booking.guests,
    total: booking.totalAmount,
    currency: booking.currency,
    meetingPoint,
    ticketUrl: tickets.length ? ticketUrlFor(tickets[0]) : `${origin}/profile`,
    ticketsList,
    whatsappUrl,
  }

  // PDF del comprador: una página por ticket (el boleto padre completo).
  const buyerPdf = tickets.length
    ? await buildTicketPdfBase64({
        ...pdfInput,
        tickets: tickets.map((t: any) => ({
          participantName: String(t.participantName || ''),
          ticketCode: String(t.ticketCode || ''),
          isResponsible: !!t.isResponsible,
        })),
      })
    : null
  const buyerAttachments: MailAttachment[] | undefined = buyerPdf
    ? [{ filename: `boleto-${booking.bookingReference}.pdf`, contentBase64: buyerPdf }]
    : undefined

  await trySend(
    isCash ? 'booking_cash_reserved' : 'booking_confirmed',
    options.userEmail,
    options.userId,
    vars,
    locale,
    tickets.length
      ? { appendHtml: buildBlock(tickets), attachments: buyerAttachments }
      : undefined
  )

  // Correo individual por participante: cada quien recibe SU ticket con QR,
  // no la lista completa del responsable. Los correos llegan transitorios
  // (nunca se guardan en la BD) y se deduplican contra el comprador.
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
    // El ticket del participante: por posición, o el responsable si no hay.
    const ticket =
      tickets[index] ||
      tickets.find(
        (t: any) =>
          String(t.participantName || '').toLowerCase() === String(contact.name || '').toLowerCase()
      ) ||
      tickets[0]
    if (!ticket) continue

    // PDF individual: solo la página de SU ticket.
    const ownPdf = await buildTicketPdfBase64({
      ...pdfInput,
      tickets: [
        {
          participantName: String(ticket.participantName || ''),
          ticketCode: String(ticket.ticketCode || ''),
          isResponsible: !!ticket.isResponsible,
        },
      ],
    })
    const ownAttachments: MailAttachment[] | undefined = ownPdf
      ? [{ filename: `boleto-${ticket.ticketCode}.pdf`, contentBase64: ownPdf }]
      : undefined

    await trySend(
      'ticket_participant',
      email,
      null,
      {
        firstName: escapeHtml(
          String(contact.name || ticket.participantName || '').split(' ')[0] || 'viajera'
        ),
        bookingReference: escapeHtml(booking.bookingReference),
        experienceTitle: escapeHtml(booking.experienceTitle || 'Tu tour'),
        startDate: String(booking.startDate || '').slice(0, 10),
        startTime: booking.time || '10:00',
        meetingPoint,
        ticketUrl: ticketUrlFor(ticket),
        ticketCode: escapeHtml(ticket.ticketCode),
      },
      locale,
      { appendHtml: buildBlock([ticket]), attachments: ownAttachments }
    )
  }
}
