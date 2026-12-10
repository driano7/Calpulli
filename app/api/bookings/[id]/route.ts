import { NextResponse } from 'next/server'

const unavailable = () =>
  NextResponse.json(
    {
      status: 'not_implemented',
      code: 'BOOKING_MUTATION_NOT_IMPLEMENTED',
      message:
        'This placeholder endpoint cannot update or cancel production bookings. No booking state has changed.',
    },
    { status: 501 }
  )

export async function POST() {
  return unavailable()
}

export async function DELETE() {
  return unavailable()
}
