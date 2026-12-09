import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { INITIAL_TODOS, INITIAL_NOTIFICATIONS } from '@/lib/demo-store'
import { TodoRow, NotificationRow, IncidentCategory, IncidentSeverity } from '@/types/database'
import { sendPushToAllStaff } from '@/lib/web-push-sender'
import { addTodoToStore } from '@/lib/todos-store'
import { createIncident } from '@/lib/incidents-store'
import { resolveCheckpointByToken } from '@/lib/qr-lookup'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function mapIncidentCategory(rawCategory: string): IncidentCategory {
  const norm = (rawCategory || '').toLowerCase()
  if (norm === 'security') return 'security'
  if (norm === 'cleaning' || norm === 'maintenance') return 'maintenance'
  if (norm === 'fire_safety') return 'fire_safety'
  if (norm === 'medical') return 'medical'
  if (norm === 'damage') return 'damage'
  return 'other'
}

function mapIncidentSeverity(rawPriority: string): IncidentSeverity {
  const norm = (rawPriority || '').toLowerCase()
  if (norm === 'urgent' || norm === 'critical') return 'critical'
  if (norm === 'high') return 'high'
  if (norm === 'low') return 'low'
  return 'medium'
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      qrToken,
      category = 'maintenance',
      reporterName = 'Visitor',
      reporterContact = '',
      priority = 'medium',
      description = '',
      deviceInfo = '',
    } = body

    if (!qrToken) {
      return NextResponse.json({ success: false, message: 'QR token is required' }, { status: 400 })
    }

    const isSupabaseConfigured =
      !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-project-id')

    // Find QR checkpoint (supports full legacy URLs like https://muveqr.app/scan/<token>, raw tokens, UUIDs)
    const checkpoint = await resolveCheckpointByToken(qrToken)

    const locationName = checkpoint?.location_name || checkpoint?.name || 'Verified Checkpoint'
    const resolvedToken = checkpoint?.token || qrToken.trim()
    const cleanCategory = (category || 'maintenance').toUpperCase()
    const ticketId = `REQ-${Math.floor(100000 + Math.random() * 900000)}`
    const nowIso = new Date().toISOString()

    const title = `[${cleanCategory}] ${locationName}`
    const detailedDesc = [
      `Ticket: ${ticketId}`,
      `Category: ${cleanCategory}`,
      `Location: ${locationName}`,
      `Reporter: ${reporterName || 'Visitor'} ${reporterContact ? `(${reporterContact})` : ''}`,
      `Details: ${description || 'No additional details provided'}`,
      deviceInfo ? `Device: ${deviceInfo}` : null,
      `Submitted: ${new Date().toLocaleString()}`,
    ]
      .filter(Boolean)
      .join('\n')

    // 1. Persist in Incidents & Hazards store so it appears in /admin/incidents and /app/incidents
    let createdIncidentId: string | null = null
    try {
      const incident = await createIncident(
        {
          title,
          category: mapIncidentCategory(category),
          severity: mapIncidentSeverity(priority),
          location_name: locationName,
          description: `${description || 'No additional details provided'} (Ticket: ${ticketId})`,
          reported_by_id: 'public_qr_scan',
          reported_by_name: reporterName || 'Public Visitor',
          reported_by_phone: reporterContact || null,
        },
        { skipNotifications: true }
      )
      createdIncidentId = incident.id
    } catch (incErr) {
      console.warn('[PublicReport] Could not save to incidents store:', incErr)
    }

    // 2. Create Task / Todo entry (backward compatibility for alert sync)
    const newTodo: TodoRow = {
      id: `todo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      user_id: 'all', // Broadcast to all guards and admins
      user_name: reporterName || 'Public Visitor',
      user_phone: reporterContact || 'Public Scan',
      title: title,
      description: detailedDesc,
      priority: priority as any,
      status: 'pending',
      assigned_by: `Public Checkpoint Scan (${locationName})`,
      admin_reviewed: false,
      admin_notes: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    }

    // 3. Create Notification entry
    const newNotif: NotificationRow = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'alert',
      title: `🚨 Public Report: ${cleanCategory} at ${locationName}`,
      message: `${reporterName || 'Visitor'} reported: ${description || cleanCategory} (${priority.toUpperCase()})`,
      scan_id: null,
      is_read: false,
      created_at: nowIso,
    }

    if (isSupabaseConfigured) {
      try {
        const { data: notifData } = await (supabaseAdmin as any)
          .from('notifications')
          .insert({
            type: 'alert',
            title: newNotif.title,
            message: newNotif.message,
            scan_id: null,
            is_read: false,
          })
          .select()
          .maybeSingle()

        if (notifData?.id) {
          newNotif.id = notifData.id
          newTodo.id = notifData.id
        }
      } catch (e) {
        console.warn('Could not insert notification into Supabase:', e)
      }
    }

    // Persist todo to Supabase settings store
    try {
      await addTodoToStore(newTodo)
    } catch (e) {
      console.warn('Could not add todo to persistent store:', e)
    }

    // Always store in memory demo store as well
    INITIAL_TODOS.unshift(newTodo)
    INITIAL_NOTIFICATIONS.unshift(newNotif)

    // 4. Dispatch native lock-screen web push to ALL staff devices
    try {
      await sendPushToAllStaff({
        title: `🚨 [${cleanCategory}] ${locationName}`,
        body: `${reporterName || 'Visitor'} reported: ${description || cleanCategory} (${priority.toUpperCase()})`,
        url: '/app/incidents',
        tag: `muve-report-${ticketId}`,
        category: cleanCategory,
        priority: priority,
      })
    } catch (pushErr) {
      console.warn('[WebPush] Error broadcasting to staff devices:', pushErr)
    }

    return NextResponse.json({
      success: true,
      ticketId,
      incidentId: createdIncidentId,
      message: 'Report submitted successfully. Facility and security staff have been alerted.',
      checkpoint: {
        location_name: locationName,
        token: resolvedToken,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}
