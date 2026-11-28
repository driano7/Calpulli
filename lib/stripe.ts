import Stripe from 'stripe'

let stripeClient: Stripe | null = null

// Resolución de la llave (2026-11-28): en la fase de pruebas mandan las
// variables con sufijo _TEST (sandbox); las de producción (sin sufijo)
// quedan para el paso live. Se aceptan llaves estándar (sk_test_) y
// restringidas (rk_test_): Calpulli usa la restringida de plantilla.
export function resolveStripeSecretKey(): string | null {
  return (
    process.env.STRIPE_SECRET_KEY_TEST ||
    process.env.STRIPE_SECRET_KEY ||
    process.env.STRIPE_PRIVATE ||
    null
  )
}

export function isStripeTestKey(key: string | null): boolean {
  return !!key && (key.startsWith('sk_test_') || key.startsWith('rk_test_'))
}

export function getStripeClient(): Stripe {
  const secretKey = resolveStripeSecretKey()

  if (!secretKey) {
    throw new Error('Missing STRIPE_SECRET_KEY or STRIPE_PRIVATE')
  }

  if (!isStripeTestKey(secretKey)) {
    throw new Error(
      'Only Stripe test keys (sk_test_... / rk_test_...) are allowed in this environment'
    )
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey)
  }

  return stripeClient
}
