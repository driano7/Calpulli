import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    {
      status: 'unavailable',
      code: 'LIVE_AVAILABILITY_NOT_IMPLEMENTED',
      data: null,
      message:
        'Live availability is not implemented on this endpoint. Do not infer available dates or promise a place.',
    },
    { status: 501 }
  )
}
