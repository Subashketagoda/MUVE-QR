import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { INITIAL_SCANS, INITIAL_USERS, INITIAL_QR_CODES } from '@/lib/demo-store'
import backupQRCodes from '@/lib/initial-qr-codes.json'
import { QRCodeRow, ScanLogRow, UserRow } from '@/types/database'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function getDateKeyInTz(date: Date, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
  } catch {
    return date.toISOString().split('T')[0]
  }
}

function getHourInTz(date: Date, tz: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date)
    const hourPart = parts.find((p) => p.type === 'hour')?.value
    const h = hourPart ? parseInt(hourPart, 10) : date.getHours()
    return Number.isFinite(h) ? h % 24 : date.getHours()
  } catch {
    return date.getHours()
  }
}

function getStartOfTodayInTz(now: Date, tz: string): Date {
  try {
    const dateKey = getDateKeyInTz(now, tz)
    const [y, m, d] = dateKey.split('-').map(Number)
    const utcGuess = Date.UTC(y, m - 1, d, 0, 0, 0)
    const utcNow = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()
    const tzNow = new Date(now.toLocaleString('en-US', { timeZone: tz })).getTime()
    const offsetMs = tzNow - utcNow
    return new Date(utcGuess - offsetMs)
  } catch {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const timeframe = searchParams.get('timeframe') || '7d' // 'today' | '7d' | '30d' | 'all'
    const filterUserId = searchParams.get('userId') || ''
    const requestedTz = searchParams.get('timezone') || searchParams.get('tz') || ''

    const isSupabaseConfigured =
      !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-project-id')

    let tz = requestedTz && requestedTz !== 'UTC' ? requestedTz : 'Asia/Colombo'
    if (isSupabaseConfigured && !requestedTz) {
      try {
        const { data: tzRow } = await (supabaseAdmin as any)
          .from('settings')
          .select('value')
          .eq('key', 'timezone')
          .maybeSingle()
        if (tzRow?.value && tzRow.value !== 'UTC') {
          tz = tzRow.value
        }
      } catch {}
    }

    const now = new Date()
    let startDate: Date
    if (timeframe === 'today') {
      startDate = getStartOfTodayInTz(now, tz)
    } else if (timeframe === '7d') {
      startDate = new Date(now.getTime() - 7 * 86400000)
    } else if (timeframe === '30d') {
      startDate = new Date(now.getTime() - 30 * 86400000)
    } else {
      startDate = new Date(0) // all time
    }

    let allScans: ScanLogRow[] = []
    let allUsers: UserRow[] = []
    let allQRCodes: QRCodeRow[] = []

    if (isSupabaseConfigured) {
      // 1. Fetch QR codes
      const { data: qrData } = await (supabaseAdmin as any)
        .from('qr_codes')
        .select('*')
        .order('created_at', { ascending: true })
      allQRCodes = (qrData && qrData.length > 0 ? qrData : backupQRCodes) as QRCodeRow[]

      // 2. Fetch users
      const { data: userData } = await (supabaseAdmin as any)
        .from('users')
        .select('*')
        .order('full_name', { ascending: true })
      allUsers = (userData && userData.length > 0 ? userData : INITIAL_USERS) as UserRow[]

      // 3. Fetch scans with pagination so >1,000 rows are never truncated
      const PAGE_SIZE = 1000
      let offset = 0
      while (true) {
        let query = (supabaseAdmin as any)
          .from('scan_logs')
          .select('*')
          .order('scanned_at', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1)

        if (timeframe !== 'all') {
          query = query.gte('scanned_at', startDate.toISOString())
        }
        if (filterUserId) {
          query = query.eq('user_id', filterUserId)
        }

        const { data: pageData, error: pageErr } = await query
        if (pageErr || !pageData || pageData.length === 0) break
        allScans.push(...(pageData as ScanLogRow[]))
        if (pageData.length < PAGE_SIZE) break
        offset += PAGE_SIZE
      }
    } else {
      allQRCodes = (backupQRCodes || INITIAL_QR_CODES) as QRCodeRow[]
      allUsers = INITIAL_USERS
      allScans = INITIAL_SCANS
      if (filterUserId) {
        allScans = allScans.filter((s) => s.user_id === filterUserId)
      }
    }

    const filteredScans = allScans.filter((s) => {
      const d = new Date(s.scanned_at)
      return !isNaN(d.getTime()) && d >= startDate
    })

    const totalScans = filteredScans.length
    const successfulScans = filteredScans.filter((s) => s.status === 'success').length
    const rejectedScans = totalScans - successfulScans
    const successRate = totalScans > 0 ? Math.round((successfulScans / totalScans) * 1000) / 10 : 100

    // Unique QR codes covered in period
    const totalCheckpoints = allQRCodes.length || 53
    const scannedQrTokens = new Set(filteredScans.map((s) => s.qr_token || s.qr_id))
    const checkpointsCoveredCount = scannedQrTokens.size
    const coverageRate = totalCheckpoints > 0
      ? Math.min(100, Math.round((checkpointsCoveredCount / totalCheckpoints) * 1000) / 10)
      : 0

    // Overall Compliance Score (Weighted: 60% coverage + 40% success rate)
    const complianceScore = Math.round(coverageRate * 0.6 + successRate * 0.4)

    // Average Pace calculation: compute average interval between sequential scans by the same officer
    const userScansMap: Record<string, ScanLogRow[]> = {}
    filteredScans.forEach((s) => {
      const uid = s.user_id || 'unknown'
      if (!userScansMap[uid]) userScansMap[uid] = []
      userScansMap[uid].push(s)
    })

    let totalIntervalMs = 0
    let intervalCount = 0

    Object.values(userScansMap).forEach((scans) => {
      const sorted = [...scans].sort(
        (a, b) => new Date(a.scanned_at).getTime() - new Date(b.scanned_at).getTime()
      )
      for (let i = 1; i < sorted.length; i++) {
        const diffMs = new Date(sorted[i].scanned_at).getTime() - new Date(sorted[i - 1].scanned_at).getTime()
        // If scans were within 2 hours of each other, count as part of a patrol cycle
        if (diffMs > 0 && diffMs <= 2 * 3600 * 1000) {
          totalIntervalMs += diffMs
          intervalCount++
        }
      }
    })

    const avgPaceMinutes =
      intervalCount > 0 ? Math.round((totalIntervalMs / intervalCount / 60000) * 10) / 10 : 3.5

    // Officer Leaderboard
    const officerLeaderboard = allUsers
      .filter((u) => u.role !== 'admin' || (userScansMap[u.id] && userScansMap[u.id].length > 0))
      .map((u) => {
        const uScans = userScansMap[u.id] || []
        const uSuccess = uScans.filter((s) => s.status === 'success').length
        const uQrTokens = new Set(uScans.map((s) => s.qr_token || s.qr_id))
        const uDistinctQrs = uQrTokens.size
        const uCoveragePct =
          totalCheckpoints > 0 ? Math.min(100, Math.round((uDistinctQrs / totalCheckpoints) * 100)) : 0

        // User pace
        let uIntervalMs = 0
        let uIntervalCount = 0
        const sorted = [...uScans].sort(
          (a, b) => new Date(a.scanned_at).getTime() - new Date(b.scanned_at).getTime()
        )
        for (let i = 1; i < sorted.length; i++) {
          const diff = new Date(sorted[i].scanned_at).getTime() - new Date(sorted[i - 1].scanned_at).getTime()
          if (diff > 0 && diff <= 2 * 3600 * 1000) {
            uIntervalMs += diff
            uIntervalCount++
          }
        }
        const uPace =
          uIntervalCount > 0 ? Math.round((uIntervalMs / uIntervalCount / 60000) * 10) / 10 : null

        const lastScan = uScans[0]?.scanned_at || null
        const lastLocation = uScans[0]?.location_name || uScans[0]?.qr_name || null

        // Performance Score
        let score = Math.round(uCoveragePct * 0.7 + (uScans.length > 0 ? (uSuccess / uScans.length) * 30 : 0))
        let rating = 'Exceptional'
        if (score < 40) rating = 'Needs Review'
        else if (score < 75) rating = 'Good'

        return {
          id: u.id,
          full_name: u.full_name || 'Officer',
          email: u.email,
          phone: u.phone || 'N/A',
          role: u.role,
          total_scans: uScans.length,
          successful_scans: uSuccess,
          distinct_checkpoints: uDistinctQrs,
          coverage_pct: uCoveragePct,
          avg_pace_minutes: uPace,
          score,
          rating,
          last_scanned_at: lastScan,
          last_scanned_location: lastLocation,
        }
      })
      .sort((a, b) => b.total_scans - a.total_scans || b.score - a.score)

    // Checkpoint Visit Stats (Hotspots & Coldspots)
    const qrVisitCounts: Record<string, { count: number; lastScanned: string | null; qr: QRCodeRow }> = {}
    allQRCodes.forEach((q) => {
      const key = q.token || q.id
      qrVisitCounts[key] = { count: 0, lastScanned: null, qr: q }
    })

    filteredScans.forEach((s) => {
      const key = s.qr_token || s.qr_id
      if (qrVisitCounts[key]) {
        qrVisitCounts[key].count++
        if (!qrVisitCounts[key].lastScanned || new Date(s.scanned_at) > new Date(qrVisitCounts[key].lastScanned!)) {
          qrVisitCounts[key].lastScanned = s.scanned_at
        }
      }
    })

    const checkpointStats = Object.values(qrVisitCounts).map((item) => ({
      id: item.qr.id,
      name: item.qr.name,
      location_name: item.qr.location_name,
      token: item.qr.token,
      visits: item.count,
      last_scanned_at: item.lastScanned,
      status: item.count >= 3 ? 'Optimal' : item.count > 0 ? 'Moderate' : 'Unvisited',
    })).sort((a, b) => b.visits - a.visits)

    const topCheckpoints = checkpointStats.slice(0, 7)
    const neglectedCheckpoints = checkpointStats.filter((c) => c.visits === 0).slice(0, 7)

    // Floor-wise distribution (coverage = distinct checkpoints inspected / total checkpoints on that floor)
    const floorMap: Record<string, { visits: number; totalPoints: number; uniquePoints: Set<string> }> = {}
    allQRCodes.forEach((q) => {
      const floor = q.location_name.includes('-')
        ? q.location_name.split('-')[0].trim()
        : q.location_name.includes('/')
        ? q.location_name.split('/')[0].trim()
        : 'Main Area'

      if (!floorMap[floor]) floorMap[floor] = { visits: 0, totalPoints: 0, uniquePoints: new Set() }
      floorMap[floor].totalPoints++
    })

    filteredScans.forEach((s) => {
      const floor = s.location_name.includes('-')
        ? s.location_name.split('-')[0].trim()
        : s.location_name.includes('/')
        ? s.location_name.split('/')[0].trim()
        : 'Main Area'

      if (!floorMap[floor]) floorMap[floor] = { visits: 0, totalPoints: 0, uniquePoints: new Set() }
      floorMap[floor].visits++
      if (s.status === 'success') {
        floorMap[floor].uniquePoints.add(s.qr_id || s.location_name)
      }
    })

    const floorDistribution = Object.entries(floorMap).map(([floor, val]) => ({
      floor,
      visits: val.visits,
      inspectedPoints: val.uniquePoints.size,
      totalPoints: val.totalPoints,
      coveragePct: val.totalPoints > 0 ? Math.min(100, Math.round((val.uniquePoints.size / val.totalPoints) * 100)) : 0,
    })).slice(0, 8)

    // Time-series Activity Trend (in local timezone)
    let trendData: { label: string; scans: number; success: number }[] = []
    if (timeframe === 'today') {
      // Group by hours 00:00 to 23:00 in local timezone
      const hourlyMap: Record<number, { scans: number; success: number }> = {}
      for (let h = 0; h < 24; h++) hourlyMap[h] = { scans: 0, success: 0 }

      filteredScans.forEach((s) => {
        const d = new Date(s.scanned_at)
        const h = getHourInTz(d, tz)
        if (hourlyMap[h]) {
          hourlyMap[h].scans++
          if (s.status === 'success') hourlyMap[h].success++
        }
      })

      trendData = Object.entries(hourlyMap).map(([h, val]) => ({
        label: `${String(h).padStart(2, '0')}:00`,
        scans: val.scans,
        success: val.success,
      }))
    } else {
      // Group by Days (last 7 or 30 days) in local timezone
      const dayCount = timeframe === '30d' ? 30 : 7
      const dayMap: Record<string, { scans: number; success: number }> = {}

      for (let i = dayCount - 1; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 86400000)
        const dateKey = getDateKeyInTz(d, tz)
        dayMap[dateKey] = { scans: 0, success: 0 }
      }

      filteredScans.forEach((s) => {
        const d = new Date(s.scanned_at)
        const key = getDateKeyInTz(d, tz)
        if (dayMap[key]) {
          dayMap[key].scans++
          if (s.status === 'success') dayMap[key].success++
        }
      })

      trendData = Object.entries(dayMap).map(([key, val]) => {
        const [y, m, day] = key.split('-').map(Number)
        const d = new Date(Date.UTC(y, m - 1, day, 12, 0, 0))
        const label = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })
        return {
          label,
          scans: val.scans,
          success: val.success,
        }
      })
    }

    const userNameById: Record<string, string> = {}
    allUsers.forEach((u) => {
      userNameById[u.id] = u.full_name || u.email || 'Officer'
    })

    const recentScans = [...filteredScans]
      .sort((a, b) => new Date(b.scanned_at).getTime() - new Date(a.scanned_at).getTime())
      .slice(0, 20)
      .map((s) => ({
        id: s.id,
        user_id: s.user_id,
        user_name: (s as any).user_name || (s.user_id ? userNameById[s.user_id] : undefined) || 'Officer',
        location_name: s.location_name || s.qr_name || 'Checkpoint',
        qr_token: s.qr_token || '',
        status: s.status || 'success',
        scanned_at: s.scanned_at,
      }))

    return NextResponse.json({
      success: true,
      timeframe,
      kpis: {
        totalScans,
        successfulScans,
        rejectedScans,
        successRate,
        totalCheckpoints,
        checkpointsCoveredCount,
        coverageRate,
        complianceScore,
        avgPaceMinutes,
      },
      officerLeaderboard,
      checkpointStats,
      topCheckpoints,
      neglectedCheckpoints,
      floorDistribution,
      trendData,
      recentScans,
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}
