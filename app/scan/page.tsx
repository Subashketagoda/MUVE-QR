import React from 'react'
import { PublicCheckpointForm } from '@/components/public/PublicCheckpointForm'
import { PublicScannerView } from '@/components/public/PublicScannerView'
import { extractCleanQrToken } from '@/lib/qr-token'

interface ScanPageProps {
  searchParams: Promise<{ token?: string }>
}

export default async function ScanPage({ searchParams }: ScanPageProps) {
  const { token } = await searchParams
  const cleanToken = token ? extractCleanQrToken(token) : ''

  if (cleanToken) {
    return <PublicCheckpointForm token={cleanToken} />
  }

  return <PublicScannerView />
}
