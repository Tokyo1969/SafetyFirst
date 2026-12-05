import { site } from '../config/site'
import { daysUntil, dueLabel, formatDate, todayIso } from '../lib/pracownicy'
import { escapeHtml, layout, mailerConfigured, sendMail } from './mailer'
import { adminConfigured, adminRest } from './supabase-admin'

// Przypomnienia o terminach szkolen (panel klienta, etap 2). Wywoluje je pg_cron (codziennie 6:00 UTC) przez pg_net:
// POST /api/cron/przypomnienia. Endpoint jest idempotentny: training_reminders (training_id, valid_until, days) pilnuje,
// ze kazdy prog (30/14/7/3 dni) idzie raz na termin. Gdy przeoczymy dzien, wysylamy najblizszy nieprzekroczony prog.
// Jeden zbiorczy mail na firme, do wlasciciela konta (company_members.role = owner). Tylko firmy z zaakceptowana umowa powierzenia.
export const REMINDERS_PATH = '/api/cron/przypomnienia'
const THRESHOLDS = [30, 14, 7, 3]
// Do czasu wlaczenia site.panel.pracownicy przypomnienia ida tylko do firmy testowej ("NexXsite testowe").
// Dane i przebieg testu: scripts/test-przypomnien.sql. Po wlaczeniu flagi ta stala nie ma znaczenia.
const TEST_COMPANY_ID = '8478cc95-ea6e-47bc-9eb0-708f04aa881c'

type Row = {
  id: string
  company_id: string
  employee_id: string
  kind: string
  label: string | null
  completed_on: string
  valid_until: string
  employees: { first_name: string; last_name: string; ended_on: string | null } | null
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export async function handleReminders(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method' }, 405)
  if (!adminConfigured() || !mailerConfigured()) return json({ ok: false, error: 'not configured' }, 503)
  try {
    const scope = site.panel.pracownicy ? '' : `&company_id=eq.${TEST_COMPANY_ID}`
    const today = todayIso()
    const limit = new Date(Date.parse(today + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10)
    const res = await adminRest(
      `employee_trainings?select=id,company_id,employee_id,kind,label,completed_on,valid_until,employees(first_name,last_name,ended_on)&valid_until=gte.${today}&valid_until=lte.${limit}${scope}`,
    )
    const all = (await res.json()) as Row[]
    const current = all.filter((t) => t.employees && (!t.employees.ended_on || t.employees.ended_on > today))
    if (!current.length) return json({ ok: true, sent: 0 })

    // Wpis odnowiony (ten sam rodzaj i nazwa, termin dalej niz 30 dni) wylacza przypomnienie o starym.
    const empIds = [...new Set(current.map((t) => t.employee_id))].join(',')
    const renewed = (await (await adminRest(`employee_trainings?select=employee_id,kind,label&employee_id=in.(${empIds})&valid_until=gt.${limit}`)).json()) as {
      employee_id: string
      kind: string
      label: string | null
    }[]
    const renewedKeys = new Set(renewed.map((r) => `${r.employee_id}|${r.kind}|${r.label ?? ''}`))
    // Szkolenie okresowe wykonane po wstepnym wylacza przypomnienie o terminie okresowego.
    const okresowe = (await (await adminRest(`employee_trainings?select=employee_id,completed_on&kind=eq.okresowe&employee_id=in.(${empIds})`)).json()) as {
      employee_id: string
      completed_on: string
    }[]
    const active = current.filter(
      (t) =>
        !renewedKeys.has(`${t.employee_id}|${t.kind}|${t.label ?? ''}`) &&
        !(t.kind === 'wstepne' && okresowe.some((o) => o.employee_id === t.employee_id && o.completed_on >= t.completed_on)),
    )
    if (!active.length) return json({ ok: true, sent: 0 })

    const ids = active.map((t) => t.id).join(',')
    const sentRows = (await (await adminRest(`training_reminders?select=training_id,valid_until,days&training_id=in.(${ids})`)).json()) as {
      training_id: string
      valid_until: string
      days: number
    }[]
    const sent = new Set(sentRows.map((r) => `${r.training_id}|${r.valid_until}|${r.days}`))

    // Dla kazdego szkolenia: prog = najmniejszy z progow >= dni do konca; wysylamy, gdy nie byl jeszcze wyslany.
    const due = new Map<string, { t: Row; days: number; threshold: number }[]>()
    for (const t of active) {
      const days = daysUntil(t.valid_until, today)
      const threshold = [...THRESHOLDS].reverse().find((x) => days <= x)
      if (!threshold || sent.has(`${t.id}|${t.valid_until}|${threshold}`)) continue
      due.set(t.company_id, [...(due.get(t.company_id) ?? []), { t, days, threshold }])
    }

    let mails = 0
    for (const [companyId, items] of due) {
      const dpa = (await (await adminRest(`company_dpa_acceptances?select=id&company_id=eq.${companyId}&limit=1`)).json()) as unknown[]
      if (!dpa.length) continue
      const owner = (await (await adminRest(`company_members?select=user_id&company_id=eq.${companyId}&role=eq.owner&limit=1`)).json()) as { user_id: string }[]
      if (!owner[0]) continue
      const profile = (await (await adminRest(`profiles?select=email&id=eq.${owner[0].user_id}`)).json()) as { email: string | null }[]
      const to = profile[0]?.email
      if (!to) continue
      const company = ((await (await adminRest(`companies?select=name&id=eq.${companyId}`)).json()) as { name: string | null }[])[0]

      items.sort((a, b) => a.days - b.days)
      const e = escapeHtml
      const lines = items.map(
        ({ t, days }) =>
          `${e(`${t.employees!.last_name} ${t.employees!.first_name}`)}: ${e(dueLabel(t.kind))}${t.label ? ` (${e(t.label)})` : ''}, ważne do ${formatDate(t.valid_until)} (za ${days} dni)`,
      )
      const { html, text } = layout([
        '<strong>Zbliżające się terminy szkoleń i badań</strong>',
        `${e(company?.name ?? 'Twoja firma')} – w rejestrze pracowników w panelu „Moje zakupy” kończą się terminy:`,
        lines.join('<br>'),
        `Szkolenia i badania możesz odnowić u nas: napisz na ${e(site.emails.main)} albo umów konsultację na stronie. Wpis nowego terminu w panelu wyłącza kolejne przypomnienia.`,
      ])
      const ok = await sendMail({ to, subject: `Przypomnienie: ${items.length} ${subjectTail(items.length)}`, html, text })
      if (!ok) continue
      mails++
      // Zapisujemy wszystkie progi >= obecnego, zeby nie wysylac ich pozniej wstecz.
      const marks = items.flatMap(({ t, threshold }) =>
        THRESHOLDS.filter((x) => x >= threshold).map((days) => ({ training_id: t.id, valid_until: t.valid_until, days })),
      )
      await adminRest('training_reminders?on_conflict=training_id,valid_until,days', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates,return=minimal',
        body: marks,
      })
    }
    return json({ ok: true, sent: mails })
  } catch (error) {
    console.error('przypomnienia: blad', error)
    return json({ ok: false }, 500)
  }
}

// Odmiana tematu: 1 termin wygasa, 2-4 (bez 12-14) terminy wygasaja, reszta terminow wygasa.
function subjectTail(n: number): string {
  if (n === 1) return 'termin szkolenia wkrótce wygasa'
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
  return few ? 'terminy szkoleń wkrótce wygasają' : 'terminów szkoleń wkrótce wygasa'
}
