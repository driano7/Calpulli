import { NextResponse } from 'next/server'

const unavailable = () =>
  NextResponse.json(
    {
      status: 'not_implemented',
      code: 'EXPERIENCE_DETAIL_API_NOT_IMPLEMENTED',
      message:
        'This placeholder endpoint does not read production experience data or create bookings. No reservation has been made.',
    },
    { status: 501 }
  )

export async function GET() {
  return unavailable()
}

export async function POST() {
  return unavailable()
}
