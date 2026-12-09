import React from 'react'
import { PublicCheckpointForm } from '@/components/public/PublicCheckpointForm'
import { extractCleanQrToken } from '@/lib/qr-token'

interface ScanTokenPageProps {
  params: Promise<{ token: string }>
}

export default async function ScanTokenPage({ params }: ScanTokenPageProps) {
  const { token } = await params
  const cleanToken = extractCleanQrToken(token)

  return <PublicCheckpointForm token={cleanToken} />
}
