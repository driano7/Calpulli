'use server'

import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    {
      status: 'not_found',
      data: null,
      message: 'Legacy mock experience endpoint removed. Use /api/knowledge/journeys.',
    },
    { status: 404 }
  )
}
