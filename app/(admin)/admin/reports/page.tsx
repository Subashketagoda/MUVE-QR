'use client'

import React, { useEffect, useState } from 'react'
import {
  FileBarChart2,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Clock,
  Users,
  MapPin,
  Layers,
  AlertTriangle,
  ListChecks,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { toast } from 'sonner'
import { QRCodeRow, UserRow } from '@/types/database'

type ReportTab = 'detailed' | 'staff' | 'checkpoints' | 'floors' | 'incidents'

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>('detailed')
  const [reportData, setReportData] = useState<any[]>([])
  const [staffSummary, setStaffSummary] = useState<any[]>([])
  const [checkpointSummary, setCheckpointSummary] = useState<any[]>([])
  const [floorSummary, setFloorSummary] = useState<any[]>([])
  const [incidentsSummary, setIncidentsSummary] = useState<any[]>([])
  const [summary, setSummary] = useState<any>(null)
  const [floors, setFloors] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [qrCodes, setQrCodes] = useState<QRCodeRow[]>([])
  const [users, setUsers] = useState<UserRow[]>([])

  // Filters
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [selectedUser, setSelectedUser] = useState('')
  const [selectedQR, setSelectedQR] = useState('')
  const [selectedFloor, setSelectedFloor] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')
  const [onlyUnvisited, setOnlyUnvisited] = useState(false)

  useEffect(() => {
    fetchFilterOptions()
    fetchReport()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchFilterOptions = async () => {
    try {
      const [qrRes, userRes] = await Promise.all([fetch('/api/qr-codes'), fetch('/api/users')])
      const qrs = await qrRes.json()
      const usrs = await userRes.json()
      if (qrs.success) setQrCodes(qrs.qrCodes)
      if (usrs.success) setUsers(usrs.users)
    } catch (e) {
      console.error(e)
    }
  }

  function formatRowDateTime(
    scannedAt: string,
    fallbackDate?: string,
    fallbackTime?: string,
    fallbackTime24?: string
  ) {
    if (!scannedAt) {
      return {
        date: fallbackDate || 'N/A',
        time12: fallbackTime || 'N/A',
        time24: fallbackTime24 || fallbackTime || 'N/A',
      }
    }
    const d = new Date(scannedAt)
    if (isNaN(d.getTime())) {
      return {
        date: fallbackDate || 'N/A',
        time12: fallbackTime || 'N/A',
        time24: fallbackTime24 || fallbackTime || 'N/A',
      }
    }

    return {
      date: d.toLocaleDateString('en-GB'),
      time12: d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }),
      time24: d.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
    }
  }

  const fetchReport = async (overrides?: {
    start?: string
    end?: string
    user?: string
    qr?: string
    floor?: string
    status?: string
  }) => {
    setLoading(true)
    try {
      const sDate = overrides?.start !== undefined ? overrides.start : startDate
      const eDate = overrides?.end !== undefined ? overrides.end : endDate
      const uId = overrides?.user !== undefined ? overrides.user : selectedUser
      const qId = overrides?.qr !== undefined ? overrides.qr : selectedQR
      const fl = overrides?.floor !== undefined ? overrides.floor : selectedFloor
      const st = overrides?.status !== undefined ? overrides.status : selectedStatus

      const params = new URLSearchParams()
      if (sDate) params.append('startDate', sDate)
      if (eDate) params.append('endDate', eDate)
      if (uId) params.append('userId', uId)
      if (qId) params.append('qrId', qId)
      if (fl) params.append('floor', fl)
      if (st) params.append('status', st)

      try {
        const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone
        if (localTz) params.append('timezone', localTz)
      } catch {}

      const res = await fetch(`/api/reports?${params.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (json.success) {
        setReportData(json.report || [])
        setStaffSummary(json.staffSummary || [])
        setCheckpointSummary(json.checkpointSummary || [])
        setFloorSummary(json.floorSummary || [])
        setIncidentsSummary(json.incidentsSummary || [])
        setSummary(json.summary || null)
        if (Array.isArray(json.floors)) setFloors(json.floors)
      }
    } catch {
      toast.error('Failed to generate report')
    } finally {
      setLoading(false)
    }
  }

  const setPresetReport = (type: 'today' | 'yesterday' | 'week' | 'month' | 'all') => {
    if (type === 'all') {
      setStartDate('')
      setEndDate('')
      fetchReport({ start: '', end: '' })
      return
    }

    const now = new Date()
    let start = new Date()
    let end = new Date(now)

    if (type === 'today') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    } else if (type === 'yesterday') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    } else if (type === 'week') {
      start = new Date(now.getTime() - 7 * 86400000)
    } else if (type === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1)
    }

    const fmtLocal = (d: Date) => {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    }

    const sStr = fmtLocal(start)
    const eStr = fmtLocal(end)
    setStartDate(sStr)
    setEndDate(eStr)
    fetchReport({ start: sStr, end: eStr })
  }

  const handleClearFilters = () => {
    setStartDate('')
    setEndDate('')
    setSelectedUser('')
    setSelectedQR('')
    setSelectedFloor('')
    setSelectedStatus('')
    setOnlyUnvisited(false)
    fetchReport({ start: '', end: '', user: '', qr: '', floor: '', status: '' })
  }

  const displayedCheckpoints = onlyUnvisited
    ? checkpointSummary.filter((c) => c.visits === 0)
    : checkpointSummary

  // Unified export builder for the currently selected report tab
  const buildExportPayload = () => {
    if (activeTab === 'staff') {
      return {
        title: 'MUVE QR — Staff Performance Summary Report',
        sheet: 'Staff Summary',
        filePrefix: 'MUVE_QR_Staff_Summary',
        headers: ['Staff Name', 'Email', 'Total Scans', 'Verified', 'Rejected', 'Checkpoints Covered', 'Coverage %', 'Last Scan'],
        rows: staffSummary.map((s) => ({
          'Staff Name': s.full_name,
          Email: s.email || '-',
          'Total Scans': s.total_scans,
          Verified: s.success_scans,
          Rejected: s.rejected_scans,
          'Checkpoints Covered': s.distinct_checkpoints,
          'Coverage %': `${s.coverage_pct}%`,
          'Last Scan': s.last_scan_at ? new Date(s.last_scan_at).toLocaleString() : 'No scans',
        })),
      }
    }

    if (activeTab === 'checkpoints') {
      return {
        title: onlyUnvisited
          ? 'MUVE QR — Unvisited Checkpoints Report'
          : 'MUVE QR — Checkpoint Coverage Report',
        sheet: 'Checkpoint Coverage',
        filePrefix: onlyUnvisited ? 'MUVE_QR_Unvisited_Checkpoints' : 'MUVE_QR_Checkpoint_Coverage',
        headers: ['Checkpoint', 'Location', 'Floor / Zone', 'Total Visits', 'Status', 'Last Scanned'],
        rows: displayedCheckpoints.map((c) => ({
          Checkpoint: c.name,
          Location: c.location_name,
          'Floor / Zone': c.floor,
          'Total Visits': c.visits,
          Status: c.coverage_status,
          'Last Scanned': c.last_scanned_at ? new Date(c.last_scanned_at).toLocaleString() : 'Never',
        })),
      }
    }

    if (activeTab === 'floors') {
      return {
        title: 'MUVE QR — Floor & Zone Summary Report',
        sheet: 'Floor Summary',
        filePrefix: 'MUVE_QR_Floor_Summary',
        headers: ['Floor / Zone', 'Total Checkpoints', 'Inspected', 'Unvisited', 'Coverage %', 'Total Scans'],
        rows: floorSummary.map((f) => ({
          'Floor / Zone': f.floor,
          'Total Checkpoints': f.total_checkpoints,
          Inspected: f.inspected_checkpoints,
          Unvisited: f.unvisited_checkpoints,
          'Coverage %': `${f.coverage_pct}%`,
          'Total Scans': f.total_scans,
        })),
      }
    }

    if (activeTab === 'incidents') {
      return {
        title: 'MUVE QR — Incidents & Hazards Report',
        sheet: 'Incidents',
        filePrefix: 'MUVE_QR_Incidents_Report',
        headers: ['Date', 'Time', 'Title', 'Category', 'Severity', 'Location', 'Reported By', 'Status', 'Action Taken'],
        rows: incidentsSummary.map((i) => ({
          Date: i.date,
          Time: i.time,
          Title: i.title,
          Category: i.category,
          Severity: i.severity.toUpperCase(),
          Location: i.location_name,
          'Reported By': i.reported_by_name,
          Status: i.status.toUpperCase(),
          'Action Taken': i.action_taken || '-',
        })),
      }
    }

    return {
      title: 'MUVE QR — Detailed Scan Activity Report',
      sheet: 'Scan Report',
      filePrefix: 'MUVE_QR_Scan_Report',
      headers: ['Date', 'Exact Time (12h)', 'Time (24h)', 'User', 'QR Code', 'Location', 'Status'],
      rows: reportData.map((row) => {
        const dt = formatRowDateTime(row.scanned_at, row.date, row.time, row.time_24)
        return {
          Date: dt.date,
          'Exact Time (12h)': dt.time12,
          'Time (24h)': dt.time24,
          User: row.user,
          UserEmail: row.user_email,
          QRCode: row.qr,
          Location: row.location,
          Status: row.status,
          Device: row.device,
        }
      }),
    }
  }

  const exportCSV = () => {
    const payload = buildExportPayload()
    if (payload.rows.length === 0) {
      toast.error('No data available to export')
      return
    }
    const csv = Papa.unparse(payload.rows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${payload.filePrefix}_${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    toast.success('CSV Report exported successfully')
  }

  const exportExcel = () => {
    const payload = buildExportPayload()
    if (payload.rows.length === 0) {
      toast.error('No data available to export')
      return
    }
    const worksheet = XLSX.utils.json_to_sheet(payload.rows)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, payload.sheet)
    XLSX.writeFile(workbook, `${payload.filePrefix}_${new Date().toISOString().split('T')[0]}.xlsx`)
    toast.success('Excel Report exported successfully')
  }

  const exportPDF = async () => {
    const payload = buildExportPayload()
    if (payload.rows.length === 0) {
      toast.error('No data available to export')
      return
    }

    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default

      const doc = new jsPDF({ orientation: payload.headers.length > 6 ? 'landscape' : 'portrait' })
      doc.setFontSize(17)
      doc.setTextColor(7, 43, 59)
      doc.text(payload.title, 14, 18)

      doc.setFontSize(9.5)
      doc.setTextColor(100)
      doc.text(
        `Generated: ${new Date().toLocaleString()} | Records: ${payload.rows.length}${
          startDate || endDate ? ` | Range: ${startDate || '...'} to ${endDate || '...'}` : ''
        }`,
        14,
        26
      )

      const tableRows = payload.rows.map((r: Record<string, any>) =>
        payload.headers.map((h) => {
          if (activeTab === 'detailed') {
            if (h === 'User') return r.User
            if (h === 'QR Code') return r.QRCode
            if (h === 'Location') return r.Location
            if (h === 'Status') return String(r.Status || '').toUpperCase()
          }
          return String(r[h] ?? '-')
        })
      )

      autoTable(doc, {
        head: [payload.headers],
        body: tableRows,
        startY: 32,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [7, 43, 59] },
      })

      doc.save(`${payload.filePrefix}_${new Date().toISOString().split('T')[0]}.pdf`)
      toast.success('PDF Report exported successfully')
    } catch (e) {
      console.error(e)
      toast.error('PDF export failed')
    }
  }

  const reportTabs: Array<{
    id: ReportTab
    label: string
    count: number
    icon: React.ComponentType<any>
  }> = [
    { id: 'detailed', label: 'Detailed Scan Log', count: reportData.length, icon: FileBarChart2 },
    { id: 'staff', label: 'Staff Summary', count: staffSummary.length, icon: Users },
    { id: 'checkpoints', label: 'Checkpoint Coverage', count: displayedCheckpoints.length, icon: MapPin },
    { id: 'floors', label: 'Floor & Zone Summary', count: floorSummary.length, icon: Layers },
    { id: 'incidents', label: 'Incidents & Hazards', count: incidentsSummary.length, icon: AlertTriangle },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports & Export</h1>
          <p className="text-slate-500 text-sm">
            Generate attendance, staff summary, checkpoint coverage, floor health, and incident reports
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex items-center gap-2">
          <button onClick={exportCSV} className="btn btn-secondary btn-sm">
            <Download className="w-4 h-4 text-emerald-600" />
            CSV
          </button>
          <button onClick={exportExcel} className="btn btn-secondary btn-sm">
            <FileSpreadsheet className="w-4 h-4 text-green-600" />
            Excel
          </button>
          <button onClick={exportPDF} className="btn btn-primary btn-sm">
            <FileText className="w-4 h-4" />
            PDF
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="card p-3.5">
            <p className="text-[11px] font-bold uppercase text-slate-400">Total Scans</p>
            <p className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">{summary.totalScans}</p>
            <p className="text-[11px] text-emerald-600 font-semibold">{summary.successfulScans} verified</p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] font-bold uppercase text-slate-400">Checkpoint Coverage</p>
            <p className="text-2xl font-black text-blue-600 tabular-nums mt-0.5">
              {summary.overallCoveragePct}%
            </p>
            <p className="text-[11px] text-slate-500 font-medium">
              {summary.uniqueCheckpoints} / {summary.totalCheckpoints} points
            </p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] font-bold uppercase text-slate-400">Active Staff</p>
            <p className="text-2xl font-black text-slate-900 tabular-nums mt-0.5">{summary.uniqueStaff}</p>
            <p className="text-[11px] text-slate-500 font-medium">Officers with scans</p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] font-bold uppercase text-slate-400">Rejected Scans</p>
            <p className="text-2xl font-black text-amber-600 tabular-nums mt-0.5">{summary.rejectedScans}</p>
            <p className="text-[11px] text-slate-500 font-medium">Cooldown / invalid</p>
          </div>
          <div className="card p-3.5 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-bold uppercase text-slate-400">Incidents</p>
            <p className="text-2xl font-black text-rose-600 tabular-nums mt-0.5">{summary.totalIncidents}</p>
            <p className="text-[11px] text-rose-500 font-semibold">{summary.openIncidents} open</p>
          </div>
        </div>
      )}

      {/* Preset Quick Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider mr-1">
          Presets:
        </span>
        <button onClick={() => setPresetReport('today')} className="btn btn-secondary btn-sm text-xs">
          Daily (Today)
        </button>
        <button onClick={() => setPresetReport('yesterday')} className="btn btn-secondary btn-sm text-xs">
          Yesterday
        </button>
        <button onClick={() => setPresetReport('week')} className="btn btn-secondary btn-sm text-xs">
          Weekly (7d)
        </button>
        <button onClick={() => setPresetReport('month')} className="btn btn-secondary btn-sm text-xs">
          Monthly
        </button>
        <button onClick={() => setPresetReport('all')} className="btn btn-secondary btn-sm text-xs">
          All Time
        </button>
      </div>

      {/* Filter Controls Card */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        <div>
          <label className="form-label text-xs">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="form-input text-xs"
          />
        </div>

        <div>
          <label className="form-label text-xs">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="form-input text-xs"
          />
        </div>

        <div>
          <label className="form-label text-xs">User</label>
          <select
            value={selectedUser}
            onChange={(e) => setSelectedUser(e.target.value)}
            className="form-input form-select text-xs"
          >
            <option value="">All Users</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label text-xs">Floor / Zone</label>
          <select
            value={selectedFloor}
            onChange={(e) => setSelectedFloor(e.target.value)}
            className="form-input form-select text-xs"
          >
            <option value="">All Floors</option>
            {floors.map((fl) => (
              <option key={fl} value={fl}>
                {fl}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label text-xs">QR Code</label>
          <select
            value={selectedQR}
            onChange={(e) => setSelectedQR(e.target.value)}
            className="form-input form-select text-xs"
          >
            <option value="">All QR Locations</option>
            {qrCodes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name} ({q.location_name})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label text-xs">Scan Status</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="form-input form-select text-xs"
          >
            <option value="">All Statuses</option>
            <option value="success">Success Only</option>
            <option value="rejected">Rejected / Failed</option>
          </select>
        </div>

        <div className="flex items-end gap-1.5">
          <button onClick={() => fetchReport()} className="btn btn-primary btn-sm flex-1">
            <Filter className="w-3.5 h-3.5" />
            Apply
          </button>
          <button
            onClick={handleClearFilters}
            className="btn btn-secondary btn-sm px-2.5"
            title="Clear all filters"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Report Type Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
          {reportTabs.map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    active ? 'bg-blue-50 text-blue-700' : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        {activeTab === 'checkpoints' && (
          <button
            onClick={() => setOnlyUnvisited(!onlyUnvisited)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
              onlyUnvisited
                ? 'bg-rose-50 text-rose-700 border-rose-300'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>{onlyUnvisited ? 'Showing Unvisited Only' : 'Show Unvisited Only'}</span>
          </button>
        )}
      </div>

      {/* Report Content Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-10 skeleton rounded" />
            ))}
          </div>
        ) : activeTab === 'detailed' ? (
          reportData.length === 0 ? (
            <EmptyReportState />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>User</th>
                    <th>QR Code</th>
                    <th>Location</th>
                    <th>Exact Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportData.map((row) => {
                    const dt = formatRowDateTime(row.scanned_at, row.date, row.time, row.time_24)
                    return (
                      <tr key={row.id}>
                        <td className="font-medium text-slate-900">{dt.date}</td>
                        <td className="font-semibold text-slate-800">
                          {row.user}
                          {row.user_email && (
                            <span className="block text-[11px] font-normal text-slate-400">
                              {row.user_email}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-navy">{row.qr}</span>
                        </td>
                        <td className="text-slate-700">{row.location}</td>
                        <td className="font-mono text-xs font-semibold text-slate-900">
                          <div className="flex items-center gap-1.5 text-slate-950 font-bold">
                            <Clock className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                            <span>{dt.time12}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-normal pl-5 mt-0.5">
                            {dt.time24} (24h)
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              row.status === 'success' ? 'badge-success' : 'badge-danger'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'staff' ? (
          staffSummary.length === 0 ? (
            <EmptyReportState />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Total Scans</th>
                    <th>Verified</th>
                    <th>Rejected</th>
                    <th>Checkpoints</th>
                    <th>Coverage</th>
                    <th>Last Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffSummary.map((st) => (
                    <tr key={st.id}>
                      <td className="font-semibold text-slate-900">
                        {st.full_name}
                        {st.email && (
                          <span className="block text-[11px] font-normal text-slate-400">{st.email}</span>
                        )}
                      </td>
                      <td className="font-black text-slate-900 tabular-nums">{st.total_scans}</td>
                      <td className="font-bold text-emerald-600 tabular-nums">{st.success_scans}</td>
                      <td className="font-bold text-rose-600 tabular-nums">{st.rejected_scans}</td>
                      <td className="font-semibold text-slate-700 tabular-nums">{st.distinct_checkpoints}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="w-20 bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full"
                              style={{ width: `${st.coverage_pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-700 tabular-nums">
                            {st.coverage_pct}%
                          </span>
                        </div>
                      </td>
                      <td className="text-xs text-slate-500 font-mono">
                        {st.last_scan_at ? new Date(st.last_scan_at).toLocaleString() : 'No scans'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'checkpoints' ? (
          displayedCheckpoints.length === 0 ? (
            <EmptyReportState />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Checkpoint</th>
                    <th>Location</th>
                    <th>Floor / Zone</th>
                    <th>Visits</th>
                    <th>Coverage Status</th>
                    <th>Last Scanned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedCheckpoints.map((cp) => (
                    <tr key={cp.id}>
                      <td>
                        <span className="badge badge-navy">{cp.name}</span>
                      </td>
                      <td className="font-semibold text-slate-800">{cp.location_name}</td>
                      <td className="text-xs text-slate-600">{cp.floor}</td>
                      <td className="font-black text-slate-900 tabular-nums">{cp.visits}</td>
                      <td>
                        <span
                          className={`badge ${
                            cp.coverage_status === 'Optimal'
                              ? 'badge-success'
                              : cp.coverage_status === 'Moderate'
                              ? 'badge-warning'
                              : 'badge-danger'
                          }`}
                        >
                          {cp.coverage_status}
                        </span>
                      </td>
                      <td className="text-xs text-slate-500 font-mono">
                        {cp.last_scanned_at ? new Date(cp.last_scanned_at).toLocaleString() : 'Never'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'floors' ? (
          floorSummary.length === 0 ? (
            <EmptyReportState />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Floor / Zone</th>
                    <th>Total Checkpoints</th>
                    <th>Inspected</th>
                    <th>Unvisited</th>
                    <th>Coverage %</th>
                    <th>Total Scans</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {floorSummary.map((fl) => (
                    <tr key={fl.floor}>
                      <td className="font-bold text-slate-900">{fl.floor}</td>
                      <td className="tabular-nums text-slate-700">{fl.total_checkpoints}</td>
                      <td className="font-bold text-emerald-600 tabular-nums">{fl.inspected_checkpoints}</td>
                      <td className="font-bold text-rose-600 tabular-nums">{fl.unvisited_checkpoints}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${fl.coverage_pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-800 tabular-nums">
                            {fl.coverage_pct}%
                          </span>
                        </div>
                      </td>
                      <td className="font-black text-slate-900 tabular-nums">{fl.total_scans}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : incidentsSummary.length === 0 ? (
          <EmptyReportState />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date / Time</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Severity</th>
                  <th>Location</th>
                  <th>Reported By</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incidentsSummary.map((inc) => (
                  <tr key={inc.id}>
                    <td className="text-xs font-mono text-slate-600">
                      <span className="font-bold text-slate-900 block">{inc.date}</span>
                      <span>{inc.time}</span>
                    </td>
                    <td className="font-semibold text-slate-900">{inc.title}</td>
                    <td className="text-xs uppercase font-bold text-slate-600">{inc.category}</td>
                    <td>
                      <span
                        className={`badge ${
                          inc.severity === 'critical' || inc.severity === 'high'
                            ? 'badge-danger'
                            : 'badge-warning'
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </td>
                    <td className="text-slate-700">{inc.location_name}</td>
                    <td className="text-slate-700">{inc.reported_by_name}</td>
                    <td>
                      <span
                        className={`badge ${
                          inc.status === 'resolved' ? 'badge-success' : 'badge-warning'
                        }`}
                      >
                        {inc.status === 'resolved' && <CheckCircle2 className="w-3 h-3 mr-1 inline" />}
                        {inc.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function EmptyReportState() {
  return (
    <div className="p-12 text-center text-slate-500">
      <FileBarChart2 className="w-12 h-12 text-slate-300 mx-auto mb-2" />
      <p className="font-semibold text-slate-700">No report records found</p>
      <p className="text-xs text-slate-400 mt-1">Adjust filters and click Apply.</p>
    </div>
  )
}
