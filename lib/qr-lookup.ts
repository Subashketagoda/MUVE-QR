import { supabaseAdmin } from '@/lib/supabase/admin'
import { INITIAL_QR_CODES } from '@/lib/demo-store'
import backupQRCodes from '@/lib/initial-qr-codes.json'
import { QRCodeRow } from '@/types/database'
import { extractCleanQrToken, isUuid } from '@/lib/qr-token'

/**
 * Resolves a QR checkpoint across Supabase, backup JSON, and demo store
 * using normalized tokens, full legacy URLs, UUIDs, partial tokens, or names.
 */
export async function resolveCheckpointByToken(rawInput: string): Promise<QRCodeRow | null> {
  const raw = (rawInput || '').trim()
  const cleanToken = extractCleanQrToken(raw)
  if (!cleanToken && !raw) return null

  const isSupabaseConfigured =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-project-id')

  if (isSupabaseConfigured) {
    // 1. Exact clean token match
    if (cleanToken) {
      const { data: d1 } = await supabaseAdmin
        .from('qr_codes')
        .select('*')
        .eq('token', cleanToken)
        .maybeSingle()
      if (d1) return d1 as QRCodeRow
    }

    // 2. Raw token match if different from cleanToken
    if (raw && raw !== cleanToken) {
      const { data: d2 } = await supabaseAdmin
        .from('qr_codes')
        .select('*')
        .eq('token', raw)
        .maybeSingle()
      if (d2) return d2 as QRCodeRow
    }

    // 3. UUID id match
    if (isUuid(cleanToken)) {
      const { data: d3 } = await supabaseAdmin
        .from('qr_codes')
        .select('*')
        .eq('id', cleanToken)
        .maybeSingle()
      if (d3) return d3 as QRCodeRow
    }

    // 4. Partial MUVEQR- token match
    if (cleanToken.startsWith('MUVEQR-')) {
      const { data: d4 } = await supabaseAdmin
        .from('qr_codes')
        .select('*')
        .ilike('token', `%${cleanToken}%`)
        .limit(1)
        .maybeSingle()
      if (d4) return d4 as QRCodeRow
    }

    // 5. Name fallback match
    const { data: d5 } = await supabaseAdmin
      .from('qr_codes')
      .select('*')
      .ilike('name', cleanToken || raw)
      .limit(1)
      .maybeSingle()
    if (d5) return d5 as QRCodeRow
  }

  // Fallback to bundled 53-checkpoint JSON + in-memory demo store
  const allQrs = [...(backupQRCodes as QRCodeRow[]), ...INITIAL_QR_CODES]
  const cleanLower = cleanToken.toLowerCase()
  const rawLower = raw.toLowerCase()

  return (
    allQrs.find(
      (q) =>
        q.token === cleanToken ||
        q.token === raw ||
        q.id === cleanToken ||
        q.token.toLowerCase() === cleanLower ||
        q.name.toLowerCase() === cleanLower ||
        q.name.toLowerCase() === rawLower
    ) || null
  )
}

export function formatPublicCheckpointInfo(matchedQR: QRCodeRow) {
  const loc = matchedQR.location_name || matchedQR.name || 'Checkpoint'
  const floor = loc.includes('-')
    ? loc.split('-')[0].trim()
    : loc.includes('/')
    ? loc.split('/')[0].trim()
    : 'Main Building'

  return {
    id: matchedQR.id,
    name: matchedQR.name,
    location_name: matchedQR.location_name,
    description: matchedQR.description || 'Verified Facility Checkpoint',
    floor,
    token: matchedQR.token,
    status: matchedQR.status || 'active',
    org_name: 'MUVE Facility & Security Management',
  }
}
