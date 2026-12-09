export const LEGACY_QR_TOKEN_MAP: Record<string, string> = {
  qr_001: 'MUVEQR-MainEntrance-xK9mP2nQ8vR3tL7w',
  qr_002: 'MUVEQR-Office-yJ4nM6pS1uW5eA8d',
  qr_003: 'MUVEQR-Warehouse-zH7kB9qT0iC4fG2x',
}

export function isUuid(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val || '')
}

/**
 * Extracts a normalized checkpoint token from any scanned QR payload:
 * - Full legacy URLs (e.g. https://muveqr.app/scan/MUVEQR-...)
 * - Current Vercel URLs (e.g. https://muve-qr.vercel.app/scan/MUVEQR-...)
 * - Query param URLs (e.g. https://muveqr.app/scan?token=MUVEQR-...)
 * - Raw tokens (MUVEQR-...), UUIDs, or legacy short IDs (qr_001)
 */
export function extractCleanQrToken(rawInput: string): string {
  const trimmed = (rawInput || '').trim()
  if (!trimmed) return ''

  let candidate = trimmed

  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed)
      const queryToken = parsed.searchParams.get('token') || parsed.searchParams.get('qr')
      if (queryToken && queryToken.trim()) {
        candidate = queryToken.trim()
      } else {
        const segments = parsed.pathname.split('/').filter(Boolean)
        if (segments.length > 0) {
          candidate = segments[segments.length - 1]
        }
      }
    } else if (/[?&](?:token|qr)=/i.test(trimmed) || /^(?:token|qr)=/i.test(trimmed)) {
      const queryMatch = trimmed.match(/(?:^|[?&])(?:token|qr)=([^&#]+)/i)
      if (queryMatch?.[1]) {
        candidate = queryMatch[1]
      }
    } else if (trimmed.includes('/scan/') || trimmed.startsWith('/') || (!/\s/.test(trimmed) && trimmed.includes('/'))) {
      const cleanPath = trimmed.split('?')[0].split('#')[0]
      const segments = cleanPath.split('/').filter(Boolean)
      if (segments.length > 0) {
        candidate = segments[segments.length - 1]
      }
    }
  } catch {
    const withoutQuery = trimmed.split('?')[0].split('#')[0]
    const segments = withoutQuery.split('/').filter(Boolean)
    if (segments.length > 0) {
      candidate = segments[segments.length - 1]
    }
  }

  try {
    candidate = decodeURIComponent(candidate)
  } catch {
    // Keep as-is if percent-encoding is malformed
  }

  candidate = candidate.trim()
  return LEGACY_QR_TOKEN_MAP[candidate.toLowerCase()] || candidate
}
