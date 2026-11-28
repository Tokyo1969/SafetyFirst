import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { subscriptionOffer } from '../data/recommendations'
import { HAZARDS, RISK_ASSESSMENT_OPTIONS, SURVEY_BANDS, SURVEY_INDUSTRIES, type SurveyAnswers } from '../data/survey'
import { adminClient, dbError, formatDate } from '../lib/admin'

// Klienci z ankieta (company_surveys) i status kontaktu handlowego (company_leads): lista dla Natalii.
export const Route = createFileRoute('/admin/klienci')({ component: Klienci })

const STATUSY: Record<string, string> = {
  new: 'Nowy',
  contacted: 'Skontaktowano się',
  offer_sent: 'Wysłano ofertę',
  won: 'Umowa',
  lost: 'Rezygnacja',
  no_interest: 'Brak zainteresowania',
}

type Wiersz = {
  company_id: string
  status: string
  note: string | null
  created_at?: string
  companies: { name: string | null; nip: string | null; phone: string | null; address_city: string | null } | null
  survey: (SurveyAnswers & { completed_at: string | null }) | null
}

function Klienci() {
  const [wiersze, setWiersze] = useState<Wiersz[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filtr, setFiltr] = useState('')

  const wczytaj = useCallback(async () => {
    const supabase = adminClient()
    const { data, error: e } = await supabase
      .from('company_leads')
      .select('company_id,status,note,companies(name,nip,phone,address_city)')
      .order('updated_at', { ascending: false })
    if (e) return setError(dbError(e))
    const leads = (data ?? []) as unknown as Omit<Wiersz, 'survey'>[]
    const { data: surveys } = await supabase
      .from('company_surveys')
      .select('company_id,industry_id,employee_band,positions,hazards,has_external_bhp,last_risk_assessment,locations,notes,marketing_consent,completed_at')
      .in('company_id', leads.map((l) => l.company_id))
    const map = new Map((surveys ?? []).map((s) => [(s as { company_id: string }).company_id, s]))
    setWiersze(leads.map((l) => ({ ...l, survey: (map.get(l.company_id) as Wiersz['survey']) ?? null })))
  }, [])

  useEffect(() => {
    wczytaj()
  }, [wczytaj])

  async function zapisz(id: string, patch: { status?: string; note?: string | null }) {
    const { error: e } = await adminClient().from('company_leads').update(patch).eq('company_id', id)
    if (e) return setError(dbError(e))
    await wczytaj()
  }

  const lista = (wiersze ?? []).filter((w) => !filtr || w.status === filtr)

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl">Klienci</h1>
        <div>
          <label htmlFor="kl-status" className="block text-sm font-semibold">Status</label>
          <select id="kl-status" className="pole mt-1" value={filtr} onChange={(e) => setFiltr(e.target.value)}>
            <option value="">Wszyscy</option>
            {Object.entries(STATUSY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      {error && <p role="alert" className="font-semibold text-blad">{error}</p>}
      {!wiersze && !error && <p>Ładowanie…</p>}
      {wiersze && lista.length === 0 && <p>Brak klientów z wypełnioną ankietą.</p>}
      <ul className="grid gap-4">
        {lista.map((w) => {
          const s = w.survey
          const oferta = s ? subscriptionOffer(s) : null
          return (
            <li key={w.company_id} className="panel grid gap-3 p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl">{w.companies?.name ?? 'Bez nazwy'}</h2>
                  <p className="text-sm text-tusz-2">
                    NIP {w.companies?.nip ?? '-'} · {w.companies?.address_city ?? '-'} · {w.companies?.phone ?? 'brak telefonu'}
                    {s?.completed_at ? ` · ankieta ${formatDate(s.completed_at)}` : ''}
                  </p>
                </div>
                <select aria-label="Status kontaktu" className="pole" value={w.status} onChange={(e) => zapisz(w.company_id, { status: e.target.value })}>
                  {Object.entries(STATUSY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              {s && (
                <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
                  <div><dt className="inline font-semibold">Branża: </dt><dd className="inline">{SURVEY_INDUSTRIES.find((i) => i.id === s.industry_id)?.name ?? '-'}</dd></div>
                  <div><dt className="inline font-semibold">Pracownicy: </dt><dd className="inline">{s.employee_band === null ? '-' : SURVEY_BANDS[s.employee_band]}</dd></div>
                  <div><dt className="inline font-semibold">Abonament: </dt><dd className="inline">{!oferta ? '-' : oferta.kind === 'price' ? `od ${oferta.priceNet} zł netto/mies.` : oferta.label}</dd></div>
                  <div><dt className="inline font-semibold">Zgoda na kontakt: </dt><dd className="inline">{s.marketing_consent ? 'tak' : 'nie'}</dd></div>
                  <div><dt className="inline font-semibold">Ocena ryzyka: </dt><dd className="inline">{RISK_ASSESSMENT_OPTIONS.find((o) => o.id === s.last_risk_assessment)?.label ?? '-'}</dd></div>
                  <div><dt className="inline font-semibold">Obsługa BHP: </dt><dd className="inline">{s.has_external_bhp === null ? '-' : s.has_external_bhp ? 'zewnętrzna' : 'brak'}</dd></div>
                  <div className="sm:col-span-2"><dt className="inline font-semibold">Stanowiska: </dt><dd className="inline">{s.positions.join(', ') || '-'}</dd></div>
                  <div className="sm:col-span-2"><dt className="inline font-semibold">Zagrożenia: </dt><dd className="inline">{s.hazards.map((h) => HAZARDS.find((x) => x.id === h)?.label ?? h).join(', ') || '-'}</dd></div>
                  {s.notes && <div className="sm:col-span-2"><dt className="inline font-semibold">Uwagi klienta: </dt><dd className="inline">{s.notes}</dd></div>}
                </dl>
              )}
              <NotatkaKlienta value={w.note ?? ''} onSave={(note) => zapisz(w.company_id, { note: note.trim() || null })} />
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function NotatkaKlienta({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value)
  return (
    <div>
      <label className="block text-sm font-semibold">Notatka wewnętrzna</label>
      <textarea rows={2} className="pole mt-1 w-full" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
    </div>
  )
}
