import { NextRequest, NextResponse } from 'next/server'
import { formatPublicCheckpointInfo, resolveCheckpointByToken } from '@/lib/qr-lookup'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const token = (searchParams.get('token') || '').trim()

    if (!token) {
      return NextResponse.json({ success: false, message: 'Token is required' }, { status: 400 })
    }

    const matchedQR = await resolveCheckpointByToken(token)

    if (!matchedQR) {
      return NextResponse.json(
        {
          success: false,
          message: 'Checkpoint QR code not found in directory',
        },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      checkpoint: formatPublicCheckpointInfo(matchedQR),
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}
