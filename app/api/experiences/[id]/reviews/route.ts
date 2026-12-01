'use server'

import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json(
    {
      status: 'success',
      data: {
        reviews: [],
        average_rating: null,
        total_reviews: 0,
      },
      message: 'No synthetic reviews exposed. Real reviews live in /api/tours/reviews.',
    },
    { status: 200 }
  )
}
