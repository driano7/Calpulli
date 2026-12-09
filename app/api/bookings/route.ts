import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    {
      status: 'not_implemented',
      code: 'BOOKING_HISTORY_NOT_IMPLEMENTED',
      data: null,
      message:
        'This placeholder endpoint does not read production bookings. No booking information is available from this route.',
    },
    { status: 501 }
  )
}
