// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// GET    /api/account/payment-methods — tarjetas guardadas del usuario.
// DELETE /api/account/payment-methods — quitar una tarjeta guardada.
//
// Solo usuarios REGISTRADOS (Bearer de sesión). Las tarjetas viven en
// Stripe (Customer del usuario): aquí solo se listan (marca, últimos 4,
// vencimiento) y se desvinculan. Nunca pasa un número de tarjeta por aquí.
import { getStripeClient } from '@/lib/stripe'
import { getSessionUser } from '@/lib/auth'
import { getStripeCustomerId } from '@/lib/stripeCustomers'

async function requireUser(req, res) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Inicia sesión para ver tus tarjetas' })
    return null
  }
  const user = await getSessionUser(header.slice(7)).catch(() => null)
  if (!user) {
    res.status(401).json({ error: 'Sesión inválida o expirada' })
    return null
  }
  return user
}

export default async function handler(req, res) {
  try {
    const user = await requireUser(req, res)
    if (!user) return

    const customerId = await getStripeCustomerId(user.id)
    const stripe = getStripeClient()

    if (req.method === 'GET') {
      if (!customerId) return res.status(200).json({ cards: [] })
      const list = await stripe.paymentMethods.list({
        customer: customerId,
        type: 'card',
      })
      const cards = list.data.map((pm) => ({
        id: pm.id,
        brand: pm.card?.brand || 'card',
        last4: pm.card?.last4 || '••••',
        expMonth: pm.card?.exp_month || null,
        expYear: pm.card?.exp_year || null,
      }))
      return res.status(200).json({ cards })
    }

    if (req.method === 'DELETE') {
      const paymentMethodId = String(req.body?.paymentMethodId || '')
      if (!paymentMethodId || !customerId) {
        return res.status(400).json({ error: 'Falta la tarjeta a quitar' })
      }
      // La tarjeta debe ser del customer del usuario: nunca se desvincula
      // una tarjeta ajena aunque alguien mande su id.
      const pm = await stripe.paymentMethods.retrieve(paymentMethodId)
      if ((pm as any).customer !== customerId) {
        return res.status(404).json({ error: 'Tarjeta no encontrada' })
      }
      await stripe.paymentMethods.detach(paymentMethodId)
      return res.status(200).json({ ok: true })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    console.error('[account.payment-methods] error:', err)
    return res
      .status(500)
      .json({ error: err instanceof Error ? err.message : 'Error con las tarjetas' })
  }
}
