// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Boleto en PDF para adjuntar al correo de confirmación.
//
// Una página por ticket (código QR grande, datos del journey y sello de
// pago). Se genera en el servidor con jsPDF; si algo falla devuelve null y
// el correo sale sin adjunto: un PDF nunca debe tumbar una confirmación.
import { fetchQrPngBase64 } from './qr'

export interface TicketPdfTicket {
  participantName: string
  ticketCode: string
  isResponsible?: boolean
}

export interface TicketPdfInput {
  bookingReference: string
  experienceTitle: string
  startDate: string
  startTime: string
  meetingPoint: string
  /** Texto del sello, p. ej. "PAGADO · Tarjeta · Stripe". Null = sin sello. */
  paymentLabel: string | null
  tickets: TicketPdfTicket[]
}

export async function buildTicketPdfBase64(input: TicketPdfInput): Promise<string | null> {
  try {
    if (!input.tickets.length) return null
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait' })
    const pageW = 148
    const margin = 12
    const contentW = pageW - margin * 2
    const isReserved = !!input.paymentLabel && /RESERV/.test(input.paymentLabel)

    for (const [idx, ticket] of input.tickets.entries()) {
      if (idx > 0) doc.addPage()

      // Encabezado de marca
      doc.setFillColor(193, 68, 14)
      doc.rect(0, 0, pageW, 24, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(16)
      doc.text('CALPULLI CDMX', margin, 10)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      doc.text('Boleto de acceso · Tour ticket', margin, 17)

      // Journey
      doc.setTextColor(28, 25, 23)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(15)
      const titleLines = doc.splitTextToSize(String(input.experienceTitle || 'Tu tour'), contentW)
      doc.text(titleLines, margin, 36)
      let y = 36 + titleLines.length * 6 + 4

      // Sello de pago
      if (input.paymentLabel) {
        const label = input.paymentLabel
        doc.setFontSize(10)
        const w = doc.getTextWidth(label) + 10
        if (isReserved) {
          doc.setFillColor(254, 243, 199)
          doc.setTextColor(146, 64, 14)
        } else {
          doc.setFillColor(22, 101, 52)
          doc.setTextColor(255, 255, 255)
        }
        doc.roundedRect(margin, y - 5, w, 9, 2, 2, 'F')
        doc.setFont('helvetica', 'bold')
        doc.text(label, margin + 5, y + 1)
        doc.setTextColor(28, 25, 23)
        y += 12
      }

      // Datos
      doc.setFontSize(11)
      const field = (label: string, value: string, bold = false) => {
        doc.setFont('helvetica', 'normal')
        doc.setTextColor(120, 113, 108)
        doc.text(label, margin, y)
        doc.setFont('helvetica', bold ? 'bold' : 'normal')
        doc.setTextColor(28, 25, 23)
        const lines = doc.splitTextToSize(String(value || ''), contentW - 32)
        doc.text(lines, margin + 32, y)
        y += Math.max(1, lines.length) * 6 + 1
      }
      field('Fecha', input.startDate)
      field('Hora', input.startTime)
      field('Encuentro', input.meetingPoint)
      field('Participante', ticket.participantName)
      field('Código', ticket.ticketCode, true)

      // QR
      y += 4
      const qrB64 = await fetchQrPngBase64(ticket.ticketCode)
      const qrSize = 56
      const qrX = (pageW - qrSize) / 2
      if (qrB64) {
        doc.addImage(`data:image/png;base64,${qrB64}`, 'PNG', qrX, y, qrSize, qrSize)
      } else {
        doc.setFont('courier', 'bold')
        doc.setFontSize(16)
        doc.text(ticket.ticketCode, pageW / 2, y + 20, { align: 'center' })
      }
      y += qrSize + 8
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(11)
      doc.text(ticket.ticketCode, pageW / 2, y, { align: 'center' })

      // Pie
      doc.setFontSize(8.5)
      doc.setTextColor(120, 113, 108)
      doc.text(
        `Reserva ${input.bookingReference} · Presenta este código al llegar`,
        pageW / 2,
        200,
        {
          align: 'center',
        }
      )
    }

    const buf = doc.output('arraybuffer')
    return Buffer.from(buf).toString('base64')
  } catch (error) {
    console.error('[mail] no se pudo generar el PDF del boleto:', error)
    return null
  }
}
