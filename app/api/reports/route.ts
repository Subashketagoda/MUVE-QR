import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { INITIAL_QR_CODES, INITIAL_SCANS, INITIAL_USERS } from '@/lib/demo-store'
import backupQRCodes from '@/lib/initial-qr-codes.json'
import { getAllIncidents } from '@/lib/incidents-store'
import { QRCodeRow, ScanLogRow, UserRow } from '@/types/database'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function extractFloor(locationName: string): string {
  const loc = (locationName || '').trim()
  if (!loc) return 'Main Area'
  if (loc.includes('-')) return loc.split('-')[0].trim()
  if (loc.includes('/')) return loc.split('/')[0].trim()
  return 'Main Area'
}

function getTzDateRange(dateStr: string, isEnd: boolean, timeZone: string): string {
  if (dateStr.includes('T')) return dateStr
  const timePart = isEnd ? '23:59:59.999' : '00:00:00.000'
  try {
    let offset = '+05:30'
    if (timeZone === 'UTC') {
      offset = 'Z'
    } else {
      const testDate = new Date(`${dateStr}T12:00:00Z`)
      const dtf = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
      const parts = dtf.formatToParts(testDate)
      const tzPart = parts.find((p) => p.type === 'timeZoneName')
      if (tzPart && tzPart.value.startsWith('GMT')) {
        offset = tzPart.value.replace('GMT', '')
        if (offset === '') offset = 'Z'
      }
    }
    const d = new Date(`${dateStr}T${timePart}${offset}`)
    if (!isNaN(d.getTime())) return d.toISOString()
  } catch {}
  return `${dateStr}T${timePart}Z`
}

function formatScanDateTime(scannedAt: string, tz: string) {
  const d = new Date(scannedAt)
  if (isNaN(d.getTime())) {
    return { dateStr: scannedAt || 'N/A', time12: '', time24: '' }
  }
  return {
    dateStr: d.toLocaleDateString('en-GB', { timeZone: tz }),
    time12: d.toLocaleTimeString('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }),
    time24: d.toLocaleTimeString('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }),
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const userId = searchParams.get('userId')
    const qrId = searchParams.get('qrId')
    const status = searchParams.get('status')
    const floorFilter = searchParams.get('floor')
    let tz = searchParams.get('timezone') || ''

    const isSupabaseConfigured =
      !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-project-id')

    if (!tz && isSupabaseConfigured) {
      try {
        const { data: tzSetting } = await (supabaseAdmin as any)
          .from('settings')
          .select('value')
          .eq('key', 'timezone')
          .maybeSingle()
        if (tzSetting?.value && tzSetting.value !== 'UTC') {
          tz = tzSetting.value
        }
      } catch {}
    }
    if (!tz || tz === 'UTC') tz = 'Asia/Colombo'

    let scans: ScanLogRow[] = []
    let allUsers: UserRow[] = []
    let allQRCodes: QRCodeRow[] = []

    if (isSupabaseConfigured) {
      const [{ data: qrData }, { data: userData }] = await Promise.all([
        (supabaseAdmin as any).from('qr_codes').select('*').order('created_at', { ascending: true }),
        (supabaseAdmin as any).from('users').select('*').order('full_name', { ascending: true }),
      ])

      allQRCodes = (qrData && qrData.length > 0 ? qrData : backupQRCodes) as QRCodeRow[]
      allUsers = (userData && userData.length > 0 ? userData : INITIAL_USERS) as UserRow[]

      // Paginate scan_logs so >1,000 rows are never truncated
      const PAGE_SIZE = 1000
      let offset = 0
      while (true) {
        let query = supabaseAdmin
          .from('scan_logs')
          .select('*')
          .order('scanned_at', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1)

        if (startDate) {
          query = query.gte('scanned_at', getTzDateRange(startDate, false, tz))
        }
        if (endDate) {
          query = query.lte('scanned_at', getTzDateRange(endDate, true, tz))
        }
        if (userId) query = query.eq('user_id', userId)
        if (qrId) query = query.eq('qr_id', qrId)
        if (status && status !== 'rejected') {
          query = query.eq('status', status)
        } else if (status === 'rejected') {
          query = query.neq('status', 'success')
        }

        const { data, error } = await query
        if (error) throw error
        if (!data || data.length === 0) break
        scans.push(...(data as ScanLogRow[]))
        if (data.length < PAGE_SIZE) break
        offset += PAGE_SIZE
      }
    } else {
      allQRCodes = (backupQRCodes || INITIAL_QR_CODES) as QRCodeRow[]
      allUsers = INITIAL_USERS
      scans = [...INITIAL_SCANS]

      if (startDate) {
        const start = new Date(getTzDateRange(startDate, false, tz))
        scans = scans.filter((s) => new Date(s.scanned_at) >= start)
      }
      if (endDate) {
        const end = new Date(getTzDateRange(endDate, true, tz))
        scans = scans.filter((s) => new Date(s.scanned_at) <= end)
      }
      if (userId) scans = scans.filter((s) => s.user_id === userId)
      if (qrId) scans = scans.filter((s) => s.qr_id === qrId)
      if (status && status !== 'rejected') {
        scans = scans.filter((s) => s.status === status)
      } else if (status === 'rejected') {
        scans = scans.filter((s) => s.status !== 'success')
      }
    }

    // Apply optional floor filter
    if (floorFilter) {
      scans = scans.filter((s) => extractFloor(s.location_name) === floorFilter)
    }

    const userMap: Record<string, { full_name: string; email: string }> = {}
    allUsers.forEach((u) => {
      userMap[u.id] = { full_name: u.full_name, email: u.email }
    })

    const resolveUserName = (uid: string) =>
      userMap[uid]?.full_name ||
      (uid === '00000000-0000-0000-0000-000000000001'
        ? 'System Admin'
        : uid === '00000000-0000-0000-0000-000000000002'
        ? 'User 01'
        : 'User ' + (uid ? String(uid).slice(-4) : ''))

    // 1. Detailed Scan Report rows
    const reportData = scans.map((row) => {
      const { dateStr, time12, time24 } = formatScanDateTime(row.scanned_at, tz)
      return {
        id: row.id,
        date: dateStr,
        time: time12,
        time_12: time12,
        time_24: time24,
        user: resolveUserName(row.user_id),
        user_email: userMap[row.user_id]?.email || '',
        qr: row.qr_name || 'N/A',
        location: row.location_name || 'N/A',
        floor: extractFloor(row.location_name),
        token: row.qr_token || 'N/A',
        status: row.status || 'success',
        device: row.device_info || 'Mobile Device',
        latitude: row.latitude ?? 'N/A',
        longitude: row.longitude ?? 'N/A',
        scanned_at: row.scanned_at,
      }
    })

    // Filter QRs by floor/qrId for checkpoint/floor coverage calculations
    const scopedQRs = allQRCodes.filter((q) => {
      if (q.status === 'archived') return false
      if (qrId && q.id !== qrId) return false
      if (floorFilter && extractFloor(q.location_name) !== floorFilter) return false
      return true
    })
    const totalCheckpoints = Math.max(scopedQRs.length, 1)

    // 2. Staff Summary
    const staffStatsMap: Record<
      string,
      {
        id: string
        full_name: string
        email: string
        total_scans: number
        success_scans: number
        rejected_scans: number
        checkpoints: Set<string>
        first_scan_at: string | null
        last_scan_at: string | null
      }
    > = {}

    allUsers
      .filter((u) => u.role === 'user' || !userId || u.id === userId)
      .forEach((u) => {
        if (userId && u.id !== userId) return
        staffStatsMap[u.id] = {
          id: u.id,
          full_name: u.full_name,
          email: u.email,
          total_scans: 0,
          success_scans: 0,
          rejected_scans: 0,
          checkpoints: new Set(),
          first_scan_at: null,
          last_scan_at: null,
        }
      })

    scans.forEach((s) => {
      if (!staffStatsMap[s.user_id]) {
        staffStatsMap[s.user_id] = {
          id: s.user_id,
          full_name: resolveUserName(s.user_id),
          email: userMap[s.user_id]?.email || '',
          total_scans: 0,
          success_scans: 0,
          rejected_scans: 0,
          checkpoints: new Set(),
          first_scan_at: null,
          last_scan_at: null,
        }
      }
      const entry = staffStatsMap[s.user_id]
      entry.total_scans++
      if (s.status === 'success') {
        entry.success_scans++
        entry.checkpoints.add(s.qr_id || s.location_name)
      } else {
        entry.rejected_scans++
      }
      if (!entry.last_scan_at || new Date(s.scanned_at) > new Date(entry.last_scan_at)) {
        entry.last_scan_at = s.scanned_at
      }
      if (!entry.first_scan_at || new Date(s.scanned_at) < new Date(entry.first_scan_at)) {
        entry.first_scan_at = s.scanned_at
      }
    })

    const staffSummary = Object.values(staffStatsMap)
      .map((st) => ({
        id: st.id,
        full_name: st.full_name,
        email: st.email,
        total_scans: st.total_scans,
        success_scans: st.success_scans,
        rejected_scans: st.rejected_scans,
        distinct_checkpoints: st.checkpoints.size,
        coverage_pct: Math.min(100, Math.round((st.checkpoints.size / totalCheckpoints) * 100)),
        first_scan_at: st.first_scan_at,
        last_scan_at: st.last_scan_at,
      }))
      .sort((a, b) => b.total_scans - a.total_scans || a.full_name.localeCompare(b.full_name))

    // 3. Checkpoint Coverage Summary (includes unvisited 0-scan checkpoints!)
    const cpMap: Record<
      string,
      {
        id: string
        name: string
        location_name: string
        floor: string
        visits: number
        success_visits: number
        last_scanned_at: string | null
      }
    > = {}

    scopedQRs.forEach((q) => {
      cpMap[q.id] = {
        id: q.id,
        name: q.name,
        location_name: q.location_name,
        floor: extractFloor(q.location_name),
        visits: 0,
        success_visits: 0,
        last_scanned_at: null,
      }
    })

    scans.forEach((s) => {
      const target =
        cpMap[s.qr_id] ||
        Object.values(cpMap).find(
          (c) => c.location_name.toLowerCase() === (s.location_name || '').toLowerCase()
        )
      if (target) {
        target.visits++
        if (s.status === 'success') target.success_visits++
        if (!target.last_scanned_at || new Date(s.scanned_at) > new Date(target.last_scanned_at)) {
          target.last_scanned_at = s.scanned_at
        }
      }
    })

    const checkpointSummary = Object.values(cpMap)
      .map((cp) => ({
        ...cp,
        coverage_status: cp.visits >= 3 ? 'Optimal' : cp.visits > 0 ? 'Moderate' : 'Unvisited',
      }))
      .sort((a, b) => b.visits - a.visits || a.location_name.localeCompare(b.location_name))

    // 4. Floor & Zone Summary
    const floorStatsMap: Record<
      string,
      { floor: string; total_checkpoints: number; inspected: Set<string>; total_scans: number }
    > = {}

    scopedQRs.forEach((q) => {
      const fl = extractFloor(q.location_name)
      if (!floorStatsMap[fl]) {
        floorStatsMap[fl] = { floor: fl, total_checkpoints: 0, inspected: new Set(), total_scans: 0 }
      }
      floorStatsMap[fl].total_checkpoints++
    })

    scans.forEach((s) => {
      const fl = extractFloor(s.location_name)
      if (!floorStatsMap[fl]) {
        floorStatsMap[fl] = { floor: fl, total_checkpoints: 0, inspected: new Set(), total_scans: 0 }
      }
      floorStatsMap[fl].total_scans++
      if (s.status === 'success') {
        floorStatsMap[fl].inspected.add(s.qr_id || s.location_name)
      }
    })

    const floorSummary = Object.values(floorStatsMap).map((f) => ({
      floor: f.floor,
      total_checkpoints: f.total_checkpoints,
      inspected_checkpoints: f.inspected.size,
      unvisited_checkpoints: Math.max(0, f.total_checkpoints - f.inspected.size),
      coverage_pct:
        f.total_checkpoints > 0
          ? Math.min(100, Math.round((f.inspected.size / f.total_checkpoints) * 100))
          : 0,
      total_scans: f.total_scans,
    }))

    // 5. Incidents & Hazards Summary
    let incidents = await getAllIncidents()
    if (startDate) {
      const start = new Date(getTzDateRange(startDate, false, tz))
      incidents = incidents.filter((i) => new Date(i.created_at) >= start)
    }
    if (endDate) {
      const end = new Date(getTzDateRange(endDate, true, tz))
      incidents = incidents.filter((i) => new Date(i.created_at) <= end)
    }
    if (floorFilter) {
      incidents = incidents.filter((i) => extractFloor(i.location_name) === floorFilter)
    }

    const incidentsSummary = incidents.map((i) => {
      const { dateStr, time12 } = formatScanDateTime(i.created_at, tz)
      return {
        id: i.id,
        date: dateStr,
        time: time12,
        title: i.title,
        category: i.category,
        severity: i.severity,
        status: i.status,
        location_name: i.location_name,
        reported_by_name: i.reported_by_name,
        action_taken: i.action_taken || '',
        created_at: i.created_at,
      }
    })

    const floors = Array.from(new Set(allQRCodes.map((q) => extractFloor(q.location_name)))).sort()
    const successfulScans = scans.filter((s) => s.status === 'success').length
    const inspectedCount = checkpointSummary.filter((c) => c.visits > 0).length

    return NextResponse.json({
      success: true,
      timezone: tz,
      report: reportData,
      staffSummary,
      checkpointSummary,
      floorSummary,
      incidentsSummary,
      floors,
      summary: {
        totalScans: scans.length,
        successfulScans,
        rejectedScans: scans.length - successfulScans,
        uniqueStaff: staffSummary.filter((s) => s.total_scans > 0).length,
        uniqueCheckpoints: inspectedCount,
        totalCheckpoints: scopedQRs.length,
        overallCoveragePct:
          scopedQRs.length > 0 ? Math.min(100, Math.round((inspectedCount / scopedQRs.length) * 100)) : 0,
        totalIncidents: incidentsSummary.length,
        openIncidents: incidentsSummary.filter((i) => i.status !== 'resolved' && i.status !== 'dismissed')
          .length,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}
