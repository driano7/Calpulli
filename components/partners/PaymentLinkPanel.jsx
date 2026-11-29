'use client'

// Liga de pago de Stripe para socios (Payment Links).
//  - PaymentLinkForBooking: cobra una reserva existente pendiente de pago.
//  - PaymentLinkGenerator: cotización nueva desde el panel (precio con el
//    descuento de invitado del socio, calculado en el servidor).
// Ambos pegan a /api/partners/dashboard/payment-link (permiso 'links':
// OWNER/MANAGER/STAFF) y muestran la liga con copiar + QR.
import { useState } from 'react'
import { JOURNEYS } from '@/data/journeysData'
import { formatPriceMXN } from '@/lib/currency'
import QRCodeBox from './QRCodeBox'

async function requestPaymentLink(body) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null
  const res = await fetch('/api/partners/dashboard/payment-link', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token ? `Bearer ${token}` : '',
    },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error || 'No se pudo crear la liga de pago')
  return json
}

function PaymentLinkResult({ result, partner }) {
  const [copied, setCopied] = useState(false)
  if (!result?.url) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      void 0
    }
  }
  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          Liga creada: {formatPriceMXN(result.amountMxn, 'es')}
        </span>
        <button
          type="button"
          onClick={copy}
          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-900"
        >
          {copied ? '¡Copiada!' : 'Copiar liga'}
        </button>
        <a
          href={result.url}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border px-3 py-1.5 text-xs font-semibold dark:border-white/15"
        >
          Abrir
        </a>
      </div>
      <p className="break-all text-[11px] text-zinc-500">{result.url}</p>
      <QRCodeBox url={result.url} partner={partner} placement="payment-link" />
      <p className="text-[11px] text-zinc-500">
        La liga vence al pagarse. Cuando el cliente pague, la reserva se marca como pagada
        automáticamente.
      </p>
    </div>
  )
}

export function PaymentLinkForBooking({ booking, partner, partnerId }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const generate = async () => {
    setLoading(true)
    setError('')
    try {
      const json = await requestPaymentLink({
        mode: 'booking',
        bookingId: booking.bookingId,
        ...(partnerId ? { partnerId } : {}),
      })
      setResult(json)
    } catch (e) {
      setError(e.message || 'No se pudo crear la liga de pago')
    } finally {
      setLoading(false)
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg bg-orange-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-orange-500"
      >
        Liga de pago
      </button>
    )
  }

  return (
    <div className="min-w-[240px]">
      {!result ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900"
          >
            {loading ? 'Generando…' : 'Generar liga'}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-[11px] text-zinc-500 underline"
          >
            Cancelar
          </button>
        </div>
      ) : null}
      {error ? <p className="mt-1 text-[11px] text-red-500">{error}</p> : null}
      <PaymentLinkResult result={result} partner={partner} />
    </div>
  )
}

export function PaymentLinkGenerator({ partner, partnerId }) {
  const [experienceId, setExperienceId] = useState(JOURNEYS[0]?.experience || '')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [peopleCount, setPeopleCount] = useState(2)
  const [customerName, setCustomerName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const generate = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const json = await requestPaymentLink({
        mode: 'quote',
        experienceId,
        date,
        time,
        peopleCount,
        customerName: customerName || undefined,
        ...(partnerId ? { partnerId } : {}),
      })
      setResult(json)
    } catch (e2) {
      setError(e2.message || 'No se pudo crear la liga de pago')
    } finally {
      setLoading(false)
    }
  }

  const inputCls =
    'mt-1 w-full rounded-lg border px-2.5 py-2 text-sm dark:border-white/10 dark:bg-zinc-950'

  return (
    <div className="mt-6 space-y-4 rounded-2xl border border-zinc-200 bg-white/80 p-5 dark:border-white/10 dark:bg-zinc-900/50">
      <div>
        <h3 className="text-sm font-bold">Liga de pago para una venta nueva</h3>
        <p className="mt-1 text-xs text-zinc-500">
          El precio se calcula con tu descuento de invitado (
          {partner?.guestDiscountPct ?? 0}%). Al pagarse, la reserva se crea sola con tu
          atribución.
        </p>
      </div>
      <form onSubmit={generate} className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs">
          <span className="text-zinc-500">Journey</span>
          <select
            value={experienceId}
            onChange={(e) => setExperienceId(e.target.value)}
            className={inputCls}
          >
            {JOURNEYS.map((j) => (
              <option key={j.experience} value={j.experience}>
                {(j.title_es || j.title_en || j.experience).slice(0, 40)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          <span className="text-zinc-500">Nombre del cliente (opcional)</span>
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className={inputCls}
            placeholder="Ej. Familia García"
          />
        </label>
        <label className="text-xs">
          <span className="text-zinc-500">Fecha</span>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputCls}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs">
            <span className="text-zinc-500">Hora</span>
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="text-xs">
            <span className="text-zinc-500">Personas</span>
            <input
              type="number"
              min="1"
              max="30"
              required
              value={peopleCount}
              onChange={(e) => setPeopleCount(Number(e.target.value))}
              className={inputCls}
            />
          </label>
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500 disabled:opacity-50"
          >
            {loading ? 'Generando…' : 'Generar liga de pago'}
          </button>
          {error ? <p className="mt-2 text-xs text-red-500">{error}</p> : null}
        </div>
      </form>
      <PaymentLinkResult result={result} partner={partner} />
    </div>
  )
}
