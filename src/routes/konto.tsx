import { Link, Outlet, createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router'
import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { Logowanie } from '../components/konto/Logowanie'
import { site } from '../config/site'
import { kontoClient } from '../lib/konto'
import { KontoContext, SURVEY_SKIP_KEY, pracownicyPreview, type Company, type MemberRole, type SurveyRow } from '../lib/konto-ctx'
import { EMPTY_SURVEY } from '../data/survey'
import { pageHead } from '../lib/seo'

// Panel klienta "Moje zakupy" (regulamin §2 i §6): uklad z zakladkami jako osobnymi adresami
// (/konto, /konto/firma, /konto/pracownicy, /konto/zamowienia, /konto/dokumenty) i ankieta (/konto/ankieta).
// Konto powstaje automatycznie po zakupie (src/server/entitlements.ts); firma jest osobnym bytem (companies).
export const Route = createFileRoute('/konto')({
  head: () =>
    pageHead({ title: 'Moje zakupy – Safety First', description: 'Konto klienta sklepu Safety First.', path: '/konto', noindex: true }),
  component: Konto,
})

type Stan = { kind: 'loading' } | { kind: 'guest'; info?: string } | { kind: 'user'; session: Session }

function Konto() {
  const [stan, setStan] = useState<Stan>({ kind: 'loading' })

  useEffect(() => {
    const supabase = kontoClient()
    const params = new URLSearchParams(window.location.search)
    const tokenHash = params.get('token_hash')
    async function start() {
      if (tokenHash) {
        // Link z maila: jednorazowy token, potem usuwamy go z adresu.
        window.history.replaceState(null, '', window.location.pathname)
        const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })
        if (error || !data.session) return setStan({ kind: 'guest', info: 'Link logowania wygasł albo został już użyty. Wyślij nowy.' })
        return setStan({ kind: 'user', session: data.session })
      }
      const { data } = await supabase.auth.getSession()
      setStan(data.session ? { kind: 'user', session: data.session } : { kind: 'guest' })
    }
    start()
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') setStan({ kind: 'guest' })
      if (event === 'SIGNED_IN' && session) setStan({ kind: 'user', session })
      if (event === 'TOKEN_REFRESHED' && session) setStan({ kind: 'user', session })
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <main className="kontener max-w-5xl py-16 md:py-20">
      <h1>Moje zakupy</h1>
      {stan.kind === 'loading' && <p className="mt-6">Ładowanie…</p>}
      {stan.kind === 'guest' && <Logowanie info={stan.info} />}
      {stan.kind === 'user' && <Panel session={stan.session} />}
    </main>
  )
}

const zakladki = (pracownicy: boolean) =>
  [
    { to: '/konto', label: 'Przegląd', exact: true },
    { to: '/konto/firma', label: 'Firma i konto' },
    ...(pracownicy ? [{ to: '/konto/pracownicy', label: 'Pracownicy' }] : []),
    { to: '/konto/zamowienia', label: 'Zamówienia i faktury' },
    { to: '/konto/dokumenty', label: 'Dokumenty kupione' },
  ] as const

function Panel({ session }: { session: Session }) {
  const [company, setCompany] = useState<Company | null>(null)
  const [survey, setSurvey] = useState<SurveyRow | null>(null)
  const [role, setRole] = useState<MemberRole>('owner')
  const [departments, setDepartments] = useState<string[] | null>(null)
  const [ready, setReady] = useState(false)
  const pracownicy = site.panel.pracownicy || pracownicyPreview()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const reload = useCallback(async () => {
    const supabase = kontoClient()
    const { data: profile } = await supabase.from('profiles').select('company_id').eq('id', session.user.id).maybeSingle()
    const companyId = (profile as { company_id: string | null } | null)?.company_id
    if (!companyId) {
      setCompany(null)
      setSurvey(null)
      setReady(true)
      return
    }
    const [c, s, m] = await Promise.all([
      supabase.from('companies').select('id,name,nip,address_street,address_postcode,address_city,phone').eq('id', companyId).maybeSingle(),
      supabase
        .from('company_surveys')
        .select('industry_id,employee_band,positions,hazards,has_external_bhp,last_risk_assessment,locations,notes,marketing_consent,completed_at')
        .eq('company_id', companyId)
        .maybeSingle(),
      supabase.from('company_members').select('role,departments').eq('company_id', companyId).eq('user_id', session.user.id).maybeSingle(),
    ])
    const member = m.data as { role: MemberRole; departments: string[] | null } | null
    setRole(member?.role ?? 'owner')
    setDepartments(member?.departments ?? null)
    setCompany((c.data as Company | null) ?? null)
    const row = s.data as (Omit<SurveyRow, 'industry_id' | 'last_risk_assessment' | 'notes'> & {
      industry_id: string | null
      last_risk_assessment: string | null
      notes: string | null
    }) | null
    setSurvey(
      row
        ? {
            ...EMPTY_SURVEY,
            ...row,
            industry_id: row.industry_id ?? '',
            last_risk_assessment: row.last_risk_assessment ?? '',
            notes: row.notes ?? '',
          }
        : null,
    )
    setReady(true)
  }, [session.user.id])

  useEffect(() => {
    reload()
  }, [reload])

  // Pierwsze wejscie na strone glowna panelu bez ankiety: pokazujemy ankiete (mozna ja pominac).
  useEffect(() => {
    if (!ready || !company || role !== 'owner' || pathname !== '/konto') return
    if (survey?.completed_at) return
    let skipped = false
    try {
      skipped = sessionStorage.getItem(SURVEY_SKIP_KEY) === '1'
    } catch {
      skipped = false
    }
    if (!skipped) navigate({ to: '/konto/ankieta', replace: true })
  }, [ready, company, role, pathname, survey, navigate])

  const ankietaGotowa = Boolean(survey?.completed_at)

  return (
    <KontoContext.Provider value={{ session, role, departments, company, survey, reload }}>
      <div className="mt-6 grid gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-tusz-2">
            Zalogowano jako <strong className="text-tusz">{session.user.email}</strong>
            {company?.name ? <> · {company.name}</> : null}
          </p>
          <button type="button" className="btn btn-obrys" onClick={() => kontoClient().auth.signOut()}>Wyloguj</button>
        </div>

        <nav aria-label="Zakładki panelu" className="flex flex-wrap gap-2 border-b border-linia pb-3">
          {zakladki(pracownicy).map((z) => (
            <Link
              key={z.to}
              to={z.to}
              activeOptions={{ exact: 'exact' in z && z.exact }}
              className="rounded-full px-4 py-2 text-sm font-semibold text-tusz-2 hover:bg-mgla"
              activeProps={{ className: 'rounded-full bg-tusz px-4 py-2 text-sm font-semibold text-white' }}
            >
              {z.label}
            </Link>
          ))}
        </nav>

        {ready && company && role === 'owner' && !ankietaGotowa && pathname !== '/konto/ankieta' && (
          <aside className="panel flex flex-wrap items-center justify-between gap-4 border-l-4 border-tasma p-5 sm:p-6" aria-label="Ankieta firmy">
            <p className="max-w-2xl text-sm">
              <strong>Uzupełnij ankietę firmy (około 3 minut).</strong> Dzięki niej dopasujemy dokumenty do Twoich stanowisk
              i zagrożeń oraz pokażemy orientacyjną cenę abonamentu BHP dla Twojej firmy.
            </p>
            <Link to="/konto/ankieta" className="btn btn-zielony">Wypełnij ankietę</Link>
          </aside>
        )}

        {ready ? <Outlet /> : <p>Ładowanie…</p>}

        <p className="text-sm text-tusz-2">
          Usunięcie Konta: napisz na {site.emails.main}. Przed usunięciem pobierz zakupione pliki (§2 ust. 4{' '}
          <Link to="/regulamin" className="link">Regulaminu</Link>).
        </p>
      </div>
    </KontoContext.Provider>
  )
}
