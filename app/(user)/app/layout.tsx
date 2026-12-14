'use client'

import React, { useEffect, useState } from 'react'
import { UserBottomNav } from '@/components/user/UserBottomNav'
import { LockScreenNotificationManager } from '@/components/shared/LockScreenNotificationManager'

export default function UserAppLayout({ children }: { children: React.ReactNode }) {
  const [authorized, setAuthorized] = useState(false)

  useEffect(() => {
    const checkAuth = () => {
      const saved = localStorage.getItem('muve_user')
      if (!saved) {
        window.location.replace('/login')
        return
      }
      try {
        const parsed = JSON.parse(saved)
        if (!parsed?.id) {
          localStorage.removeItem('muve_user')
          window.location.replace('/login')
          return
        }
        setAuthorized(true)
      } catch {
        localStorage.removeItem('muve_user')
        window.location.replace('/login')
      }
    }

    checkAuth()

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'muve_user' && !e.newValue) {
        setAuthorized(false)
        window.location.replace('/login')
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  if (!authorized) {
    return (
      <div className="min-h-screen min-h-dvh bg-[#072B3B] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#D4FC04] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen min-h-dvh bg-gradient-to-br from-slate-950 via-[#072B3B] to-slate-950 flex justify-center items-start lg:items-center lg:p-4 overflow-x-clip selection:bg-[#D4FC04] selection:text-black">
      {/* Ambient background lighting */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[500px] h-[500px] rounded-full bg-[#D4FC04]/5 blur-[160px]" />
        <div className="absolute bottom-[-10%] left-1/2 -translate-x-1/2 w-[500px] h-[500px] rounded-full bg-blue-600/10 blur-[180px]" />
      </div>

      {/* Main Flagship Phone App Frame: native window scroll on mobile/tablet, framed viewport on desktop */}
      <div className="w-full max-w-md min-h-screen min-h-dvh lg:min-h-0 lg:h-[min(860px,calc(100dvh-2rem))] bg-slate-50 relative lg:rounded-[36px] shadow-[0_25px_70px_rgba(0,0,0,0.6)] border border-white/10 flex flex-col overflow-x-clip lg:overflow-hidden z-10">
        {/* Subtle Top Notch/Speaker Bar on desktop preview */}
        <div className="hidden lg:flex justify-center pt-2 pb-1 bg-[#072B3B] shrink-0">
          <div className="w-20 h-1 rounded-full bg-white/20" />
        </div>

        {/* Global Lock Screen & Sound Notification Manager */}
        <LockScreenNotificationManager />

        {/* Scrollable App Viewport */}
        <main className="flex-1 overflow-y-auto overscroll-contain pb-28 lg:min-h-0">
          {children}
        </main>

        {/* Fixed Mobile Bottom Navigation */}
        <UserBottomNav />
      </div>
    </div>
  )
}
