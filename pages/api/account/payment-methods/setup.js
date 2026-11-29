// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// POST /api/account/payment-methods/setup — Agregar una tarjeta SIN comprar.
//
// Crea una sesión de Stripe Checkout en modo 'setup' para el Customer del
// usuario registrado: Stripe muestra su página segura, el usuario captura
// la tarjeta y esta queda guardada para próximos pagos. Es el flujo que el
// usuario espera encontrar en su perfil ("agregar tarjeta"), separado del
// checkout de compra. Calpulli nunca ve el número de la tarjeta.
import { getStripeClient } from '@/lib/stripe'
import { getSessionUser } from '@/lib/auth'
import { getOrCreateStripeCustomer } from '@/lib/stripeCustomers'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Inicia sesión para agregar una tarjeta' })
    }
    const user = await getSessionUser(header.slice(7)).catch(() => null)
    if (!user) {
      return res.status(401).json({ error: 'Sesión inválida o expirada' })
    }

    const customerId = await getOrCreateStripeCustomer(user)
    if (!customerId) {
      return res.status(500).json({ error: 'No se pudo preparar el registro de tu tarjeta' })
    }

    const origin =
      req.headers.origin || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
    const stripe = getStripeClient()
    const session = await stripe.checkout.sessions.create({
      mode: 'setup',
      customer: customerId,
      payment_method_types: ['card'],
      currency: 'mxn',
      success_url: `${origin}/account/cards?setup=success`,
      cancel_url: `${origin}/account/cards?setup=cancel`,
    })

    if (!session.url) {
      return res.status(500).json({ error: 'Stripe no devolvió la página de registro' })
    }
    return res.status(200).json({ url: session.url })
  } catch (err) {
    console.error('[account.payment-methods.setup] error:', err)
    return res
      .status(500)
      .json({ error: err instanceof Error ? err.message : 'Error al preparar el registro' })
  }
}
