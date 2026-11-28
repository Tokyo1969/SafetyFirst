import { createServerFn } from '@tanstack/react-start'
import { site } from '../config/site'
import { findOrCreateUser, loginTokenHash, userFromToken } from './auth-admin'
import { escapeHtml, layout, mailerConfigured, sendMail } from './mailer'
import { adminConfigured, adminRest } from './supabase-admin'

// Uzytkownicy podrzedni firmy (panel klienta, etap 3a). Tylko wlasciciel (role = owner w company_members) zaprasza,
// zmienia zakres i usuwa. Zaproszony dostaje konto bez wlasnej firmy i od razu wchodzi do firmy zapraszajacego
// (roles: manager = edytuje pracownikow i szkolenia w swoich dzialach, viewer = tylko odczyt). Dane widzi wg RLS.
export type Role = 'manager' | 'viewer'
export type Member = { user_id: string; email: string; role: 'owner' | Role; departments: string[] | null; self: boolean }
export type MemberResult<T = object> = ({ ok: true } & T) | { ok: false; error: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

async function ownerCompany(accessToken: string): Promise<{ userId: string; email: string; companyId: string } | null> {
  if (!adminConfigured()) return null
  const user = await userFromToken(typeof accessToken === 'string' ? accessToken : '')
  if (!user) return null
  const rows = (await (await adminRest(`company_members?select=company_id&user_id=eq.${user.id}&role=eq.owner`)).json()) as { company_id: string }[]
  const profile = ((await (await adminRest(`profiles?select=company_id&id=eq.${user.id}`)).json()) as { company_id: string | null }[])[0]
  const companyId = rows.find((r) => r.company_id === profile?.company_id)?.company_id
  return companyId ? { userId: user.id, email: user.email, companyId } : null
}

const cleanDepartments = (v: unknown): string[] | null => {
  if (!Array.isArray(v)) return null
  const list = [...new Set(v.map((x) => String(x).trim().slice(0, 80)).filter(Boolean))].slice(0, 30)
  return list.length ? list : null
}

export const listMembers = createServerFn({ method: 'POST' })
  .inputValidator((data: { accessToken: string }) => data)
  .handler(async ({ data }): Promise<MemberResult<{ members: Member[] }>> => {
    const owner = await ownerCompany(data.accessToken)
    if (!owner) return { ok: false, error: 'forbidden' }
    const rows = (await (await adminRest(`company_members?select=user_id,role,departments&company_id=eq.${owner.companyId}&order=created_at`)).json()) as {
      user_id: string
      role: Member['role']
      departments: string[] | null
    }[]
    const ids = rows.map((r) => r.user_id).join(',')
    const profiles = (await (await adminRest(`profiles?select=id,email&id=in.(${ids})`)).json()) as { id: string; email: string | null }[]
    const members = rows.map((r) => ({
      user_id: r.user_id,
      email: profiles.find((p) => p.id === r.user_id)?.email ?? '',
      role: r.role,
      departments: r.departments,
      self: r.user_id === owner.userId,
    }))
    return { ok: true, members }
  })

export const inviteMember = createServerFn({ method: 'POST' })
  .inputValidator((data: { accessToken: string; email: string; role: Role; departments: string[] }) => data)
  .handler(async ({ data }): Promise<MemberResult> => {
    try {
      const owner = await ownerCompany(data.accessToken)
      if (!owner) return { ok: false, error: 'forbidden' }
      if (!mailerConfigured()) return { ok: false, error: 'not_configured' }
      const email = typeof data.email === 'string' ? data.email.trim().toLowerCase().slice(0, 200) : ''
      if (!EMAIL.test(email)) return { ok: false, error: 'invalid' }
      if (data.role !== 'manager' && data.role !== 'viewer') return { ok: false, error: 'invalid' }
      // Adres z istniejacym kontem (np. wlasna firma, zakupy) nie jest przenoszony do cudzej firmy.
      const exists = (await (await adminRest(`profiles?select=id&email=eq.${encodeURIComponent(email)}&limit=1`)).json()) as unknown[]
      if (exists.length) return { ok: false, error: 'exists' }

      const userId = await findOrCreateUser(email)
      if (!userId) return { ok: false, error: 'failed' }
      const profile = ((await (await adminRest(`profiles?select=company_id&id=eq.${userId}`)).json()) as { company_id: string | null }[])[0]
      const ownCompany = profile?.company_id
      await adminRest(`profiles?id=eq.${userId}`, { method: 'PATCH', prefer: 'return=minimal', body: { company_id: owner.companyId } })
      if (ownCompany && ownCompany !== owner.companyId) await adminRest(`companies?id=eq.${ownCompany}`, { method: 'DELETE', prefer: 'return=minimal' })
      await adminRest('company_members?on_conflict=company_id,user_id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: { company_id: owner.companyId, user_id: userId, role: data.role, departments: cleanDepartments(data.departments), invited_by: owner.userId },
      })

      const company = ((await (await adminRest(`companies?select=name&id=eq.${owner.companyId}`)).json()) as { name: string | null }[])[0]
      const token = await loginTokenHash(email)
      if (!token) return { ok: false, error: 'failed' }
      const link = `https://${site.domain}/konto?token_hash=${encodeURIComponent(token)}`
      const { html, text } = layout([
        'Dzień dobry,',
        `${escapeHtml(owner.email)} dał(a) Ci dostęp do panelu „Moje zakupy” firmy ${escapeHtml(company?.name ?? '')} (${data.role === 'manager' ? 'zarządzanie pracownikami i szkoleniami' : 'podgląd'}). Zaloguj się tym linkiem, jest jednorazowy i wygasa po godzinie:`,
        `<a href="${link}">${link}</a>`,
        'Później możesz ustawić hasło w zakładce „Firma i konto”.',
        `Pozdrawiamy<br>${escapeHtml(site.brand)}`,
      ])
      const sent = await sendMail({ to: email, subject: `Dostęp do panelu firmy – ${site.brand}`, html, text })
      return sent ? { ok: true } : { ok: false, error: 'mail' }
    } catch (error) {
      console.error('members: zaproszenie nieudane', error)
      return { ok: false, error: 'failed' }
    }
  })

export const updateMember = createServerFn({ method: 'POST' })
  .inputValidator((data: { accessToken: string; userId: string; role: Role; departments: string[] }) => data)
  .handler(async ({ data }): Promise<MemberResult> => {
    const owner = await ownerCompany(data.accessToken)
    if (!owner || data.userId === owner.userId || !/^[0-9a-f-]{36}$/i.test(data.userId)) return { ok: false, error: 'forbidden' }
    if (data.role !== 'manager' && data.role !== 'viewer') return { ok: false, error: 'invalid' }
    const res = await adminRest(`company_members?company_id=eq.${owner.companyId}&user_id=eq.${data.userId}&role=neq.owner`, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: { role: data.role, departments: cleanDepartments(data.departments) },
    })
    return res.ok ? { ok: true } : { ok: false, error: 'failed' }
  })

export const removeMember = createServerFn({ method: 'POST' })
  .inputValidator((data: { accessToken: string; userId: string }) => data)
  .handler(async ({ data }): Promise<MemberResult> => {
    try {
      const owner = await ownerCompany(data.accessToken)
      if (!owner || data.userId === owner.userId || !/^[0-9a-f-]{36}$/i.test(data.userId)) return { ok: false, error: 'forbidden' }
      const row = (await (await adminRest(`company_members?select=role&company_id=eq.${owner.companyId}&user_id=eq.${data.userId}`)).json()) as { role: string }[]
      if (!row[0] || row[0].role === 'owner') return { ok: false, error: 'forbidden' }
      // Usuniety uzytkownik dostaje wlasna, pusta firme (kazdy klient ma firme), bez dostepu do danych tej.
      const created = (await (await adminRest('companies', { method: 'POST', prefer: 'return=representation', body: {} })).json()) as { id: string }[]
      const newId = created[0]?.id
      if (!newId) return { ok: false, error: 'failed' }
      await adminRest(`company_members?company_id=eq.${owner.companyId}&user_id=eq.${data.userId}`, { method: 'DELETE', prefer: 'return=minimal' })
      await adminRest(`profiles?id=eq.${data.userId}`, { method: 'PATCH', prefer: 'return=minimal', body: { company_id: newId } })
      await adminRest('company_members', { method: 'POST', prefer: 'return=minimal', body: { company_id: newId, user_id: data.userId, role: 'owner' } })
      return { ok: true }
    } catch (error) {
      console.error('members: usuniecie nieudane', error)
      return { ok: false, error: 'failed' }
    }
  })
