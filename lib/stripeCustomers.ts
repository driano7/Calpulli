// MIT License - Copyright (c) 2024-2026 Donovan Riaño / Calpulli CDMX - See LICENSE
// Stripe Customers para usuarios REGISTRADOS de Calpulli.
//
// Cada usuario con cuenta tiene (a lo más) un Customer de Stripe, guardado
// en users.stripe_customer_id. Al pagar logueado, el checkout usa ese
// customer y Stripe guarda la tarjeta (setup_future_usage) para mostrarla
// en próximos pagos. Los INVITADOS no tienen customer: usan Link.
//
// Ningún fallo aquí debe bloquear una compra: quien llama decide el
// fallback (seguir como invitado).
import { getStripeClient } from '@/lib/stripe'
import { turso } from '@/lib/turso'

let columnEnsured = false

async function ensureStripeCustomerColumn() {
  if (columnEnsured) return
  try {
    await turso.execute('ALTER TABLE users ADD COLUMN stripe_customer_id TEXT')
  } catch {
    /* la columna ya existe */
  }
  columnEnsured = true
}

export interface StripeCustomerUser {
  id: string
  email: string
  firstName?: string | null
  lastName?: string | null
}

/** Devuelve el customer id guardado del usuario, sin crear uno nuevo. */
export async function getStripeCustomerId(userId: string): Promise<string | null> {
  await ensureStripeCustomerColumn()
  const found = await turso.execute({
    sql: 'SELECT stripe_customer_id FROM users WHERE id = ?',
    args: [userId],
  })
  const value = (found.rows[0] as any)?.stripe_customer_id
  return typeof value === 'string' && value ? value : null
}

/**
 * Devuelve el Stripe Customer del usuario, creándolo si no existe (o si el
 * guardado ya no existe en Stripe). Devuelve null ante cualquier error.
 */
export async function getOrCreateStripeCustomer(
  user: StripeCustomerUser
): Promise<string | null> {
  try {
    const stripe = getStripeClient()
    const existing = await getStripeCustomerId(user.id)
    if (existing) {
      try {
        const customer: any = await stripe.customers.retrieve(existing)
        if (customer && !customer.deleted) return existing
      } catch {
        /* el customer guardado ya no existe: se crea otro */
      }
    }

    const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
    const created = await stripe.customers.create({
      email: user.email,
      ...(name ? { name } : {}),
      metadata: { calpulli_user_id: String(user.id) },
    })
    await turso.execute({
      sql: 'UPDATE users SET stripe_customer_id = ? WHERE id = ?',
      args: [created.id, user.id],
    })
    return created.id
  } catch (err) {
    console.error('[stripeCustomers] getOrCreate error:', err)
    return null
  }
}
