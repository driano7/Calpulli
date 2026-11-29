// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX
'use client'

// Mis tarjetas guardadas (usuarios registrados).
// Las tarjetas se guardan solas al pagar logueado con Stripe; aquí el
// usuario las ve y puede quitar las que ya no quiera tener guardadas.
import { useEffect, useState } from 'react'

export default function SavedCardsPage() {
  const [cards, setCards] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState('')

  const load = async () => {
    try {
      const token = localStorage.getItem('authToken')
      const res = await fetch('/api/account/payment-methods', {
        headers: { Authorization: token ? `Bearer ${token}` : '' },
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.error || 'No se pudieron cargar tus tarjetas')
      setCards(json.cards || [])
    } catch (e) {
      setError(e.message || 'No se pudieron cargar tus tarjetas')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const remove = async (id) => {
    setRemovingId(id)
    setError('')
    try {
      const token = localStorage.getItem('authToken')
      const res = await fetch('/api/account/payment-methods', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token ? `Bearer ${token}` : '',
        },
        body: JSON.stringify({ paymentMethodId: id }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.error || 'No se pudo quitar la tarjeta')
      setCards((prev) => prev.filter((c) => c.id !== id))
    } catch (e) {
      setError(e.message || 'No se pudo quitar la tarjeta')
    } finally {
      setRemovingId('')
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">Mis tarjetas guardadas</h1>
      <p className="mt-2 text-sm text-zinc-500">
        Cuando pagas con tu cuenta, Stripe guarda tu tarjeta de forma segura para que el
        próximo pago sea en un clic. Aquí puedes quitar las que ya no quieras tener
        guardadas. Calpulli nunca ve ni guarda el número completo.
      </p>

      {loading ? <p className="mt-6 text-sm text-zinc-500">Cargando…</p> : null}
      {error ? <p className="mt-6 text-sm text-red-500">{error}</p> : null}

      {!loading && cards.length === 0 && !error ? (
        <p className="mt-6 rounded-xl bg-zinc-100 p-4 text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
          Aún no tienes tarjetas guardadas. Se guardará la primera que uses pagando con tu
          cuenta.
        </p>
      ) : null}

      <div className="mt-6 space-y-3">
        {cards.map((card) => (
          <div
            key={card.id}
            className="flex items-center justify-between rounded-2xl border border-zinc-200 px-4 py-3 dark:border-white/10"
          >
            <div className="text-sm">
              <span className="font-semibold capitalize">{card.brand}</span>{' '}
              <span className="font-mono">•••• {card.last4}</span>
              {card.expMonth && card.expYear ? (
                <span className="ml-2 text-zinc-500">
                  vence {String(card.expMonth).padStart(2, '0')}/{card.expYear}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => remove(card.id)}
              disabled={removingId === card.id}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold text-red-600 disabled:opacity-50 dark:border-white/15"
            >
              {removingId === card.id ? 'Quitando…' : 'Quitar'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
