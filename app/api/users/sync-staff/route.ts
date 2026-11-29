import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { INITIAL_USERS, DEMO_USER_PASSWORDS } from '@/lib/demo-store'

export async function POST() {
  try {
    const staffUsers = INITIAL_USERS.filter((u) => u.id.startsWith('usr_emp_'))

    const isSupabaseConfigured =
      !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('your-project-id')

    if (!isSupabaseConfigured) {
      return NextResponse.json({
        success: true,
        created: 0,
        skipped: staffUsers.length,
        message: 'Demo mode already includes all 10 staff users.',
      })
    }

    const { data: existing, error: fetchErr } = await (supabaseAdmin as any)
      .from('users')
      .select('id, email, phone')

    if (fetchErr) throw fetchErr

    const existingEmails = new Set(
      (existing || []).map((u: any) => (u.email || '').toLowerCase()).filter(Boolean)
    )
    const existingPhones = new Set(
      (existing || [])
        .map((u: any) => (u.phone || '').replace(/[^0-9]/g, ''))
        .filter(Boolean)
    )

    let created = 0
    let skipped = 0
    const createdUsers: any[] = []
    const errors: string[] = []

    for (const u of staffUsers) {
      const emailLower = u.email.toLowerCase()
      const phoneDigits = (u.phone || '').replace(/[^0-9]/g, '')

      if (existingEmails.has(emailLower) || (phoneDigits && existingPhones.has(phoneDigits))) {
        skipped++
        continue
      }

      const empPassword = DEMO_USER_PASSWORDS[u.id] || 'User@123456'

      const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: u.email,
        password: empPassword,
        email_confirm: true,
        user_metadata: { full_name: u.full_name, role: u.role },
      })

      if (!authErr && authUser?.user?.id) {
        const { data: updatedUser, error: updateErr } = await (supabaseAdmin as any)
          .from('users')
          .update({
            full_name: u.full_name,
            phone: u.phone || null,
            role: u.role,
            status: u.status,
          })
          .eq('id', authUser.user.id)
          .select()
          .single()

        if (updateErr) {
          errors.push(`${u.full_name}: ${updateErr.message}`)
        } else {
          created++
          createdUsers.push(updatedUser)
        }
      } else {
        // Fallback: insert directly into public.users when Auth rejects short Emp ID passwords
        const { data: insertedUser, error: insertErr } = await (supabaseAdmin as any)
          .from('users')
          .insert({
            id: crypto.randomUUID(),
            full_name: u.full_name,
            email: u.email,
            phone: u.phone || null,
            role: u.role,
            status: u.status,
          })
          .select()
          .single()

        if (insertErr) {
          errors.push(`${u.full_name}: ${insertErr.message}`)
        } else {
          created++
          createdUsers.push(insertedUser)
        }
      }
    }

    return NextResponse.json({
      success: errors.length === 0 || created > 0,
      created,
      skipped,
      users: createdUsers,
      errors: errors.length > 0 ? errors : undefined,
      message: `Uploaded ${created} staff users (${skipped} already existed).`,
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 })
  }
}
