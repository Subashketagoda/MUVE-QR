'use client'

import React, { useEffect, useState, useRef, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Html5Qrcode, CameraDevice } from 'html5-qrcode'
import {
  QrCode,
  Camera,
  RefreshCw,
  SwitchCamera,
  MapPin,
  Search,
  ArrowRight,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react'
import { Logo } from '@/components/shared/Logo'
import { extractCleanQrToken } from '@/lib/qr-token'

interface CheckpointOption {
  id: string
  name: string
  token: string
  location_name: string
  status?: string
}

export const PublicScannerView: React.FC = () => {
  const router = useRouter()
  const [scannerActive, setScannerActive] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameras, setCameras] = useState<CameraDevice[]>([])
  const [currentCameraId, setCurrentCameraId] = useState<string | null>(null)

  const [checkpoints, setCheckpoints] = useState<CheckpointOption[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [loadingList, setLoadingList] = useState(true)

  const html5QrcodeRef = useRef<Html5Qrcode | null>(null)
  const isStartingRef = useRef(false)
  const isStoppingRef = useRef(false)
  const handledScanRef = useRef(false)

  const stopScanner = useCallback(async () => {
    if (isStoppingRef.current) return
    isStoppingRef.current = true
    try {
      if (html5QrcodeRef.current) {
        if (html5QrcodeRef.current.isScanning) {
          try {
            await html5QrcodeRef.current.stop()
          } catch {}
        }
        try {
          await html5QrcodeRef.current.clear()
        } catch {}
        html5QrcodeRef.current = null
      }
      const el = document.getElementById('public-qr-reader')
      if (el) el.innerHTML = ''
    } catch {
    } finally {
      setScannerActive(false)
      isStoppingRef.current = false
    }
  }, [])

  const openCheckpointToken = useCallback(
    async (rawPayload: string) => {
      const cleanToken = extractCleanQrToken(rawPayload)
      if (!cleanToken) return
      await stopScanner()
      router.push(`/scan/${encodeURIComponent(cleanToken)}`)
    },
    [router, stopScanner]
  )

  const startScanner = useCallback(
    async (preferredCameraId?: string) => {
      if (isStartingRef.current) return
      isStartingRef.current = true
      setCameraLoading(true)
      setCameraError(null)

      await stopScanner()

      try {
        const element = document.getElementById('public-qr-reader')
        if (!element) {
          isStartingRef.current = false
          setCameraLoading(false)
          return
        }
        element.innerHTML = ''

        let availableCameras = cameras
        if (availableCameras.length === 0) {
          try {
            const devs = await Html5Qrcode.getCameras()
            if (devs && devs.length > 0) {
              setCameras(devs)
              availableCameras = devs
            }
          } catch {}
        }

        const scanner = new Html5Qrcode('public-qr-reader')
        html5QrcodeRef.current = scanner

        const config = {
          fps: 15,
          qrbox: (w: number, h: number) => {
            const size = Math.max(170, Math.floor(Math.min(w, h) * 0.72))
            return { width: size, height: size }
          },
          aspectRatio: 1.0,
        }

        const onScanSuccess = async (decodedText: string) => {
          if (handledScanRef.current) return
          const clean = extractCleanQrToken(decodedText)
          if (!clean) return
          handledScanRef.current = true
          await openCheckpointToken(clean)
        }

        let started = false

        if (preferredCameraId) {
          try {
            await scanner.start(preferredCameraId, config, onScanSuccess, () => {})
            setCurrentCameraId(preferredCameraId)
            started = true
          } catch {}
        }

        if (!started) {
          try {
            await scanner.start({ facingMode: 'environment' }, config, onScanSuccess, () => {})
            started = true
          } catch {}
        }

        if (!started && availableCameras.length > 0) {
          const backCam =
            availableCameras.find((d) => /back|rear|environment/i.test(d.label)) ||
            availableCameras[availableCameras.length - 1]
          try {
            await scanner.start(backCam.id, config, onScanSuccess, () => {})
            setCurrentCameraId(backCam.id)
            started = true
          } catch (err) {
            if (availableCameras[0] && availableCameras[0].id !== backCam.id) {
              await scanner.start(availableCameras[0].id, config, onScanSuccess, () => {})
              setCurrentCameraId(availableCameras[0].id)
              started = true
            } else {
              throw err
            }
          }
        }

        if (started) {
          setScannerActive(true)
          setCameraError(null)
        } else {
          throw new Error('No camera available')
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        if (msg.includes('NotAllowedError') || msg.includes('Permission')) {
          setCameraError('Camera permission denied. Allow camera access or pick your location below.')
        } else if (msg.includes('NotFoundError') || msg.includes('DevicesNotFoundError')) {
          setCameraError('No camera detected. Pick your location from the list below.')
        } else {
          setCameraError('Camera unavailable. Retry camera or select your location below.')
        }
        setScannerActive(false)
      } finally {
        setCameraLoading(false)
        isStartingRef.current = false
      }
    },
    [cameras, openCheckpointToken, stopScanner]
  )

  const handleSwitchCamera = async () => {
    if (cameras.length < 2) return
    const currentIndex = cameras.findIndex((c) => c.id === currentCameraId)
    const nextCamera = cameras[(currentIndex + 1) % cameras.length]
    await startScanner(nextCamera.id)
  }

  useEffect(() => {
    const startTimer = setTimeout(() => {
      startScanner()
    }, 0)

    fetch('/api/qr-codes', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.qrCodes)) {
          setCheckpoints(
            data.qrCodes.filter((q: CheckpointOption) => !q.status || q.status === 'active')
          )
        }
      })
      .catch(() => {})
      .finally(() => setLoadingList(false))

    return () => {
      clearTimeout(startTimer)
      stopScanner()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filteredCheckpoints = checkpoints.filter((cp) => {
    if (!searchTerm.trim()) return true
    const q = searchTerm.toLowerCase().trim()
    return (
      cp.location_name?.toLowerCase().includes(q) ||
      cp.name?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between py-6 px-4 sm:px-6">
      <div className="w-full max-w-lg mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <Logo size="sm" showSubtitle={true} subtitleText="CHECKPOINT REPORT" />
          <Link
            href="/login"
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition"
          >
            <span>Staff Login</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Camera QR Scanner Card */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D4FC04]/15 border border-[#D4FC04]/30 text-[#D4FC04] text-[10px] font-black uppercase tracking-wider mb-1.5">
                <QrCode className="w-3 h-3" />
                <span>Works With All Printed QR Stickers</span>
              </div>
              <h1 className="text-lg sm:text-xl font-black text-white leading-tight">
                Scan Any Checkpoint QR to Report
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Point your camera at any MUVE QR sticker on the wall or door to open the issue report form.
              </p>
            </div>
          </div>

          {/* Scanner Viewfinder */}
          <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-slate-800 min-h-[270px] flex items-center justify-center">
            <div id="public-qr-reader" className="w-full h-full" style={{ minHeight: '260px' }} />

            {scannerActive && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="scanner-frame">
                  <div className="scan-line" />
                </div>
              </div>
            )}

            {cameraLoading && (
              <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center">
                <div className="w-9 h-9 border-4 border-[#D4FC04] border-t-transparent rounded-full animate-spin mb-3" />
                <p className="text-sm font-bold text-white">Starting Camera...</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Allow camera permission to scan sticker</p>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 bg-slate-950/95 p-5 flex flex-col items-center justify-center text-center space-y-3 z-10">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                  <Camera className="w-6 h-6" />
                </div>
                <p className="text-xs text-slate-300 max-w-xs">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => startScanner()}
                  className="px-4 py-2 rounded-xl bg-[#D4FC04] text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Camera</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => startScanner()}
              disabled={cameraLoading}
              className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cameraLoading ? 'animate-spin' : ''}`} />
              <span>Reload Camera</span>
            </button>
            {cameras.length > 1 && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                disabled={cameraLoading}
                className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <SwitchCamera className="w-3.5 h-3.5 text-blue-400" />
                <span>Switch Camera</span>
              </button>
            )}
          </div>
        </div>

        {/* Manual / Searchable Checkpoint Picker Fallback */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D4FC04]" />
              <h2 className="text-sm font-extrabold text-white">Or Select Location Directly</h2>
            </div>
            <span className="text-[11px] font-bold text-slate-400">
              {checkpoints.length} checkpoints
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search floor or room (e.g. 01st Floor, Pantry, Washroom)..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 outline-none focus:border-[#D4FC04]"
            />
          </div>

          <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
            {loadingList ? (
              <p className="text-xs text-slate-400 text-center py-4">Loading locations...</p>
            ) : filteredCheckpoints.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">No matching checkpoints found</p>
            ) : (
              filteredCheckpoints.map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => openCheckpointToken(cp.token)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800/80 hover:border-[#D4FC04]/50 text-left flex items-center justify-between gap-2 transition cursor-pointer group"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {cp.location_name || cp.name}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-[#D4FC04] shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <footer className="text-center text-[11px] text-slate-500 pt-6 flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
        <span>MUVE QR Facility & Operations System</span>
      </footer>
    </div>
  )
}
