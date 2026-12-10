import { NextResponse } from 'next/server'

const unavailable = () =>
  NextResponse.json(
    {
      status: 'not_implemented',
      code: 'EXPERIENCES_API_NOT_IMPLEMENTED',
      message:
        'This placeholder endpoint does not read or write production experience data. Do not treat its response as an experience or booking confirmation.',
    },
    { status: 501 }
  )

export async function GET() {
  return unavailable()
}

export async function POST() {
  return unavailable()
}

export async function PUT() {
  return unavailable()
}

export async function DELETE() {
  return unavailable()
}
