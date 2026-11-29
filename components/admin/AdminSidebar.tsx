'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Logo } from '@/components/shared/Logo'
import {
  LayoutDashboard,
  Radio,
  History,
  QrCode,
  Users,
  FileBarChart2,
  Settings,
  ShieldAlert,
  X,
  TrendingUp,
  Trophy,
  AlertTriangle,
} from 'lucide-react'

interface AdminSidebarProps {
  mobileOpen: boolean
  setMobileOpen: (open: boolean) => void
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({ mobileOpen, setMobileOpen }) => {
  const pathname = usePathname()

  const navSections = [
    {
      title: 'Operations',
      items: [
        { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { href: '/admin/live-scans', label: 'Live Scans', icon: Radio, badge: 'LIVE' },
        { href: '/admin/incidents', label: 'Incidents & Hazards', icon: AlertTriangle, badge: 'NEW' },
        { href: '/admin/performance', label: 'Patrol Leaderboard', icon: Trophy, badge: 'TV' },
      ],
    },
    {
      title: 'Management',
      items: [
        { href: '/admin/scan-history', label: 'Scan History', icon: History },
        { href: '/admin/qr-codes', label: 'QR Codes', icon: QrCode },
        { href: '/admin/users', label: 'Users', icon: Users },
        { href: '/admin/reports', label: 'Reports', icon: FileBarChart2 },
      ],
    },
    {
      title: 'System',
      items: [
        { href: '/admin/audit-log', label: 'Audit Log', icon: ShieldAlert },
        { href: '/admin/settings', label: 'Settings', icon: Settings },
      ],
    },
  ]

  return (
    <>
      {/* Mobile overlay backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`admin-sidebar ${mobileOpen ? 'open' : ''}`}>
        {/* Header Branding */}
        <div className="px-6 py-5 flex items-center justify-between border-b border-slate-800/80">
          <Link href="/admin/dashboard" className="inline-block">
            <Logo size="sm" showSubtitle={true} subtitleText="QR SYSTEM" />
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tagline */}
        <div className="px-6 pt-3 pb-1">
          <p className="text-[10px] font-bold tracking-[0.18em] text-[#D4FC04] uppercase">
            SCAN • TRACK • MOVE FORWARD
          </p>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 py-3 space-y-5 overflow-y-auto">
          {navSections.map((section) => (
            <div key={section.title}>
              <p className="px-6 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                {section.title}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon
                  const isActive = pathname === item.href || pathname.startsWith(item.href + '/')

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`nav-item ${isActive ? 'active' : ''}`}
                    >
                      <Icon className="w-[18px] h-[18px] flex-shrink-0" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge && (
                        <span className="px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider bg-emerald-500/90 text-white rounded-full">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer Admin Status */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-white text-xs shadow-sm">
                SA
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[#0a1628]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">System Admin</p>
              <p className="text-[11px] text-slate-400 truncate">admin@muveqr.app</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}
