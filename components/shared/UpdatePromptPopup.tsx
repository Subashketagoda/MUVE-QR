'use client'

import React, { useEffect, useState, useCallback } from 'react'
import { RefreshCw, Sparkles } from 'lucide-react'

const CLIENT_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || 'local-dev'

export function UpdatePromptPopup() {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const checkForUpdate = useCallback(async () => {
    if (typeof document !== 'undefined' && document.hidden) return
    try {
      const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      const serverVersion = data?.version
      if (
        serverVersion &&
        serverVersion !== 'local-dev' &&
        CLIENT_VERSION !== 'local-dev' &&
        serverVersion !== CLIENT_VERSION
      ) {
        setUpdateAvailable(true)
      }
    } catch {
      // Ignore transient network errors
    }
  }, [])

  useEffect(() => {
    // Clean up cache-buster query param after a hard refresh
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has('_refresh')) {
        url.searchParams.delete('_refresh')
        window.history.replaceState({}, '', url.toString())
      }
    } catch {}

    const initialTimer = setTimeout(checkForUpdate, 2000)
    const interval = setInterval(checkForUpdate, 300000)

    const onVisibilityOrFocus = () => {
      if (!document.hidden) checkForUpdate()
    }
    document.addEventListener('visibilitychange', onVisibilityOrFocus)
    window.addEventListener('focus', onVisibilityOrFocus)

    return () => {
      clearTimeout(initialTimer)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
      window.removeEventListener('focus', onVisibilityOrFocus)
    }
  }, [checkForUpdate])

  const handleHardRefresh = async () => {
    setRefreshing(true)
    try {
      // Clear CacheStorage so PWA/browser fetches fresh assets
      if (typeof window !== 'undefined' && 'caches' in window) {
        const names = await caches.keys()
        await Promise.all(names.map((name) => caches.delete(name)))
      }
      // Trigger service worker update if registered
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration()
        if (reg) await reg.update()
      }
    } catch {
      // Proceed with hard reload even if cache clearing fails
    }

    // Cache-busting hard reload
    const url = new URL(window.location.href)
    url.searchParams.set('_refresh', String(Date.now()))
    window.location.replace(url.toString())
  }

  if (!updateAvailable) return null

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-3xl bg-[#072B3B] border border-[#D4FC04]/50 shadow-[0_25px_70px_rgba(0,0,0,0.65)] p-6 text-white space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#D4FC04]/15 border border-[#D4FC04]/40 text-[#D4FC04] flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#D4FC04]">
              New Update Available
            </span>
            <h3 className="text-lg font-black tracking-tight text-white">
              App Update Ready
            </h3>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Aluth update ekak awilla thiyenawa. Latest version eka load karanna pahal button eka click karanna.
        </p>

        <button
          onClick={handleHardRefresh}
          disabled={refreshing}
          className="w-full py-3.5 px-5 rounded-2xl bg-[#D4FC04] hover:bg-[#c5ea04] text-slate-950 font-black text-sm tracking-wide uppercase flex items-center justify-center gap-2 shadow-lg shadow-[#D4FC04]/25 active:scale-[0.98] transition cursor-pointer disabled:opacity-70"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Update & Hard Refresh'}</span>
        </button>
      </div>
    </div>
  )
}
