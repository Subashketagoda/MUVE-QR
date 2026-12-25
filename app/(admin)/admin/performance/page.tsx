'use client'

import React, { useEffect, useState, useMemo, useRef } from 'react'
import {
  Trophy,
  Crown,
  Medal,
  Radio,
  Clock,
  TrendingUp,
  MapPin,
  ShieldCheck,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  RefreshCw,
  Download,
  Users,
  Search,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Layers,
  Activity,
  Zap,
  Tv,
  SlidersHorizontal,
  Play,
  Pause,
  Eye,
  EyeOff,
  LayoutGrid,
  BarChart3,
  X,
  Sparkles,
  RotateCcw,
  Target,
  Lock,
  Sun,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase/client'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

type TvSlideId = 'leaderboard' | 'analytics' | 'heatmap' | 'staff' | 'feed'

const TV_SLIDE_META: Array<{ id: TvSlideId; label: string; title: string }> = [
  { id: 'leaderboard', label: 'Leaderboard', title: 'Top 8 & Staff Standings' },
  { id: 'analytics', label: 'Charts', title: 'Activity Rhythm & Zone Health' },
  { id: 'heatmap', label: 'Heatmap', title: 'Live Checkpoint Coverage Matrix' },
  { id: 'staff', label: 'Staff Report', title: 'Staff Comparison & Awards' },
  { id: 'feed', label: 'Timeline', title: 'Live Patrol Activity Timeline' },
]

export default function AdminPerformancePage() {
  const [loading, setLoading] = useState(true)
  const [timeframe, setTimeframe] = useState<'today' | '7d' | '30d' | 'all'>('today')
  const [isTvMode, setIsTvMode] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [currentTime, setCurrentTime] = useState<string>('')
  const [perfData, setPerfData] = useState<any>(null)
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())
  const [newScanFlash, setNewScanFlash] = useState(false)

  // Secondary tab & filters for the lower section
  const [subTab, setSubTab] = useState<'checkpoints' | 'analytics'>('checkpoints')
  const [checkpointSearch, setCheckpointSearch] = useState('')
  const [checkpointFilter, setCheckpointFilter] = useState<'all' | 'visited' | 'unvisited'>('all')

  // TV Mode customizable wallboard options
  const [showTvOptions, setShowTvOptions] = useState(true)
  const [tvRowLimit, setTvRowLimit] = useState<5 | 8 | 10 | 'all'>(8)
  const [tvViewSection, setTvViewSection] = useState<'all' | TvSlideId>('all')
  const [tvAutoRotate, setTvAutoRotate] = useState(false)
  const [tvAutoRotateMs, setTvAutoRotateMs] = useState<10000 | 15000 | 30000>(15000)
  const [tvCycleSlides, setTvCycleSlides] = useState<TvSlideId[]>([
    'leaderboard',
    'analytics',
    'heatmap',
    'staff',
    'feed',
  ])
  const [tvSortBy, setTvSortBy] = useState<'scans' | 'coverage' | 'score'>('scans')
  const [tvShowPodium, setTvShowPodium] = useState(true)
  const [tvShowTelemetry, setTvShowTelemetry] = useState(true)
  const [tvShowScanBanner, setTvShowScanBanner] = useState(true)
  const [tvShowTicker, setTvShowTicker] = useState(true)
  const [tvShowMissedAlerts, setTvShowMissedAlerts] = useState(false)
  const [tvPrivacyMode, setTvPrivacyMode] = useState(false)
  const [tvDailyTarget, setTvDailyTarget] = useState<0 | 50 | 100 | 200 | 500>(0)
  const [tvKeepAwake, setTvKeepAwake] = useState(true)
  const [tvKioskHideBar, setTvKioskHideBar] = useState(false)
  const [tvDensity, setTvDensity] = useState<'compact' | 'standard' | 'large'>('standard')
  const [tvRefreshMs, setTvRefreshMs] = useState<15000 | 30000 | 60000 | 0>(30000)
  const [tvHideInactive, setTvHideInactive] = useState(false)

  const [scanBanner, setScanBanner] = useState<{
    officerName: string
    location: string
    totalScans: number
    coveragePct: number
    rank: number
    extraCount: number
    timestamp: string
  } | null>(null)

  const prevOfficerScansRef = useRef<Record<string, { scans: number; lastAt: string | null }>>({})
  const hasInitializedRef = useRef<boolean>(false)
  const tvPrefsLoadedRef = useRef<boolean>(false)
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tvContainerRef = useRef<HTMLDivElement>(null)

  // 1. Live Digital Clock (Updates every second for TV wall display)
  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      setCurrentTime(
        now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      )
    }
    updateClock()
    const timer = setInterval(updateClock, 1000)
    return () => clearInterval(timer)
  }, [])

  // Cleanup banner/flash timers on unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current)
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    }
  }, [])

  // 2. Play gentle celebration chime when leaderboard changes (only if explicitly unmuted)
  const playLiveChime = () => {
    if (!soundEnabled) return
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(880, now) // A5
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.2) // D6
      gain.gain.setValueAtTime(0.12, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.4)
    } catch (e) { }
  }

  // 3. Fetch Performance Analytics from API
  const fetchPerformance = async (isInitial = false) => {
    if (isInitial) setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('timeframe', timeframe)

      try {
        const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone
        if (localTz) params.set('timezone', localTz)
      } catch {}

      const res = await fetch(`/api/performance?${params.toString()}&t=${Date.now()}`, {
        cache: 'no-store',
      })
      const data = await res.json()
      if (data.success) {
        const leaderboard: any[] = data.officerLeaderboard || []
        const nextMap: Record<string, { scans: number; lastAt: string | null }> = {}
        const changedOfficers: Array<{ officer: any; rank: number }> = []

        leaderboard.forEach((officer, idx) => {
          nextMap[officer.id] = {
            scans: officer.total_scans || 0,
            lastAt: officer.last_scanned_at || null,
          }

          if (!isInitial && hasInitializedRef.current) {
            const prev = prevOfficerScansRef.current[officer.id]
            const increased = prev
              ? (officer.total_scans || 0) > prev.scans
              : (officer.total_scans || 0) > 0
            if (increased) {
              changedOfficers.push({ officer, rank: idx + 1 })
            }
          }
        })

        if (changedOfficers.length > 0) {
          changedOfficers.sort((a, b) => {
            const tA = a.officer.last_scanned_at ? new Date(a.officer.last_scanned_at).getTime() : 0
            const tB = b.officer.last_scanned_at ? new Date(b.officer.last_scanned_at).getTime() : 0
            return tB - tA
          })

          const featured = changedOfficers[0]
          setScanBanner({
            officerName: featured.officer.full_name || 'Officer',
            location: featured.officer.last_scanned_location || 'Checkpoint Verified',
            totalScans: featured.officer.total_scans || 0,
            coveragePct: featured.officer.coverage_pct || 0,
            rank: featured.rank,
            extraCount: changedOfficers.length - 1,
            timestamp: new Date().toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: true,
            }),
          })

          if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current)
          bannerTimerRef.current = setTimeout(() => setScanBanner(null), 4500)

          if (soundEnabled) playLiveChime()

          setNewScanFlash(true)
          if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
          flashTimerRef.current = setTimeout(() => setNewScanFlash(false), 2500)
        }

        prevOfficerScansRef.current = nextMap
        hasInitializedRef.current = true

        setPerfData(data)
        setLastUpdated(new Date())
      }
    } catch (err) {
      console.error('Performance fetch error:', err)
    } finally {
      if (isInitial) setLoading(false)
    }
  }

  // Initial load when timeframe changes
  useEffect(() => {
    hasInitializedRef.current = false
    setScanBanner(null)
    fetchPerformance(true)
  }, [timeframe])

  // 4. Multi-Strategy Real-time Live Engine (Supabase Realtime + BroadcastChannel + 3s Poller)
  useEffect(() => {
    // A. Cross-tab instant message bus
    let bc: BroadcastChannel | null = null
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        bc = new BroadcastChannel('muve_scans_bus')
        bc.onmessage = () => {
          fetchPerformance(false)
        }
      }
    } catch (e) { }

    // B. Supabase Realtime channel on scan_logs table
    let channel: any = null
    try {
      channel = supabase
        .channel('performance-live-tv')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'scan_logs' },
          () => {
            fetchPerformance(false)
          }
        )
        .subscribe()
    } catch (e) { }

    // C. Continuous live background polling fallback (paused when tab is hidden; Realtime handles instant updates)
    const activePollMs = isTvMode ? tvRefreshMs : 30000
    const interval =
      activePollMs > 0
        ? setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return
            fetchPerformance(false)
          }, activePollMs)
        : null

    const onVisibility = () => {
      if (!document.hidden) fetchPerformance(false)
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility)
    }

    return () => {
      if (bc) bc.close()
      if (channel) supabase.removeChannel(channel)
      if (interval) clearInterval(interval)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility)
      }
    }
  }, [timeframe, soundEnabled, isTvMode, tvRefreshMs])

  // 5. TV Mode Auto-Cycle across selected report slides
  useEffect(() => {
    if (!isTvMode || !tvAutoRotate) return
    const slides: TvSlideId[] =
      tvCycleSlides.length > 0
        ? tvCycleSlides
        : ['leaderboard', 'analytics', 'heatmap', 'staff', 'feed']
    if (tvViewSection === 'all' || !slides.includes(tvViewSection)) {
      setTvViewSection(slides[0])
    }
    const rotateTimer = setInterval(() => {
      setTvViewSection((prev) => {
        const idx = slides.indexOf(prev as TvSlideId)
        if (idx === -1) return slides[0]
        return slides[(idx + 1) % slides.length]
      })
    }, tvAutoRotateMs)
    return () => clearInterval(rotateTimer)
  }, [isTvMode, tvAutoRotate, tvAutoRotateMs, tvCycleSlides, tvViewSection])

  // 6. Load persisted TV preferences + support ?tv=1 auto-launch
  useEffect(() => {
    try {
      const raw = localStorage.getItem('muve_tv_options_v1')
      if (raw) {
        const saved = JSON.parse(raw)
        if (saved.timeframe) setTimeframe(saved.timeframe)
        if (saved.tvRowLimit !== undefined) setTvRowLimit(saved.tvRowLimit)
        if (saved.tvViewSection) setTvViewSection(saved.tvViewSection)
        if (typeof saved.tvAutoRotate === 'boolean') setTvAutoRotate(saved.tvAutoRotate)
        if (saved.tvAutoRotateMs) setTvAutoRotateMs(saved.tvAutoRotateMs)
        if (Array.isArray(saved.tvCycleSlides) && saved.tvCycleSlides.length > 0) {
          setTvCycleSlides(saved.tvCycleSlides)
        }
        if (saved.tvSortBy) setTvSortBy(saved.tvSortBy)
        if (typeof saved.tvShowPodium === 'boolean') setTvShowPodium(saved.tvShowPodium)
        if (typeof saved.tvShowTelemetry === 'boolean') setTvShowTelemetry(saved.tvShowTelemetry)
        if (typeof saved.tvShowScanBanner === 'boolean') setTvShowScanBanner(saved.tvShowScanBanner)
        if (typeof saved.tvShowTicker === 'boolean') setTvShowTicker(saved.tvShowTicker)
        if (typeof saved.tvShowMissedAlerts === 'boolean') setTvShowMissedAlerts(saved.tvShowMissedAlerts)
        if (typeof saved.tvPrivacyMode === 'boolean') setTvPrivacyMode(saved.tvPrivacyMode)
        if (saved.tvDailyTarget !== undefined) setTvDailyTarget(saved.tvDailyTarget)
        if (typeof saved.tvKeepAwake === 'boolean') setTvKeepAwake(saved.tvKeepAwake)
        if (saved.tvDensity) setTvDensity(saved.tvDensity)
        if (saved.tvRefreshMs !== undefined) {
          setTvRefreshMs(
            [15000, 30000, 60000, 0].includes(saved.tvRefreshMs) ? saved.tvRefreshMs : 30000
          )
        }
        if (typeof saved.tvHideInactive === 'boolean') setTvHideInactive(saved.tvHideInactive)
      }
      const params = new URLSearchParams(window.location.search)
      if (params.get('tv') === '1') {
        setIsTvMode(true)
      }
    } catch (e) { }
    tvPrefsLoadedRef.current = true
  }, [])

  // 7. Save TV preferences to localStorage
  useEffect(() => {
    if (!tvPrefsLoadedRef.current) return
    try {
      localStorage.setItem(
        'muve_tv_options_v1',
        JSON.stringify({
          timeframe,
          tvRowLimit,
          tvViewSection,
          tvAutoRotate,
          tvAutoRotateMs,
          tvCycleSlides,
          tvSortBy,
          tvShowPodium,
          tvShowTelemetry,
          tvShowScanBanner,
          tvShowTicker,
          tvShowMissedAlerts,
          tvPrivacyMode,
          tvDailyTarget,
          tvKeepAwake,
          tvDensity,
          tvRefreshMs,
          tvHideInactive,
        })
      )
    } catch (e) { }
  }, [
    timeframe,
    tvRowLimit,
    tvViewSection,
    tvAutoRotate,
    tvAutoRotateMs,
    tvCycleSlides,
    tvSortBy,
    tvShowPodium,
    tvShowTelemetry,
    tvShowScanBanner,
    tvShowTicker,
    tvShowMissedAlerts,
    tvPrivacyMode,
    tvDailyTarget,
    tvKeepAwake,
    tvDensity,
    tvRefreshMs,
    tvHideInactive,
  ])

  // 8. Screen Wake Lock API (keeps TV display awake)
  useEffect(() => {
    if (!isTvMode || !tvKeepAwake) return
    let sentinel: any = null
    let cancelled = false

    const acquireWakeLock = async () => {
      try {
        const wl = (navigator as any)?.wakeLock
        if (wl && !cancelled && document.visibilityState === 'visible') {
          sentinel = await wl.request('screen')
        }
      } catch (e) { }
    }

    acquireWakeLock()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquireWakeLock()
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      try {
        sentinel?.release?.()
      } catch (e) { }
    }
  }, [isTvMode, tvKeepAwake])

  const toggleCycleSlide = (slideId: TvSlideId) => {
    setTvCycleSlides((prev) => {
      if (prev.includes(slideId)) {
        if (prev.length <= 1) return prev
        return prev.filter((id) => id !== slideId)
      }
      const order: TvSlideId[] = ['leaderboard', 'analytics', 'heatmap', 'staff', 'feed']
      return order.filter((id) => prev.includes(id) || id === slideId)
    })
  }

  const resetTvOptions = () => {
    setTvRowLimit(8)
    setTvViewSection('all')
    setTvAutoRotate(false)
    setTvAutoRotateMs(15000)
    setTvCycleSlides(['leaderboard', 'analytics', 'heatmap', 'staff', 'feed'])
    setTvSortBy('scans')
    setTvShowPodium(true)
    setTvShowTelemetry(true)
    setTvShowScanBanner(true)
    setTvShowTicker(true)
    setTvShowMissedAlerts(false)
    setTvPrivacyMode(false)
    setTvDailyTarget(0)
    setTvKeepAwake(true)
    setTvKioskHideBar(false)
    setTvDensity('standard')
    setTvRefreshMs(30000)
    setTvHideInactive(false)
    toast.success('TV display options reset to defaults')
  }

  // Fullscreen TV Mode Toggle
  const toggleFullscreen = () => {
    if (!isTvMode) {
      setIsTvMode(true)
      try {
        if (tvContainerRef.current && document.fullscreenEnabled) {
          tvContainerRef.current.requestFullscreen?.()
        }
      } catch (e) { }
    } else {
      setIsTvMode(false)
      setTvKioskHideBar(false)
      try {
        if (document.fullscreenElement) {
          document.exitFullscreen?.()
        }
      } catch (e) { }
    }
  }

  // Listen to browser Escape exit from fullscreen
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setIsTvMode(false)
        setTvKioskHideBar(false)
      }
    }
    document.addEventListener('fullscreenchange', handleFsChange)
    return () => document.removeEventListener('fullscreenchange', handleFsChange)
  }, [])

  // Filtered checkpoints for lower heatmap section
  const filteredCheckpoints = useMemo(() => {
    if (!perfData?.checkpointStats) return []
    return perfData.checkpointStats.filter((c: any) => {
      const matchesSearch =
        c.location_name.toLowerCase().includes(checkpointSearch.toLowerCase()) ||
        c.token.toLowerCase().includes(checkpointSearch.toLowerCase())

      if (!matchesSearch) return false
      if (checkpointFilter === 'visited') return c.visits > 0
      if (checkpointFilter === 'unvisited') return c.visits === 0
      return true
    })
  }, [perfData, checkpointSearch, checkpointFilter])

  // Export CSV
  const exportPerformanceCSV = () => {
    if (!perfData) return
    const rows = [
      ['MUVE QR Live Staff Patrol TV Leaderboard', `Timeframe: ${timeframe}`, `Generated: ${new Date().toLocaleString()}`],
      [],
      ['Staff Patrol Leaderboard'],
      ['Rank', 'Staff Member', 'Contact', 'Total Scans', 'Distinct Checkpoints', 'Coverage %', 'Pace (mins)', 'Status', 'Last Location', 'Last Scan Time'],
      ...perfData.officerLeaderboard.map((o: any, idx: number) => [
        `#${idx + 1}`,
        o.full_name,
        o.phone || o.email,
        o.total_scans,
        o.distinct_checkpoints,
        `${o.coverage_pct}%`,
        o.avg_pace_minutes || 'N/A',
        o.total_scans > 0 ? 'Active' : 'Standby',
        o.last_scanned_location || 'N/A',
        o.last_scanned_at ? new Date(o.last_scanned_at).toLocaleString() : 'N/A',
      ]),
    ]

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `muve_tv_leaderboard_${timeframe}_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast.success('Live Leaderboard exported as CSV!')
  }

  const kpis = perfData?.kpis || {
    complianceScore: 0,
    checkpointsCoveredCount: 0,
    totalCheckpoints: 53,
    coverageRate: 0,
    totalScans: 0,
    successRate: 100,
    avgPaceMinutes: 0,
  }

  const officers = perfData?.officerLeaderboard || []
  const sortedOfficers = useMemo(() => {
    const list = [...officers]
    if (!isTvMode || tvSortBy === 'scans') return list
    if (tvSortBy === 'coverage') {
      return list.sort((a: any, b: any) => b.coverage_pct - a.coverage_pct || b.total_scans - a.total_scans)
    }
    return list.sort((a: any, b: any) => b.score - a.score || b.total_scans - a.total_scans)
  }, [officers, isTvMode, tvSortBy])

  const tvFilteredOfficers =
    isTvMode && tvHideInactive ? sortedOfficers.filter((o: any) => o.total_scans > 0) : sortedOfficers
  const displayedOfficers = isTvMode
    ? tvRowLimit === 'all'
      ? tvFilteredOfficers
      : tvFilteredOfficers.slice(0, tvRowLimit)
    : sortedOfficers
  const showLeaderboardSection = !isTvMode || tvViewSection === 'all' || tvViewSection === 'leaderboard'
  const showAnalyticsSection = !isTvMode || tvViewSection === 'all' || tvViewSection === 'analytics'
  const showHeatmapSection = isTvMode && tvViewSection === 'heatmap'
  const showStaffReportSection = isTvMode && tvViewSection === 'staff'
  const showTimelineSection = isTvMode && tvViewSection === 'feed'
  const top8Source = isTvMode && tvHideInactive ? tvFilteredOfficers : sortedOfficers
  const top8Slots = Array.from(
    { length: isTvMode && tvHideInactive ? Math.min(8, top8Source.length) : 8 },
    (_, idx) => top8Source[idx] || null
  )
  const recentScanners = useMemo(() => {
    return officers
      .filter((o: any) => o.total_scans > 0 && o.last_scanned_at)
      .sort(
        (a: any, b: any) =>
          new Date(b.last_scanned_at).getTime() - new Date(a.last_scanned_at).getTime()
      )
      .slice(0, 8)
  }, [officers])
  const neglectedCheckpoints = perfData?.neglectedCheckpoints || []
  const checkpointStats = perfData?.checkpointStats || []
  const checkpointCounts = useMemo(() => {
    let optimal = 0
    let moderate = 0
    let unvisited = 0
    checkpointStats.forEach((c: any) => {
      if (c.visits >= 3) optimal++
      else if (c.visits > 0) moderate++
      else unvisited++
    })
    return { optimal, moderate, unvisited }
  }, [checkpointStats])

  const staffAwards = useMemo(() => {
    const active = officers.filter((o: any) => o.total_scans > 0)
    const mostScans = active.length > 0 ? active[0] : null
    const bestCoverage =
      active.length > 0
        ? [...active].sort(
            (a: any, b: any) =>
              b.distinct_checkpoints - a.distinct_checkpoints || b.total_scans - a.total_scans
          )[0]
        : null
    const withPace = active.filter((o: any) => o.avg_pace_minutes && o.avg_pace_minutes > 0)
    const fastestPace =
      withPace.length > 0
        ? [...withPace].sort((a: any, b: any) => a.avg_pace_minutes - b.avg_pace_minutes)[0]
        : null
    return { mostScans, bestCoverage, fastestPace }
  }, [officers])

  const top8ChartData = useMemo(() => {
    return sortedOfficers.slice(0, 8).map((o: any) => ({
      name: (o.full_name || 'Officer').split(' ')[0],
      fullName: o.full_name || 'Officer',
      scans: o.total_scans || 0,
      checkpoints: o.distinct_checkpoints || 0,
      coverage: o.coverage_pct || 0,
    }))
  }, [sortedOfficers])

  const timelineScans = perfData?.recentScans || []
  const dailyTargetPct =
    tvDailyTarget > 0 ? Math.min(100, Math.round((kpis.totalScans / tvDailyTarget) * 100)) : 0

  return (
    <div
      ref={tvContainerRef}
      className={`space-y-6 transition-all duration-300 ${isTvMode
          ? 'fixed inset-0 z-50 bg-[#050D1A] overflow-y-auto p-4 sm:p-8 text-white'
          : 'pb-16 text-slate-900'
        }`}
    >
      {/* ============================================================
          NEW SCAN TOAST / CELEBRATION BANNER (Silent / No Sound)
          ============================================================ */}
      {scanBanner && (!isTvMode || tvShowScanBanner) && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[60] w-[92%] max-w-2xl pointer-events-auto animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-gradient-to-r from-[#0F2040] via-[#0A1628] to-[#0F2040] text-white border-2 border-[#D4FC04] rounded-2xl px-5 py-3.5 shadow-2xl shadow-[#D4FC04]/25 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#D4FC04] text-slate-950 flex items-center justify-center flex-shrink-0 shadow-lg shadow-[#D4FC04]/30 animate-pulse">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-[#D4FC04]/20 border border-[#D4FC04]/50 text-[#D4FC04] text-[10px] font-black uppercase tracking-wider">
                    NEW SCAN VERIFIED
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 text-[10px] font-black">
                    RANK #{scanBanner.rank}
                  </span>
                  {scanBanner.extraCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                      +{scanBanner.extraCount} more
                    </span>
                  )}
                  <span className="text-[11px] font-mono text-slate-400">{scanBanner.timestamp}</span>
                </div>
                <p className="text-base sm:text-lg font-black text-white truncate mt-0.5">
                  {scanBanner.officerName}
                  <span className="text-slate-400 font-semibold text-sm"> · {scanBanner.totalScans} scans ({scanBanner.coveragePct}%)</span>
                </p>
                <p className="text-xs text-slate-300 flex items-center gap-1.5 truncate">
                  <MapPin className="w-3.5 h-3.5 text-[#D4FC04] flex-shrink-0" />
                  <span className="truncate">{scanBanner.location}</span>
                </p>
              </div>
            </div>

            <button
              onClick={() => setScanBanner(null)}
              className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors flex-shrink-0 cursor-pointer"
              title="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          TOP TV LEADERBOARD COMMAND BAR (Hidden in Kiosk Mode)
          ============================================================ */}
      {isTvMode && tvKioskHideBar ? (
        <div className="fixed top-3 right-4 z-50 flex items-center gap-2 opacity-35 hover:opacity-100 transition-opacity">
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700 text-[#D4FC04] font-mono text-xs font-black flex items-center gap-1.5 shadow-lg">
            <Clock className="w-3.5 h-3.5" />
            <span>{currentTime}</span>
          </div>
          <button
            onClick={() => setTvKioskHideBar(false)}
            className="px-3 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4FC04]" />
            <span>Controls</span>
          </button>
          <button
            onClick={toggleFullscreen}
            className="px-3 py-1.5 rounded-xl bg-blue-600/90 hover:bg-blue-500 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Exit TV</span>
          </button>
        </div>
      ) : (
      <div
        className={`relative overflow-hidden p-5 lg:p-7 rounded-3xl border transition-all ${newScanFlash
            ? 'bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 border-[#D4FC04] shadow-2xl shadow-[#D4FC04]/20'
            : 'bg-gradient-to-r from-[#050D1A] via-[#0A1628] to-[#0F2040] border-slate-800/90 shadow-2xl'
          } text-white flex flex-col xl:flex-row xl:items-center justify-between gap-5`}
      >
        <div
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.8) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        {/* Left Title & Live Pulse */}
        <div className="relative z-10 flex items-start sm:items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#D4FC04] text-slate-950 flex items-center justify-center font-black shadow-lg shadow-[#D4FC04]/25 flex-shrink-0">
            <Trophy className="w-7 h-7" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
              <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                LIVE REAL-TIME FEED
              </span>

              {/* Live Digital Clock */}
              <div
                className={`px-3.5 py-1 rounded-full font-mono font-extrabold bg-slate-900/90 text-[#D4FC04] border border-slate-700/80 flex items-center gap-2 shadow-inner tabular-nums ${isTvMode ? 'text-sm sm:text-base' : 'text-xs'
                  }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#D4FC04]" />
                <span>{currentTime || '10:00:00 PM'}</span>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
              STAFF PATROL LEADERBOARD
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm mt-0.5 font-medium">
              Real-time patrol rankings, inspection velocity &amp; perimeter checkpoint coverage
            </p>
          </div>
        </div>

        {/* Right Controls: Timeframe Pills & TV Screen Controls */}
        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          {/* Timeframe Selector Pills */}
          <div className="bg-slate-900/90 p-1 rounded-2xl border border-slate-700/80 flex items-center gap-1 shadow-inner">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: 'all', label: 'All' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTimeframe(t.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer ${timeframe === t.id
                    ? 'bg-[#D4FC04] text-slate-950 shadow-md font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Sound Toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2.5 rounded-xl border transition-all text-xs font-bold flex items-center gap-1.5 cursor-pointer ${soundEnabled
                ? 'bg-slate-800/90 border-slate-700 text-emerald-400 hover:bg-slate-700'
                : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-400'
              }`}
            title={soundEnabled ? 'Chime sound enabled' : 'Sound muted'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Refresh Action */}
          <button
            onClick={() => fetchPerformance(false)}
            disabled={loading}
            className="p-2.5 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-xl transition-all cursor-pointer"
            title="Refresh now"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-400' : ''}`} />
          </button>

          {/* TV Options Drawer Toggle */}
          {isTvMode && (
            <button
              onClick={() => setShowTvOptions((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${showTvOptions
                  ? 'bg-[#D4FC04] text-slate-950 border-[#D4FC04] font-black'
                  : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200'
                }`}
              title="Toggle TV display options"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Options</span>
            </button>
          )}

          {/* Fullscreen TV Mode Toggle */}
          <button
            onClick={toggleFullscreen}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs sm:text-sm font-black shadow-lg shadow-blue-600/30 transition-all cursor-pointer active:scale-95"
          >
            {isTvMode ? <Minimize2 className="w-4 h-4" /> : <Tv className="w-4 h-4" />}
            <span>{isTvMode ? 'Exit TV Mode' : 'TV Mode'}</span>
          </button>

          {/* CSV Export */}
          {!isTvMode && (
            <button
              onClick={exportPerformanceCSV}
              className="p-2.5 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-xl transition-all cursor-pointer"
              title="Export CSV"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      )}

      {/* ============================================================
          TV MODE CUSTOMIZATION OPTIONS BAR
          ============================================================ */}
      {isTvMode && showTvOptions && !tvKioskHideBar && (
        <div className="bg-[#0A1628]/95 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            {/* Top N Rows */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Show</span>
              <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
                {([5, 8, 10, 'all'] as const).map((limit) => (
                  <button
                    key={String(limit)}
                    onClick={() => setTvRowLimit(limit)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${tvRowLimit === limit
                        ? 'bg-[#D4FC04] text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                  >
                    {limit === 'all' ? 'All' : `Top ${limit}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Sort By */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Sort</span>
              <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
                {(
                  [
                    { id: 'scans', label: 'Scans' },
                    { id: 'coverage', label: 'Coverage' },
                    { id: 'score', label: 'Score' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setTvSortBy(s.id)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${tvSortBy === s.id
                        ? 'bg-indigo-600 text-white font-black'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Layout View */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Screen</span>
              <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'All', icon: LayoutGrid },
                    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
                    { id: 'analytics', label: 'Charts', icon: BarChart3 },
                    { id: 'heatmap', label: 'Heatmap', icon: Layers },
                    { id: 'staff', label: 'Staff', icon: Users },
                    { id: 'feed', label: 'Timeline', icon: Radio },
                  ] as const
                ).map((view) => {
                  const Icon = view.icon
                  return (
                    <button
                      key={view.id}
                      onClick={() => {
                        setTvAutoRotate(false)
                        setTvViewSection(view.id)
                      }}
                      className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${tvViewSection === view.id && !tvAutoRotate
                          ? 'bg-blue-600 text-white font-black'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{view.label}</span>
                    </button>
                  )
                })}
                <button
                  onClick={() => setTvAutoRotate((r) => !r)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${tvAutoRotate
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-black'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  title="Auto-rotate selected report slides"
                >
                  {tvAutoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>Auto-Cycle</span>
                </button>
                {tvAutoRotate && (
                  <div className="flex items-center gap-0.5 pl-1 border-l border-slate-800">
                    {([10000, 15000, 30000] as const).map((ms) => (
                      <button
                        key={ms}
                        onClick={() => setTvAutoRotateMs(ms)}
                        className={`px-2 py-1 text-[11px] font-bold rounded-md cursor-pointer ${tvAutoRotateMs === ms
                            ? 'bg-emerald-500 text-slate-950 font-black'
                            : 'text-slate-400 hover:text-white'
                          }`}
                      >
                        {ms / 1000}s
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {tvAutoRotate && (
                <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-1.5">
                    Slides:
                  </span>
                  {TV_SLIDE_META.map((slide) => {
                    const included = tvCycleSlides.includes(slide.id)
                    return (
                      <button
                        key={`cycle-${slide.id}`}
                        onClick={() => toggleCycleSlide(slide.id)}
                        className={`px-2 py-0.5 text-[11px] font-bold rounded-md transition-all cursor-pointer ${included
                            ? 'bg-[#D4FC04]/20 text-[#D4FC04] border border-[#D4FC04]/40'
                            : 'text-slate-500 hover:text-slate-300'
                          }`}
                        title={`Include ${slide.label} in Auto-Cycle`}
                      >
                        {slide.label}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Density / Text Scale */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Size</span>
              <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
                {(
                  [
                    { id: 'compact', label: 'Compact' },
                    { id: 'standard', label: 'Normal' },
                    { id: 'large', label: 'Large TV' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setTvDensity(d.id)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${tvDensity === d.id
                        ? 'bg-slate-700 text-white font-black'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Refresh Speed */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Sync</span>
              <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
                {(
                  [
                    { ms: 15000, label: '15s' },
                    { ms: 30000, label: '30s' },
                    { ms: 60000, label: '60s' },
                    { ms: 0, label: 'Pause' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.ms}
                    onClick={() => setTvRefreshMs(opt.ms)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${tvRefreshMs === opt.ms
                        ? opt.ms === 0
                          ? 'bg-amber-500/20 text-amber-300 font-black'
                          : 'bg-emerald-500/20 text-emerald-300 font-black'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Daily Scan Target */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Target className="w-3 h-3 text-[#D4FC04]" />
                Goal
              </span>
              <div className="bg-slate-900 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
                {([0, 50, 100, 200, 500] as const).map((goal) => (
                  <button
                    key={goal}
                    onClick={() => setTvDailyTarget(goal)}
                    className={`px-2 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${tvDailyTarget === goal
                        ? 'bg-[#D4FC04] text-slate-950 font-black'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                  >
                    {goal === 0 ? 'Off' : goal}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: Quick Toggles & Wallboard Utilities */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setTvShowTelemetry((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvShowTelemetry
                    ? 'bg-slate-800 border-slate-700 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-500'
                  }`}
              >
                {tvShowTelemetry ? <Eye className="w-3.5 h-3.5 text-[#D4FC04]" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>KPI Strip</span>
              </button>

              <button
                onClick={() => setTvShowPodium((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvShowPodium
                    ? 'bg-slate-800 border-slate-700 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-500'
                  }`}
              >
                {tvShowPodium ? <Eye className="w-3.5 h-3.5 text-[#D4FC04]" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>Top 8 Podium</span>
              </button>

              <button
                onClick={() => setTvShowScanBanner((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvShowScanBanner
                    ? 'bg-slate-800 border-slate-700 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-500'
                  }`}
                title="Show silent live celebration banner when a new scan arrives"
              >
                <Sparkles className={`w-3.5 h-3.5 ${tvShowScanBanner ? 'text-[#D4FC04]' : 'text-slate-500'}`} />
                <span>Scan Banner</span>
              </button>

              <button
                onClick={() => setTvShowTicker((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvShowTicker
                    ? 'bg-slate-800 border-slate-700 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-500'
                  }`}
                title="Show live recent scan ticker strip"
              >
                <Radio className={`w-3.5 h-3.5 ${tvShowTicker ? 'text-emerald-400' : 'text-slate-500'}`} />
                <span>Live Ticker</span>
              </button>

              <button
                onClick={() => setTvShowMissedAlerts((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvShowMissedAlerts
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                title="Show unvisited checkpoints warning strip"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Missed Alerts</span>
              </button>

              <button
                onClick={() => setTvHideInactive((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvHideInactive
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                title="Hide standby officers with 0 scans"
              >
                <span>Active Only</span>
              </button>

              <button
                onClick={() => setTvPrivacyMode((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvPrivacyMode
                    ? 'bg-blue-500/20 border-blue-500/40 text-blue-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                title="Hide phone numbers and emails for public wall TVs"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Hide Contacts</span>
              </button>

              <button
                onClick={() => setTvKeepAwake((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${tvKeepAwake
                    ? 'bg-slate-800 border-slate-700 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-500'
                  }`}
                title="Keep screen awake using Wake Lock API"
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Keep Awake</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setTvKioskHideBar(true)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold border bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer"
                title="Hide header & options bar for pure wall TV display"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#D4FC04]" />
                <span>Kiosk View</span>
              </button>

              <button
                onClick={resetTvOptions}
                className="px-3 py-1.5 rounded-xl text-xs font-bold border bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer"
                title="Reset all TV options to defaults"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TV DAILY GOAL PROGRESS STRIP (Optional Target Bar)
          ============================================================ */}
      {isTvMode && tvDailyTarget > 0 && (
        <div className="bg-[#0A1628] border border-slate-800 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#D4FC04]/15 border border-[#D4FC04]/40 text-[#D4FC04] flex items-center justify-center flex-shrink-0">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Scan Target Progress ({timeframe.toUpperCase()})
              </p>
              <p className="text-sm font-black text-white tabular-nums">
                {kpis.totalScans} / {tvDailyTarget} scans{' '}
                <span className="text-[#D4FC04]">({dailyTargetPct}%)</span>
              </p>
            </div>
          </div>
          <div className="flex-1 max-w-xl flex items-center gap-3">
            <div className="flex-1 h-3 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-[#D4FC04] to-[#D4FC04] rounded-full transition-all duration-700"
                style={{ width: `${dailyTargetPct}%` }}
              />
            </div>
            <span className="text-xs font-bold text-slate-400 tabular-nums whitespace-nowrap">
              {kpis.totalScans >= tvDailyTarget
                ? 'Target Reached!'
                : `${tvDailyTarget - kpis.totalScans} remaining`}
            </span>
          </div>
        </div>
      )}

      {/* ============================================================
          TV LIVE SCAN TICKER STRIP (Recent Activity Feed)
          ============================================================ */}
      {isTvMode && tvShowTicker && recentScanners.length > 0 && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-2.5 flex items-center gap-3 overflow-hidden">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-wider flex-shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
            LIVE FEED
          </span>
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
            {recentScanners.map((o: any) => (
              <div
                key={`ticker-${o.id}`}
                className="flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-950/80 border border-slate-800/80 text-xs whitespace-nowrap flex-shrink-0"
              >
                <span className="font-black text-white">{o.full_name}</span>
                <span className="text-slate-500">→</span>
                <span className="text-[#D4FC04] font-bold flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {o.last_scanned_location || 'Checkpoint'}
                </span>
                <span className="text-slate-500 font-mono text-[10px]">
                  {new Date(o.last_scanned_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ============================================================
          TV MISSED / UNVISITED CHECKPOINTS ALERT STRIP
          ============================================================ */}
      {isTvMode && tvShowMissedAlerts && neglectedCheckpoints.length > 0 && (
        <div className="bg-amber-950/40 border border-amber-500/40 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-[11px] font-black uppercase tracking-wider flex-shrink-0">
            <AlertTriangle className="w-3.5 h-3.5" />
            Unvisited ({neglectedCheckpoints.length})
          </span>
          {neglectedCheckpoints.map((cp: any) => (
            <span
              key={`missed-${cp.id}`}
              className="px-2.5 py-1 rounded-lg bg-slate-950/70 border border-amber-500/30 text-xs font-bold text-amber-200"
            >
              {cp.location_name}
            </span>
          ))}
        </div>
      )}

      {/* ============================================================
          TV AUTO-CYCLE SLIDE INDICATOR BAR
          ============================================================ */}
      {isTvMode && tvAutoRotate && (
        <div className="bg-[#0A1628]/90 border border-slate-800 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              AUTO-CYCLE · {tvAutoRotateMs / 1000}S
            </span>
            <span className="text-xs sm:text-sm font-black text-white">
              {TV_SLIDE_META.find((s) => s.id === tvViewSection)?.title || 'Live Wallboard'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {tvCycleSlides.map((slideId, sIdx) => {
              const meta = TV_SLIDE_META.find((m) => m.id === slideId)
              const active = tvViewSection === slideId
              return (
                <button
                  key={slideId}
                  onClick={() => setTvViewSection(slideId)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#D4FC04] text-slate-950 font-black shadow-sm'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  <span>{sIdx + 1}.</span>
                  <span>{meta?.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ============================================================
          TV LIVE TELEMETRY STRIP (Visible in Fullscreen TV Mode)
          ============================================================ */}
      {isTvMode && tvShowTelemetry && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0A1628] border border-slate-800 rounded-2xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Scans</p>
              <p className="text-3xl font-black text-[#D4FC04] tabular-nums mt-0.5">{kpis.totalScans}</p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-[#D4FC04]/10 border border-[#D4FC04]/30 text-[#D4FC04] flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-[#0A1628] border border-slate-800 rounded-2xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Checkpoints Covered</p>
              <p className="text-3xl font-black text-white tabular-nums mt-0.5">
                {kpis.checkpointsCoveredCount}
                <span className="text-base text-slate-400 font-bold"> / {kpis.totalCheckpoints}</span>
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-[#0A1628] border border-slate-800 rounded-2xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Compliance Score</p>
              <p className="text-3xl font-black text-emerald-400 tabular-nums mt-0.5">{kpis.complianceScore}%</p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-[#0A1628] border border-slate-800 rounded-2xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Active Patrols</p>
              <p className="text-3xl font-black text-white tabular-nums mt-0.5">
                {officers.filter((o: any) => o.total_scans > 0).length}
                <span className="text-base text-slate-400 font-bold"> / {officers.length}</span>
              </p>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 1: THE PODIUM SHOWCASE (TOP 8 PERFORMERS)
          Giant cards easily visible on a wall-mounted TV screen
          ============================================================ */}
      {showLeaderboardSection && (!isTvMode || tvShowPodium) && top8Slots.length > 0 && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {top8Slots.map((officer: any, idx: number) => {
          const rank = idx + 1
          const ordinals = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH']
          const ordinal = ordinals[idx] || `${rank}TH`
          const isFirst = rank === 1
          const isSecond = rank === 2
          const isThird = rank === 3
          const cardPad = isTvMode && tvDensity === 'compact' ? 'p-4' : 'p-5'

          const cardTheme = isFirst
            ? `bg-gradient-to-b from-[#0F2040] via-[#0A1628] to-[#050D1A] border-2 shadow-2xl ${
                newScanFlash
                  ? 'border-[#D4FC04] ring-4 ring-[#D4FC04]/40 scale-[1.01]'
                  : 'border-[#D4FC04]/80 shadow-[#D4FC04]/10'
              }`
            : isSecond
            ? 'bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-700/80 shadow-xl'
            : isThird
            ? 'bg-gradient-to-b from-slate-900 to-slate-950 border border-amber-700/50 shadow-xl'
            : 'bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 shadow-lg'

          const badgeClass = isFirst
            ? 'bg-[#D4FC04] text-slate-950 font-black shadow-md shadow-[#D4FC04]/30'
            : isSecond
            ? 'bg-slate-800 text-slate-200 border border-slate-600'
            : isThird
            ? 'bg-slate-800 text-amber-200 border border-amber-800/40'
            : 'bg-slate-800/90 text-blue-300 border border-slate-700'

          const badgeText = isFirst
            ? '#1 PATROL LEADER'
            : isSecond
            ? '#2 Runner Up'
            : isThird
            ? '#3 Third Place'
            : `#${rank} Top 8`

          const ordinalColor = isFirst
            ? 'text-[#D4FC04]'
            : isSecond
            ? 'text-slate-300'
            : isThird
            ? 'text-amber-500'
            : 'text-slate-500'

          const barGradient = isFirst
            ? 'from-emerald-400 via-[#D4FC04] to-[#D4FC04]'
            : isThird
            ? 'from-amber-600 to-amber-400'
            : 'from-blue-500 to-indigo-400'

          const pctColor = isFirst
            ? 'text-[#D4FC04]'
            : isThird
            ? 'text-amber-400'
            : 'text-blue-400'

          return (
            <div
              key={officer?.id || `top-slot-${rank}`}
              className={`${cardTheme} ${cardPad} rounded-3xl relative overflow-hidden flex flex-col justify-between transition-all`}
            >
              {isFirst && (
                <div className="absolute top-0 right-0 w-36 h-36 bg-gradient-to-br from-[#D4FC04]/20 to-transparent rounded-bl-full pointer-events-none" />
              )}
              {isSecond && (
                <div className="absolute top-0 right-0 w-28 h-28 bg-slate-400/5 rounded-bl-full pointer-events-none" />
              )}
              {isThird && (
                <div className="absolute top-0 right-0 w-28 h-28 bg-amber-700/10 rounded-bl-full pointer-events-none" />
              )}

              <div>
                <div className="flex items-center justify-between mb-3.5">
                  <span className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-black uppercase tracking-wider ${badgeClass}`}>
                    {isFirst ? (
                      <Crown className="w-3.5 h-3.5 fill-slate-950" />
                    ) : isSecond ? (
                      <Medal className="w-3.5 h-3.5 text-slate-300" />
                    ) : isThird ? (
                      <Medal className="w-3.5 h-3.5 text-amber-500" />
                    ) : (
                      <Trophy className="w-3.5 h-3.5 text-blue-400" />
                    )}
                    {badgeText}
                  </span>
                  <span className={`text-lg font-black tabular-nums ${ordinalColor}`}>{ordinal}</span>
                </div>

                {officer ? (
                  <>
                    <h3 className="text-lg lg:text-xl font-black text-white truncate">
                      {officer.full_name}
                    </h3>
                    {!(isTvMode && tvPrivacyMode) && (
                      <p className={`text-xs font-mono mt-0.5 truncate ${isFirst ? 'text-[#D4FC04] font-bold' : 'text-slate-400'}`}>
                        {officer.phone !== 'N/A' ? officer.phone : officer.email}
                      </p>
                    )}

                    <div className="mt-4 flex items-baseline gap-2">
                      <span className={`text-3xl lg:text-4xl font-black tabular-nums ${isFirst ? 'text-[#D4FC04]' : 'text-white'}`}>
                        {officer.total_scans}
                      </span>
                      <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                        {isFirst ? 'Total Scans Verified' : 'Total Scans'}
                      </span>
                    </div>

                    <div className="mt-3.5 space-y-1.5">
                      <div className="flex justify-between text-[11px] font-bold text-slate-300">
                        <span>{officer.distinct_checkpoints} of {kpis.totalCheckpoints} Points</span>
                        <span className={`${pctColor} font-black`}>{officer.coverage_pct}% Coverage</span>
                      </div>
                      <div className="w-full bg-slate-800/90 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full bg-gradient-to-r ${barGradient} rounded-full transition-all duration-700`}
                          style={{ width: `${officer.coverage_pct}%` }}
                        />
                      </div>
                    </div>

                    {officer.last_scanned_location && (
                      <p className="mt-3.5 text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                        <MapPin className={`w-3.5 h-3.5 flex-shrink-0 ${isFirst ? 'text-[#D4FC04]' : isThird ? 'text-amber-400' : 'text-blue-400'}`} />
                        <span className="truncate">Last: {officer.last_scanned_location}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <div className="py-8 text-center text-slate-500 text-sm font-semibold">
                    Awaiting officer check-in
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
      )}

      {/* ============================================================
          SECTION 2: COMPLETE REAL-TIME LEADERBOARD BOARD (Large TV Table)
          ============================================================ */}
      {showLeaderboardSection && (
      <div
        className={`rounded-3xl border shadow-2xl overflow-hidden transition-all ${isTvMode ? 'bg-[#0A1628] border-slate-800' : 'bg-white border-slate-200'
          }`}
      >
        {/* Table Top Header Bar */}
        <div
          className={`p-5 lg:p-6 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isTvMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-md">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg lg:text-xl font-black tracking-tight">
                {isTvMode
                  ? tvRowLimit === 'all'
                    ? 'FULL STAFF STANDINGS & ACTIVITY ROSTER'
                    : `TOP ${tvRowLimit} STAFF STANDINGS & ACTIVITY ROSTER`
                  : 'FULL STAFF STANDINGS & ACTIVITY ROSTER'}
              </h2>
              <p className="text-xs text-slate-400">
                {isTvMode
                  ? `Showing ${tvRowLimit === 'all' ? 'all' : `Top ${displayedOfficers.length} of`} ${tvFilteredOfficers.length} staff · ${
                      tvRefreshMs === 0 ? 'Auto-sync paused' : `Auto-updating every ${tvRefreshMs / 1000}s`
                    } · Last synced ${lastUpdated.toLocaleTimeString()}`
                  : `Live auto-updating every 3 seconds · Last synced ${lastUpdated.toLocaleTimeString()}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isTvMode && (
              <span className="text-xs font-black uppercase tracking-wider text-[#D4FC04] bg-[#D4FC04]/10 px-3 py-1 rounded-full border border-[#D4FC04]/40">
                {tvRowLimit === 'all' ? 'ALL STAFF' : `TOP ${tvRowLimit} VIEW`}
              </span>
            )}
            <span
              className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${
                isTvMode && tvRefreshMs === 0
                  ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                  : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isTvMode && tvRefreshMs === 0 ? 'bg-amber-400' : 'bg-emerald-400 animate-ping'
                }`}
              />
              {isTvMode && tvRefreshMs === 0 ? 'SYNC PAUSED' : 'AUTO-SYNC ON'}
            </span>
          </div>
        </div>

        {/* Large Roster Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className={`text-xs font-black uppercase tracking-wider border-b ${isTvMode
                    ? 'bg-slate-950/80 text-slate-400 border-slate-800'
                    : 'bg-slate-100/80 text-slate-500 border-slate-200'
                  }`}
              >
                <th className="py-4 px-6 text-center w-20">Rank</th>
                <th className="py-4 px-6">{isTvMode && tvPrivacyMode ? 'Staff Member' : 'Staff Member & Contact'}</th>
                <th className="py-4 px-6 text-center">Total Scans</th>
                <th className="py-4 px-6">Checkpoint Coverage</th>
                <th className="py-4 px-6 text-center">Coverage %</th>
                <th className="py-4 px-6">Current / Last Location</th>
                <th className="py-4 px-6 text-center">Patrol Status</th>
                <th className="py-4 px-6 text-center">Rating</th>
              </tr>
            </thead>
            <tbody className={`divide-y text-sm ${isTvMode ? 'divide-slate-800 text-slate-200' : 'divide-slate-100 text-slate-800'}`}>
              {displayedOfficers.length > 0 ? (
                displayedOfficers.map((officer: any, idx: number) => {
                  const isGold = idx === 0 && officer.total_scans > 0
                  const isSilver = idx === 1 && officer.total_scans > 0
                  const isBronze = idx === 2 && officer.total_scans > 0
                  const cellPad = isTvMode
                    ? tvDensity === 'compact'
                      ? 'py-2.5 px-4'
                      : tvDensity === 'large'
                      ? 'py-5 px-6'
                      : 'py-3.5 px-5'
                    : 'py-5 px-6'
                  const nameSizeClass = isTvMode && tvDensity === 'large' ? 'text-lg lg:text-xl' : 'text-base lg:text-lg'
                  const scanSizeClass = isTvMode && tvDensity === 'large' ? 'text-2xl lg:text-3xl' : 'text-xl lg:text-2xl'

                  return (
                    <tr
                      key={officer.id}
                      className={`transition-colors ${isGold
                          ? isTvMode ? 'bg-[#0F2040]/40 hover:bg-[#0F2040]/70' : 'bg-amber-50/60 hover:bg-amber-50'
                          : isTvMode ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50'
                        }`}
                    >
                      {/* Rank Column */}
                      <td className={`${cellPad} text-center font-black`}>
                        <span
                          className={`inline-flex items-center justify-center w-9 h-9 rounded-2xl font-black text-sm ${isGold
                              ? 'bg-[#D4FC04] text-slate-950 shadow-lg shadow-[#D4FC04]/30'
                              : isSilver
                                ? 'bg-slate-300 text-slate-950'
                                : isBronze
                                  ? 'bg-amber-600 text-white'
                                  : isTvMode
                                    ? 'bg-slate-800 text-slate-400'
                                    : 'bg-slate-100 text-slate-600'
                            }`}
                        >
                          {idx + 1}
                        </span>
                      </td>

                      {/* Officer Profile */}
                      <td className={cellPad}>
                        <div className="flex items-center gap-3.5">
                          <div
                            className={`w-10 h-10 rounded-2xl font-black flex items-center justify-center text-sm ${isGold
                                ? 'bg-[#D4FC04] text-slate-950 shadow-md'
                                : 'bg-blue-600 text-white'
                              }`}
                          >
                            {officer.full_name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className={`font-black ${nameSizeClass} leading-tight`}>
                              {officer.full_name}
                            </p>
                            {!(isTvMode && tvPrivacyMode) && (
                              <p className="text-xs text-slate-400 font-mono mt-0.5">
                                {officer.phone !== 'N/A' ? officer.phone : officer.email}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Total Scans Verified */}
                      <td className={`${cellPad} text-center tabular-nums`}>
                        <span
                          className={`${scanSizeClass} font-black ${isTvMode ? 'text-[#D4FC04]' : 'text-blue-600'
                            }`}
                        >
                          {officer.total_scans}
                        </span>
                        <span className="block text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                          Scans
                        </span>
                      </td>

                      {/* Checkpoint Coverage Bar */}
                      <td className={cellPad}>
                        <div className="w-44 space-y-1.5">
                          <div className="flex justify-between text-xs font-bold tabular-nums">
                            <span className={isTvMode ? 'text-slate-300' : 'text-slate-600'}>
                              {officer.distinct_checkpoints} of {kpis.totalCheckpoints} Points
                            </span>
                            <span className={isTvMode ? 'text-blue-400' : 'text-blue-600'}>
                              {officer.coverage_pct}%
                            </span>
                          </div>
                          <div
                            className={`w-full h-2.5 rounded-full overflow-hidden ${isTvMode ? 'bg-slate-800' : 'bg-slate-200'
                              }`}
                          >
                            <div
                              className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-500"
                              style={{ width: `${officer.coverage_pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Coverage Rate % */}
                      <td className={`${cellPad} text-center font-black text-base tabular-nums`}>
                        {officer.coverage_pct}%
                      </td>

                      {/* Current / Last Location */}
                      <td className={cellPad}>
                        {officer.last_scanned_location ? (
                          <div className="flex items-center gap-2 max-w-xs">
                            <MapPin className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                            <div className="truncate">
                              <p className="font-bold text-xs truncate">{officer.last_scanned_location}</p>
                              <p className="text-[10px] text-slate-400">
                                {officer.last_scanned_at
                                  ? new Date(officer.last_scanned_at).toLocaleTimeString('en-US', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                  : ''}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500 italic">No scans in timeframe</span>
                        )}
                      </td>

                      {/* Patrol Status */}
                      <td className={`${cellPad} text-center`}>
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black ${officer.total_scans > 0
                              ? isTvMode
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isTvMode
                                ? 'bg-slate-800 text-slate-400'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                        >
                          {officer.total_scans > 0 ? (
                            <>
                              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                              ON PATROL
                            </>
                          ) : (
                            'STANDBY'
                          )}
                        </span>
                      </td>

                      {/* Rating */}
                      <td className={`${cellPad} text-center`}>
                        <span
                          className={`px-3 py-1 rounded-xl text-xs font-black ${officer.total_scans >= 10
                              ? isTvMode
                                ? 'bg-[#D4FC04]/20 text-[#D4FC04] border border-[#D4FC04]/40'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                              : officer.total_scans > 0
                                ? isTvMode
                                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                                  : 'bg-blue-50 text-blue-700 border border-blue-200'
                                : isTvMode
                                  ? 'bg-slate-800 text-slate-500'
                                  : 'bg-slate-100 text-slate-500'
                            }`}
                        >
                          {officer.rating}
                        </span>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 text-base font-bold">
                    No staff patrol logs found for {timeframe}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* ============================================================
          SECTION 3: SUMMARY METRIC CHIPS & ACTIVITY CHARTS (Below Leaderboard)
          ============================================================ */}
      {showAnalyticsSection && (
      <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div
          className={`p-5 rounded-2xl border transition-all ${isTvMode ? 'bg-[#0A1628] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'
            }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Compliance Score
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black">{kpis.complianceScore}%</span>
            <span className="text-xs text-emerald-400 font-bold">Audit Grade A+</span>
          </div>
        </div>

        {/* Metric 2 */}
        <div
          className={`p-5 rounded-2xl border transition-all ${isTvMode ? 'bg-[#0A1628] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'
            }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-blue-400" />
            Checkpoints Inspected
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black">
              {kpis.checkpointsCoveredCount}
              <span className="text-slate-400 text-xl font-semibold"> / {kpis.totalCheckpoints}</span>
            </span>
            <span className="text-xs text-blue-400 font-bold">{kpis.coverageRate}%</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div
          className={`p-5 rounded-2xl border transition-all ${isTvMode ? 'bg-[#0A1628] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'
            }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-purple-400" />
            Verified Scans
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black">{kpis.totalScans}</span>
            <span className="text-xs text-purple-400 font-bold">{kpis.successRate}% Success</span>
          </div>
        </div>

        {/* Metric 4 */}
        <div
          className={`p-5 rounded-2xl border transition-all ${isTvMode ? 'bg-[#0A1628] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'
            }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-400" />
            Pace Cadence
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black">{kpis.avgPaceMinutes || 3.5}m</span>
            <span className="text-xs text-amber-400 font-bold">per checkpoint</span>
          </div>
        </div>
      </div>

      {/* Visual Chart & Checkpoint Inspection Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Patrol Activity Trend AreaChart (7 cols) */}
        <div
          className={`lg:col-span-7 p-6 rounded-3xl border shadow-xl ${isTvMode ? 'bg-[#0A1628] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-black flex items-center gap-2">
                <Activity className="w-5 h-5 text-blue-500" />
                Patrol Scan Activity Rhythm
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {timeframe === 'today' ? 'Hourly patrol coverage cadence' : `Daily patrol distribution across ${timeframe}`}
              </p>
            </div>
            <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-3 py-1 rounded-full border border-blue-500/30">
              Live Trend
            </span>
          </div>

          <div className="h-60 w-full">
            {perfData?.trendData && perfData.trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={perfData.trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tvScanGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D4FC04" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#D4FC04" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={isTvMode ? '#1e293b' : '#f1f5f9'} vertical={false} />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#050D1A',
                      borderRadius: '12px',
                      color: '#fff',
                      border: '1px solid #1e293b',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="scans"
                    stroke="#D4FC04"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#tvScanGrad)"
                    name="Scans"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                No scan data in timeframe
              </div>
            )}
          </div>
        </div>

        {/* Checkpoint Inspection Heatmap (5 cols) */}
        <div
          className={`lg:col-span-5 p-6 rounded-3xl border shadow-xl flex flex-col justify-between ${isTvMode ? 'bg-[#0A1628] border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-base font-black flex items-center gap-2">
                <MapPin className="w-5 h-5 text-emerald-400" />
                Floor & Zone Health
              </h3>
              <span className="text-xs font-mono font-bold text-slate-400">{kpis.totalCheckpoints} Checkpoints</span>
            </div>
            <p className="text-xs text-slate-400 mb-4">Inspection volume per building section</p>

            <div className="space-y-3">
              {perfData?.floorDistribution?.slice(0, 5).map((f: any, idx: number) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="truncate">{f.floor}</span>
                    <span className="text-emerald-400">{f.visits} scans · {f.coveragePct}%</span>
                  </div>
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-[#D4FC04] rounded-full"
                      style={{ width: `${Math.min(100, Math.max(8, f.coveragePct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Perimeter Checkpoints 100% Active</span>
            <span className="text-[#D4FC04] font-bold">MUVE QR v1.0</span>
          </div>
        </div>
      </div>
      </>
      )}

      {/* ============================================================
          SECTION 4 (TV SLIDE): LIVE CHECKPOINT HEATMAP GRID
          ============================================================ */}
      {showHeatmapSection && (
        <div className="bg-[#0A1628] border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl lg:text-2xl font-black text-white tracking-tight">
                  LIVE CHECKPOINT COVERAGE MATRIX
                </h2>
                <p className="text-xs text-slate-400">
                  Real-time visit intensity across all {checkpointStats.length || kpis.totalCheckpoints} QR checkpoints ({timeframe.toUpperCase()})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-black tabular-nums">
                Optimal (3+): {checkpointCounts.optimal}
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-blue-500/15 border border-blue-500/40 text-blue-300 text-xs font-black tabular-nums">
                Moderate (1–2): {checkpointCounts.moderate}
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-black tabular-nums">
                Unvisited (0): {checkpointCounts.unvisited}
              </span>
            </div>
          </div>

          {checkpointStats.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {checkpointStats.map((cp: any) => {
                const isOptimal = cp.visits >= 3
                const isModerate = cp.visits > 0 && cp.visits < 3
                const tileClass = isOptimal
                  ? 'bg-emerald-500/10 border-emerald-500/40 hover:border-emerald-400'
                  : isModerate
                  ? 'bg-blue-500/10 border-blue-500/40 hover:border-blue-400'
                  : 'bg-rose-950/30 border-rose-500/30 hover:border-rose-400'
                const badgeClass = isOptimal
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : isModerate
                  ? 'bg-blue-500/20 text-blue-300'
                  : 'bg-rose-500/20 text-rose-300'

                return (
                  <div
                    key={cp.id}
                    className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2 transition-all ${tileClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${badgeClass}`}>
                        {cp.status}
                      </span>
                      <span className="text-lg font-black text-white tabular-nums">{cp.visits}</span>
                    </div>
                    <div>
                      <p className="text-xs font-black text-white truncate" title={cp.location_name}>
                        {cp.location_name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                        {cp.last_scanned_at
                          ? `Last ${new Date(cp.last_scanned_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : 'Awaiting scan'}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-slate-400 text-sm font-bold">
              No checkpoint data available
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          SECTION 5 (TV SLIDE): STAFF COMPARISON & PATROL AWARDS
          ============================================================ */}
      {showStaffReportSection && (
        <div className="space-y-6">
          {/* 3 Patrol Spotlight Award Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Award 1: Most Scans Leader */}
            <div className="bg-gradient-to-br from-[#0F2040] to-[#0A1628] border-2 border-[#D4FC04]/70 rounded-3xl p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <span className="px-3 py-1 rounded-xl bg-[#D4FC04] text-slate-950 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" />
                  Most Scans Leader
                </span>
                <Zap className="w-5 h-5 text-[#D4FC04]" />
              </div>
              {staffAwards.mostScans ? (
                <>
                  <h3 className="text-2xl font-black text-white truncate">
                    {staffAwards.mostScans.full_name}
                  </h3>
                  <p className="text-4xl font-black text-[#D4FC04] tabular-nums mt-3">
                    {staffAwards.mostScans.total_scans}
                    <span className="text-xs text-slate-400 font-bold uppercase ml-2">Verified Scans</span>
                  </p>
                  <p className="text-xs text-slate-300 mt-2">
                    {staffAwards.mostScans.distinct_checkpoints} checkpoints covered ({staffAwards.mostScans.coverage_pct}%)
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-400 py-4">Awaiting patrol activity</p>
              )}
            </div>

            {/* Award 2: Best Perimeter Coverage */}
            <div className="bg-gradient-to-br from-slate-900 to-[#0A1628] border border-blue-500/40 rounded-3xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="px-3 py-1 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Best Coverage
                </span>
                <MapPin className="w-5 h-5 text-blue-400" />
              </div>
              {staffAwards.bestCoverage ? (
                <>
                  <h3 className="text-2xl font-black text-white truncate">
                    {staffAwards.bestCoverage.full_name}
                  </h3>
                  <p className="text-4xl font-black text-blue-400 tabular-nums mt-3">
                    {staffAwards.bestCoverage.coverage_pct}%
                    <span className="text-xs text-slate-400 font-bold uppercase ml-2">
                      ({staffAwards.bestCoverage.distinct_checkpoints}/{kpis.totalCheckpoints} pts)
                    </span>
                  </p>
                  <p className="text-xs text-slate-300 mt-2">
                    {staffAwards.bestCoverage.total_scans} total scans completed
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-400 py-4">Awaiting patrol activity</p>
              )}
            </div>

            {/* Award 3: Fastest Patrol Pace */}
            <div className="bg-gradient-to-br from-slate-900 to-[#0A1628] border border-emerald-500/40 rounded-3xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Fastest Pace
                </span>
                <Clock className="w-5 h-5 text-emerald-400" />
              </div>
              {staffAwards.fastestPace ? (
                <>
                  <h3 className="text-2xl font-black text-white truncate">
                    {staffAwards.fastestPace.full_name}
                  </h3>
                  <p className="text-4xl font-black text-emerald-400 tabular-nums mt-3">
                    {staffAwards.fastestPace.avg_pace_minutes}m
                    <span className="text-xs text-slate-400 font-bold uppercase ml-2">avg / checkpoint</span>
                  </p>
                  <p className="text-xs text-slate-300 mt-2">
                    {staffAwards.fastestPace.total_scans} scans · {staffAwards.fastestPace.coverage_pct}% coverage
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-400 py-4">Need 2+ sequential scans for pace</p>
              )}
            </div>
          </div>

          {/* Top 8 Staff Comparison Bar Chart */}
          <div className="bg-[#0A1628] border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h3 className="text-lg lg:text-xl font-black text-white flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#D4FC04]" />
                  TOP 8 STAFF PERFORMANCE COMPARISON
                </h3>
                <p className="text-xs text-slate-400">
                  Total Scans vs Unique Checkpoints Covered per staff member
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[#D4FC04]">
                  <span className="w-3 h-3 rounded-sm bg-[#D4FC04]" />
                  Total Scans
                </span>
                <span className="flex items-center gap-1.5 text-blue-400">
                  <span className="w-3 h-3 rounded-sm bg-blue-500" />
                  Unique Checkpoints
                </span>
              </div>
            </div>

            <div className="h-80 w-full">
              {top8ChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top8ChartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#050D1A',
                        borderRadius: '12px',
                        color: '#fff',
                        border: '1px solid #1e293b',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="scans" name="Total Scans" fill="#D4FC04" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="checkpoints" name="Unique Checkpoints" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                  No staff comparison data yet
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 6 (TV SLIDE): LIVE PATROL ACTIVITY TIMELINE
          ============================================================ */}
      {showTimelineSection && (
        <div className="bg-[#0A1628] border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-600 text-white shadow-md">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl lg:text-2xl font-black text-white tracking-tight">
                  LIVE PATROL ACTIVITY TIMELINE
                </h2>
                <p className="text-xs text-slate-400">
                  Latest {timelineScans.length} real-time QR checkpoint verifications ({timeframe.toUpperCase()})
                </p>
              </div>
            </div>
            <span className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-black">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              STREAMING LIVE
            </span>
          </div>

          {timelineScans.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {timelineScans.slice(0, 12).map((scan: any, idx: number) => {
                const isSuccess = scan.status === 'success'
                return (
                  <div
                    key={scan.id || `timeline-${idx}`}
                    className={`rounded-2xl border p-4 flex items-center justify-between gap-4 transition-all ${
                      idx === 0
                        ? 'bg-[#0F2040] border-[#D4FC04]/60 shadow-lg'
                        : 'bg-slate-900/80 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black text-sm flex-shrink-0 ${
                          idx === 0 ? 'bg-[#D4FC04] text-slate-950' : 'bg-blue-600 text-white'
                        }`}
                      >
                        {(scan.user_name || 'OF').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm lg:text-base font-black text-white truncate">
                          {scan.user_name}
                        </p>
                        <p className="text-xs text-slate-300 flex items-center gap-1.5 truncate mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-[#D4FC04] flex-shrink-0" />
                          <span className="truncate">{scan.location_name}</span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          isSuccess
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}
                      >
                        {isSuccess ? 'VERIFIED' : scan.status}
                      </span>
                      <p className="text-xs font-mono text-slate-400 mt-1 tabular-nums">
                        {new Date(scan.scanned_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-slate-400 text-sm font-bold">
              No patrol scan activity recorded for {timeframe}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
