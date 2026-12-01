'use server'

import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    {
      status: 'success',
      data: {
        experiences: [],
      },
      message: 'Legacy mock experiences removed. Use /api/knowledge/journeys for real catalog.',
    },
    { status: 200 }
  )
}
