import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { site } from '../config/site'
import { HAZARDS, EMPTY_SURVEY, POSITION_PRESETS, RISK_ASSESSMENT_OPTIONS, SURVEY_BANDS, SURVEY_INDUSTRIES, type SurveyAnswers } from '../data/survey'
import { kontoClient } from '../lib/konto'
import { SURVEY_SKIP_KEY, useKonto } from '../lib/konto-ctx'
import { notifySurveyCompleted } from '../server/survey'

// Ankieta firmy (po pierwszym logowaniu; mozna ja pominac). Odpowiedzi dopasowuja polecane dokumenty i pokazuja
// orientacyjna cene abonamentu (src/data/recommendations.ts). Wypelniona ankieta tworzy wpis w company_leads
// (lista w /admin) i wysyla powiadomienie na biuro@ (src/server/survey.ts).
export const Route = createFileRoute('/konto/ankieta')({ component: Ankieta })

function Ankieta() {
  const { role: rola, company } = useKonto()
  // Konta bez firmy (np. administratora serwisu) nie maja czego zapisywac: wczesniej przycisk nic nie robil.
  if (!company)
    return (
      <section className="panel p-6 sm:p-8">
        <h2 className="text-2xl">Ankieta firmy</h2>
        <p className="mt-3">Ankieta dotyczy kont klientów z przypisaną firmą. To konto nie ma firmy (np. konto administratora serwisu), więc nie ma czego zapisać.</p>
        <Link to="/konto" className="btn btn-obrys mt-5">Wróć do panelu</Link>
      </section>
    )
  if (rola !== 'owner') return <section className="panel p-6 sm:p-8"><h2 className="text-2xl">Ankieta firmy</h2><p className="mt-3">Ankietę wypełnia właściciel konta.</p></section>
  return <AnkietaForm />
}

function AnkietaForm() {
  const { company, survey, reload, session } = useKonto()
  const navigate = useNavigate()
  const [a, setA] = useState<SurveyAnswers>(survey ? { ...survey } : EMPTY_SURVEY)
  const [inne, setInne] = useState('')
  const [firma, setFirma] = useState({ name: '', nip: '', street: '', postcode: '', city: '', phone: '' })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)

  // Komunikat bledu jest przy przycisku na dole dlugiego formularza: przewijamy do niego, zeby go nie przeoczyc.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [error])

  useEffect(() => {
    if (survey) {
      setA({ ...survey })
      setInne(survey.positions.filter((p) => !POSITION_PRESETS.includes(p)).join(', '))
    }
  }, [survey])

  useEffect(() => {
    if (company)
      setFirma({
        name: company.name ?? '',
        nip: company.nip ?? '',
        street: company.address_street ?? '',
        postcode: company.address_postcode ?? '',
        city: company.address_city ?? '',
        phone: company.phone ?? '',
      })
  }, [company])

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  function pomin() {
    try {
      sessionStorage.setItem(SURVEY_SKIP_KEY, '1')
    } catch {
      /* brak sessionStorage: ankieta pojawi sie przy nastepnym wejsciu */
    }
    navigate({ to: '/konto' })
  }

  async function zapisz(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!company) return setError('To konto nie ma przypisanej firmy, więc nie można zapisać ankiety.')
    setError(null)
    if (!a.industry_id) return setError('Wybierz branżę.')
    if (a.employee_band === null) return setError('Wybierz liczbę pracowników.')
    const nip = firma.nip.replace(/^PL/i, '').replace(/\D/g, '')
    if (nip && nip.length !== 10) return setError('NIP: 10 cyfr.')
    setSaving(true)
    const t = (v: string) => v.trim() || null
    const supabase = kontoClient()
    const pierwsze = !survey?.completed_at
    const { error: e1 } = await supabase
      .from('companies')
      .update({ name: t(firma.name), nip: nip || null, address_street: t(firma.street), address_postcode: t(firma.postcode), address_city: t(firma.city), phone: t(firma.phone) })
      .eq('id', company.id)
    if (e1) {
      setSaving(false)
      return setError('Nie udało się zapisać danych firmy.')
    }
    const custom = inne.split(',').map((x) => x.trim()).filter(Boolean)
    const positions = [...a.positions.filter((p) => POSITION_PRESETS.includes(p)), ...custom].slice(0, 40)
    const now = new Date().toISOString()
    const { error: e2 } = await supabase.from('company_surveys').upsert(
      {
        company_id: company.id,
        industry_id: a.industry_id,
        employee_band: a.employee_band,
        positions,
        hazards: a.hazards,
        has_external_bhp: a.has_external_bhp,
        last_risk_assessment: a.last_risk_assessment || null,
        locations: a.locations,
        notes: a.notes.trim() || null,
        marketing_consent: a.marketing_consent,
        marketing_consent_at: a.marketing_consent ? (survey?.marketing_consent ? undefined : now) : null,
        completed_at: survey?.completed_at ?? now,
      },
      { onConflict: 'company_id' },
    )
    if (e2) {
      setSaving(false)
      return setError('Nie udało się zapisać ankiety. Spróbuj ponownie.')
    }
    await reload()
    if (pierwsze) {
      const { data } = await supabase.auth.getSession()
      notifySurveyCompleted({ data: { accessToken: data.session?.access_token ?? '' } }).catch(() => undefined)
    }
    setSaving(false)
    navigate({ to: '/konto' })
  }

  const gotowa = Boolean(survey?.completed_at)

  return (
    <form className="grid gap-8" onSubmit={zapisz} noValidate>
      <section className="panel p-6 sm:p-8" aria-labelledby="ank-h">
        <h2 id="ank-h" className="text-2xl">{gotowa ? 'Ankieta firmy' : 'Ankieta firmy: 3 minuty, które oszczędzą Ci czas'}</h2>
        <p className="mt-2 max-w-3xl text-tusz-2">Co dzięki niej zyskujesz:</p>
        <ul className="mt-2 grid max-w-3xl list-disc gap-1 pl-5 text-sm">
          <li><strong>Dokumenty dopasowane do Twojej firmy:</strong> wskażemy te, które dotyczą Twoich stanowisk i zagrożeń, bez przeglądania całego katalogu.</li>
          <li><strong>Orientacyjna cena abonamentu BHP:</strong> od razu zobaczysz stawkę dla swojej branży i wielkości firmy.</li>
          <li><strong>Mniej wpisywania:</strong> dane firmy i stanowiska zapiszemy raz, a w kolejnych funkcjach panelu (spersonalizowane dokumenty, rejestr szkoleń, przypomnienia o terminach) wykorzystamy je automatycznie.</li>
        </ul>
        {!gotowa && <p className="mt-3 text-sm text-tusz-2">Możesz pominąć ankietę i wrócić do niej w każdej chwili. Pobieranie zakupionych dokumentów nie zależy od ankiety.</p>}
      </section>

      <fieldset className="panel grid gap-4 p-6 sm:p-8 md:grid-cols-2">
        <legend className="px-1 text-xl font-semibold">1. Dane firmy i do faktury</legend>
        <p className="text-sm text-tusz-2 md:col-span-2">Wypełniliśmy je z Twojego zamówienia. Sprawdź i popraw, jeśli trzeba.</p>
        <Pole id="f-name" label="Nazwa firmy" value={firma.name} onChange={(v) => setFirma({ ...firma, name: v })} wide />
        <Pole id="f-nip" label="NIP" value={firma.nip} onChange={(v) => setFirma({ ...firma, nip: v })} />
        <Pole id="f-phone" label="Telefon" value={firma.phone} onChange={(v) => setFirma({ ...firma, phone: v })} />
        <Pole id="f-street" label="Ulica i numer" value={firma.street} onChange={(v) => setFirma({ ...firma, street: v })} wide />
        <Pole id="f-post" label="Kod pocztowy" value={firma.postcode} onChange={(v) => setFirma({ ...firma, postcode: v })} />
        <Pole id="f-city" label="Miejscowość" value={firma.city} onChange={(v) => setFirma({ ...firma, city: v })} />
      </fieldset>

      <fieldset className="panel grid gap-4 p-6 sm:p-8 md:grid-cols-2">
        <legend className="px-1 text-xl font-semibold">2. Czym zajmuje się firma</legend>
        <div>
          <label htmlFor="a-branza" className="block text-sm font-semibold">Branża *</label>
          <select id="a-branza" className="pole mt-1 w-full" value={a.industry_id} onChange={(e) => setA({ ...a, industry_id: e.target.value })}>
            <option value="">Wybierz</option>
            {SURVEY_INDUSTRIES.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="a-band" className="block text-sm font-semibold">Liczba pracowników (z zatrudnionymi na umowach cywilnoprawnych) *</label>
          <select id="a-band" className="pole mt-1 w-full" value={a.employee_band ?? ''} onChange={(e) => setA({ ...a, employee_band: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Wybierz</option>
            {SURVEY_BANDS.map((b, i) => <option key={b} value={i}>{b}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="a-loc" className="block text-sm font-semibold">Liczba lokalizacji (biur, zakładów, budów)</label>
          <input id="a-loc" type="number" min={1} max={99} className="pole mt-1 w-full" value={a.locations ?? ''} onChange={(e) => setA({ ...a, locations: e.target.value === '' ? null : Math.min(99, Math.max(1, Number(e.target.value))) })} />
        </div>
      </fieldset>

      <fieldset className="panel p-6 sm:p-8">
        <legend className="px-1 text-xl font-semibold">3. Stanowiska pracy</legend>
        <p className="mt-1 text-sm text-tusz-2">Zaznacz stanowiska, które występują w firmie.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {POSITION_PRESETS.map((p) => (
            <label key={p} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={a.positions.includes(p)} onChange={() => setA({ ...a, positions: toggle(a.positions, p) })} />
              {p}
            </label>
          ))}
        </div>
        <label htmlFor="a-inne" className="mt-4 block text-sm font-semibold">Inne stanowiska (oddziel przecinkami)</label>
        <input id="a-inne" className="pole mt-1 w-full" value={inne} onChange={(e) => setInne(e.target.value)} />
      </fieldset>

      <fieldset className="panel p-6 sm:p-8">
        <legend className="px-1 text-xl font-semibold">4. Zagrożenia i szczególne sytuacje</legend>
        <p className="mt-1 text-sm text-tusz-2">Zaznacz to, co dotyczy Twojej firmy. Pomoże to wskazać odpowiednie dokumenty.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {HAZARDS.map((h) => (
            <label key={h.id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={a.hazards.includes(h.id)} onChange={() => setA({ ...a, hazards: toggle(a.hazards, h.id) })} />
              <span><strong>{h.label}</strong><span className="block text-tusz-2">{h.hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="panel grid gap-6 p-6 sm:p-8 md:grid-cols-2">
        <legend className="px-1 text-xl font-semibold">5. Stan obecny</legend>
        <div>
          <p className="text-sm font-semibold">Czy firma ma obecnie zewnętrzną obsługę BHP?</p>
          <div className="mt-2 flex gap-6 text-sm">
            {[{ v: true, l: 'Tak' }, { v: false, l: 'Nie' }].map((o) => (
              <label key={o.l} className="flex items-center gap-2"><input type="radio" name="bhp" checked={a.has_external_bhp === o.v} onChange={() => setA({ ...a, has_external_bhp: o.v })} />{o.l}</label>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold">Czy firma ma aktualną ocenę ryzyka zawodowego?</p>
          <div className="mt-2 grid gap-2 text-sm">
            {RISK_ASSESSMENT_OPTIONS.map((o) => (
              <label key={o.id} className="flex items-center gap-2"><input type="radio" name="ryzyko" checked={a.last_risk_assessment === o.id} onChange={() => setA({ ...a, last_risk_assessment: o.id })} />{o.label}</label>
            ))}
          </div>
        </div>
        <div className="md:col-span-2">
          <label htmlFor="a-uwagi" className="block text-sm font-semibold">Dodatkowe informacje (opcjonalnie)</label>
          <textarea id="a-uwagi" rows={3} maxLength={1000} className="pole mt-1 w-full" value={a.notes} onChange={(e) => setA({ ...a, notes: e.target.value })} />
        </div>
      </fieldset>

      <section className="panel grid gap-3 p-6 sm:p-8">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={a.marketing_consent} onChange={(e) => setA({ ...a, marketing_consent: e.target.checked })} />
          <span>
            Chcę otrzymać propozycję abonamentu i informacje o ofercie Safety First (e-mail lub telefon). Zgoda jest dobrowolna i można ją wycofać w każdej chwili.
          </span>
        </label>
        <p className="text-xs text-tusz-2">
          Odpowiedzi z ankiety wykorzystujemy do dopasowania dokumentów i oferty. Administratorem danych jest {site.company.name} (Safety First).
          Szczegóły: <Link to="/polityka-prywatnosci" className="link">Polityka prywatności</Link>.
        </p>
      </section>

      {error && <p ref={errorRef} tabIndex={-1} role="alert" className="font-semibold text-blad">{error}</p>}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn btn-zielony" disabled={saving}>{saving ? 'Zapisuję…' : gotowa ? 'Zapisz zmiany' : 'Zapisz ankietę'}</button>
        {!gotowa && <button type="button" className="btn btn-obrys" onClick={pomin}>Pomiń na razie</button>}
        {gotowa && <Link to="/konto" className="btn btn-obrys">Wróć do przeglądu</Link>}
      </div>
      <p className="sr-only">Konto: {session.user.email}</p>
    </form>
  )
}

function Pole({ id, label, value, onChange, wide }: { id: string; label: string; value: string; onChange: (v: string) => void; wide?: boolean }) {
  return (
    <div className={wide ? 'md:col-span-2' : ''}>
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      <input id={id} className="pole mt-1 w-full" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}
