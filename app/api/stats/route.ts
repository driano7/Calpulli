'use server'

import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    {
      status: 'unavailable',
      data: null,
      message:
        'Public aggregate statistics are not exposed. Use /api/knowledge/index for catalog counts.',
    },
    { status: 501 }
  )
}
