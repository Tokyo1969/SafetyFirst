import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { marked } from 'marked'
import { site } from '../config/site'
import umowa from '../content/umowa-powierzenia.md?raw'
import { kontoClient } from '../lib/konto'
import { dataPl, pracownicyPreview, useKonto } from '../lib/konto-ctx'
import {
  CATEGORIES,
  KINDS,
  addMonthsIso,
  categoryLabel,
  employeesCsv,
  formatDate,
  kindLabel,
  dueLabel,
  validLabel,
  nextDue,
  RESULTS,
  resultLabel,
  type ResultId,
  parseEmployeesCsv,
  ruleMonths,
  statusOf,
  templateCsv,
  todayIso,
  trainingsCsv,
  type CategoryId,
  type Employee,
  type ImportRow,
  type KindId,
  type Rule,
  type Training,
} from '../lib/pracownicy'

// Zakladka "Pracownicy" (etap 2): rejestr pracownikow i szkolen z przypomnieniami e-mail do opiekuna firmy.
// Dane osobowe pracownikow klienta wymagaja umowy powierzenia: zakladka jest wylaczona flaga site.panel.pracownicy,
// a po wlaczeniu odblokowuje ja akceptacja umowy w panelu (company_dpa_acceptances, wersjonowana, RLS blokuje zapis bez niej).
export const Route = createFileRoute('/konto/pracownicy')({ component: Pracownicy })

// Wersja umowy powierzenia (src/content/umowa-powierzenia.md). Nowa wersja tekstu = nowa wartosc: wlasciciel akceptuje ponownie.
const DPA_VERSION = '2026-12-04'

function UmowaTekst() {
  const html = marked.parse(umowa, { async: false, gfm: true })
  return <div className="dokument max-h-96 overflow-y-auto rounded-xl border border-linia bg-white p-5" tabIndex={0} aria-label="Tekst umowy powierzenia" dangerouslySetInnerHTML={{ __html: html }} />
}

type Dpa = { id: string; accepted_by_name: string; version: string; accepted_at: string }

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

function Pracownicy() {
  if (!site.panel.pracownicy && !pracownicyPreview()) {
    return (
      <section className="panel p-6 sm:p-8">
        <h2 className="text-2xl">Pracownicy</h2>
        <p className="mt-3">Ta zakładka będzie dostępna wkrótce.</p>
      </section>
    )
  }
  return <Rejestr />
}

function Rejestr() {
  const { company, session, role } = useKonto()
  const [dpa, setDpa] = useState<Dpa | null | undefined>(undefined)

  const wczytajDpa = useCallback(async () => {
    const { data } = await kontoClient()
      .from('company_dpa_acceptances')
      .select('id,accepted_by_name,version,accepted_at')
      .order('accepted_at', { ascending: false })
      .limit(1)
    setDpa(((data ?? [])[0] as Dpa | undefined) ?? null)
  }, [])

  useEffect(() => {
    wczytajDpa()
  }, [wczytajDpa])

  if (!company || dpa === undefined) return <p>Wczytuję…</p>
  const aktualna = dpa?.version === DPA_VERSION
  if (!aktualna && role !== 'owner')
    return (
      <section className="panel p-6 sm:p-8">
        <h2 className="text-2xl">Pracownicy</h2>
        <p className="mt-3">Rejestr pracowników uruchamia właściciel konta, akceptując umowę powierzenia danych{dpa ? ' w aktualnej wersji' : ''}. Wróć tu po jej akceptacji.</p>
      </section>
    )
  if (!aktualna) return <BramkaUmowy companyId={company.id} userId={session.user.id} onDone={wczytajDpa} />
  return <Lista companyId={company.id} dpa={dpa!} />
}

function BramkaUmowy({ companyId, userId, onDone }: { companyId: string; userId: string; onDone: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [ok, setOk] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function akceptuj(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (name.trim().length < 3) return setError('Podaj imię i nazwisko osoby akceptującej.')
    if (!ok) return setError('Zaznacz akceptację umowy powierzenia.')
    const { error } = await kontoClient()
      .from('company_dpa_acceptances')
      .insert({ company_id: companyId, accepted_by: userId, accepted_by_name: name.trim(), version: DPA_VERSION })
    if (error) return setError('Nie udało się zapisać akceptacji. Spróbuj ponownie.')
    await onDone()
  }

  return (
    <form className="panel grid gap-4 p-6 sm:p-8" onSubmit={akceptuj} aria-labelledby="dpa-h">
      <h2 id="dpa-h" className="text-2xl">Umowa powierzenia przetwarzania danych</h2>
      <p>
        Rejestr pracowników zawiera dane osobowe Twoich pracowników. Zanim go uruchomisz, potrzebujemy Twojej akceptacji umowy powierzenia
        przetwarzania danych osobowych: Ty jesteś administratorem tych danych, a my przetwarzamy je wyłącznie na Twoje polecenie, żeby
        prowadzić rejestr i wysyłać przypomnienia o terminach.
      </p>
      <p className="text-sm text-tusz-2">
        Zbieramy tylko to, co potrzebne: imię, nazwisko, stanowisko, daty zatrudnienia, szkoleń, badań lekarskich i uprawnień. Data urodzenia
        i e-mail są opcjonalne. Nie przechowujemy numerów PESEL. Przeczytaj umowę poniżej (wersja {DPA_VERSION}).
      </p>
      <UmowaTekst />
      <div>
        <label htmlFor="dpa-name" className="block text-sm font-semibold">Imię i nazwisko osoby akceptującej</label>
        <input id="dpa-name" className="pole mt-1 w-full max-w-md" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </div>
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>Akceptuję umowę powierzenia przetwarzania danych osobowych w imieniu firmy i oświadczam, że mam prawo ją zawrzeć.</span>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn btn-zielony">Akceptuję i uruchamiam rejestr</button>
        {error && <p role="alert" className="font-semibold text-blad">{error}</p>}
      </div>
    </form>
  )
}

type EmpForm = {
  id?: string
  first_name: string
  last_name: string
  position: string
  department: string
  training_category: CategoryId
  email: string
  birth_date: string
  hired_on: string
  ended_on: string
}
const EMPTY_EMP: EmpForm = {
  first_name: '',
  last_name: '',
  position: '',
  department: '',
  training_category: 'administracyjno_biurowi',
  email: '',
  birth_date: '',
  hired_on: '',
  ended_on: '',
}

function Lista({ companyId, dpa }: { companyId: string; dpa: Dpa }) {
  const { role, departments: myDepartments } = useKonto()
  const canWrite = role === 'owner' || role === 'manager'
  const [emps, setEmps] = useState<Employee[] | null>(null)
  const [trainings, setTrainings] = useState<Training[]>([])
  const [rules, setRules] = useState<Rule[]>([])
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [archive, setArchive] = useState(false)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<EmpForm | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ rows: ImportRow[]; errors: string[] } | null>(null)

  const wczytaj = useCallback(async () => {
    const s = kontoClient()
    const [e, t, r] = await Promise.all([
      s.from('employees').select('*').order('last_name'),
      s.from('employee_trainings').select('*').order('completed_on', { ascending: false }),
      s.from('training_rules').select('kind,category,months,confirmed'),
    ])
    if (e.error || t.error) return setError('Nie udało się wczytać rejestru. Odśwież stronę.')
    setEmps(e.data as Employee[])
    setTrainings(t.data as Training[])
    setRules((r.data ?? []) as Rule[])
  }, [])

  useEffect(() => {
    wczytaj()
  }, [wczytaj])

  const widoczni = useMemo(() => {
    const today = todayIso()
    const term = search.trim().toLowerCase()
    return (emps ?? []).filter((e) => {
      const ended = Boolean(e.ended_on && e.ended_on <= today)
      if (ended !== archive) return false
      return !term || `${e.first_name} ${e.last_name} ${e.position ?? ''}`.toLowerCase().includes(term)
    })
  }, [emps, archive, search])

  async function zapiszPracownika(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setError(null)
    if (!form.first_name.trim() || !form.last_name.trim()) return setError('Imię i nazwisko są wymagane.')
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) return setError('Niepoprawny adres e-mail.')
    const n = (v: string) => v.trim() || null
    if (role === 'manager' && myDepartments?.length && !myDepartments.includes(form.department.trim())) return setError(`Wybierz dział z listy swoich działów: ${myDepartments.join(', ')}.`)
    const row = {
      department: n(form.department),
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      position: n(form.position),
      training_category: form.training_category,
      email: n(form.email),
      birth_date: n(form.birth_date),
      hired_on: n(form.hired_on),
      ended_on: n(form.ended_on),
    }
    const q = kontoClient().from('employees')
    const { error } = form.id ? await q.update(row).eq('id', form.id) : await q.insert({ ...row, company_id: companyId })
    if (error) return setError('Nie udało się zapisać pracownika.')
    setForm(null)
    setInfo('Zapisano.')
    await wczytaj()
  }

  async function usun(e: Employee) {
    if (!window.confirm(`Usunąć ${e.first_name} ${e.last_name} wraz ze szkoleniami? Tej operacji nie można cofnąć. Zamiast usuwać możesz wpisać datę zakończenia pracy (archiwum).`)) return
    const { error } = await kontoClient().from('employees').delete().eq('id', e.id)
    if (error) return setError('Nie udało się usunąć pracownika.')
    await wczytaj()
  }

  async function wczytajPlik(ev: ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0]
    ev.target.value = ''
    if (!file) return
    setInfo(null)
    setPreview(parseEmployeesCsv(await file.text()))
  }

  async function importuj() {
    if (!preview?.rows.length) return
    const { error } = await kontoClient()
      .from('employees')
      .insert(preview.rows.map((r) => ({ ...r, company_id: companyId })))
    if (error) return setError('Import nie powiódł się. Nic nie zostało dodane.')
    setInfo(`Zaimportowano pracowników: ${preview.rows.length}.`)
    setPreview(null)
    await wczytaj()
  }

  if (!emps) return <p>{error ?? 'Wczytuję…'}</p>

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <section className="panel p-6 sm:p-8" aria-labelledby="prac-h">
        <h2 id="prac-h" className="text-2xl">Pracownicy i szkolenia</h2>
        <p className="mt-2 text-sm text-tusz-2">
          Na e-mail właściciela konta wyślemy przypomnienia o kończących się terminach: 30, 14, 7 i 3 dni przed. Umowa powierzenia
          zaakceptowana: {dataPl(dpa.accepted_at)} ({dpa.accepted_by_name}).
        </p>
        <details className="mt-2 text-sm">
          <summary className="link cursor-pointer">Pokaż tekst umowy powierzenia</summary>
          <div className="mt-3"><UmowaTekst /></div>
        </details>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {canWrite && (
            <>
              <button type="button" className="btn btn-zielony" onClick={() => (setForm({ ...EMPTY_EMP, department: myDepartments?.length === 1 ? myDepartments[0] : '' }), setInfo(null))}>Dodaj pracownika</button>
              <label className="btn btn-obrys cursor-pointer">
                Import CSV
                <input type="file" accept=".csv,text/csv" className="sr-only" onChange={wczytajPlik} />
              </label>
              <button type="button" className="link text-sm" onClick={() => download('pracownicy-szablon.csv', templateCsv())}>Pobierz szablon CSV</button>
            </>
          )}
          <button type="button" className="link text-sm" onClick={() => download('pracownicy.csv', employeesCsv(emps))}>Eksport pracowników</button>
          <button type="button" className="link text-sm" onClick={() => download('szkolenia.csv', trainingsCsv(emps, trainings))}>Eksport szkoleń</button>
        </div>
        {info && <p role="status" className="mt-3 font-semibold text-znak">{info}</p>}
        {error && <p role="alert" className="mt-3 font-semibold text-blad">{error}</p>}
      </section>

      {preview && (
        <section className="panel p-6 sm:p-8" aria-labelledby="imp-h">
          <h3 id="imp-h" className="text-xl">Podgląd importu</h3>
          <p className="mt-2">Poprawnych wierszy: <strong>{preview.rows.length}</strong>, z błędami: <strong>{preview.errors.length}</strong>.</p>
          {preview.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-sm text-blad">
              {preview.errors.slice(0, 15).map((m) => <li key={m}>{m}</li>)}
              {preview.errors.length > 15 && <li>…i kolejne ({preview.errors.length - 15}).</li>}
            </ul>
          )}
          <p className="mt-2 text-sm text-tusz-2">Wiersze z błędami zostaną pominięte. Szkolenia dodasz przy pracownikach.</p>
          <div className="mt-4 flex gap-3">
            <button type="button" className="btn btn-zielony" disabled={!preview.rows.length} onClick={importuj}>Importuj {preview.rows.length}</button>
            <button type="button" className="btn btn-obrys" onClick={() => setPreview(null)}>Anuluj</button>
          </div>
        </section>
      )}

      <datalist id="dzialy-lista">{(myDepartments?.length ? myDepartments : [...new Set((emps ?? []).map((x) => x.department).filter(Boolean) as string[])]).map((d) => <option key={d} value={d} />)}</datalist>

      {form && canWrite && (
        <form className="panel grid gap-4 p-6 sm:p-8 md:grid-cols-2" onSubmit={zapiszPracownika} aria-labelledby="form-h">
          <h3 id="form-h" className="text-xl md:col-span-2">{form.id ? 'Edycja pracownika' : 'Nowy pracownik'}</h3>
          {(
            [
              ['first_name', 'Imię', 'text'],
              ['last_name', 'Nazwisko', 'text'],
              ['position', 'Stanowisko', 'text'],
              ['department', 'Dział', 'text'],
              ['email', 'E-mail (opcjonalnie, do szkoleń online)', 'email'],
              ['hired_on', 'Data rozpoczęcia pracy', 'date'],
              ['ended_on', 'Data zakończenia pracy (przenosi do archiwum)', 'date'],
              ['birth_date', 'Data urodzenia (opcjonalnie)', 'date'],
            ] as const
          ).map(([key, label, type]) => (
            <div key={key}>
              <label htmlFor={`e-${key}`} className="block text-sm font-semibold">{label}</label>
              <input id={`e-${key}`} type={type} list={key === 'department' ? 'dzialy-lista' : undefined} className="pole mt-1 w-full" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            </div>
          ))}
          <div>
            <label htmlFor="e-cat" className="block text-sm font-semibold">Grupa szkoleniowa</label>
            <select id="e-cat" className="pole mt-1 w-full" value={form.training_category} onChange={(e) => setForm({ ...form, training_category: e.target.value as CategoryId })}>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          <div className="flex gap-3 md:col-span-2">
            <button type="submit" className="btn btn-zielony">Zapisz</button>
            <button type="button" className="btn btn-obrys" onClick={() => setForm(null)}>Anuluj</button>
          </div>
        </form>
      )}

      <section className="panel p-6 sm:p-8" aria-labelledby="lista-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="lista-h" className="text-xl">{archive ? 'Archiwum' : 'Aktualni pracownicy'} ({widoczni.length})</h3>
          <div className="flex flex-wrap items-center gap-3">
            <input className="pole" placeholder="Szukaj" aria-label="Szukaj pracownika" value={search} onChange={(e) => setSearch(e.target.value)} />
            <button type="button" className="link text-sm" onClick={() => setArchive(!archive)}>{archive ? 'Pokaż aktualnych' : 'Pokaż archiwum'}</button>
          </div>
        </div>
        {widoczni.length === 0 ? (
          <p className="mt-4 text-tusz-2">{archive ? 'Archiwum jest puste.' : 'Brak pracowników. Dodaj pierwszego albo zaimportuj plik CSV.'}</p>
        ) : (
          <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5">
            {widoczni.map((e) => {
              const mine = trainings.filter((t) => t.employee_id === e.id)
              const due = nextDue(mine)
              const st = statusOf(due?.valid_until ?? null)
              return (
                <li key={e.id} className="rounded-xl border-2 border-znak-ciemny bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                    <h4 className="text-lg font-semibold">{e.last_name} {e.first_name}</h4>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <button type="button" className="link" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? 'Zwiń szkolenia' : `Szkolenia (${mine.length})`}</button>
                      {canWrite && (
                        <>
                          <button type="button" className="link" onClick={() => (setForm({
                            id: e.id, first_name: e.first_name, last_name: e.last_name, position: e.position ?? '', department: e.department ?? '', training_category: e.training_category,
                            email: e.email ?? '', birth_date: e.birth_date ?? '', hired_on: e.hired_on ?? '', ended_on: e.ended_on ?? '',
                          }), setInfo(null))}>Edytuj</button>
                          <button type="button" className="link text-blad" onClick={() => usun(e)}>Usuń</button>
                        </>
                      )}
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-linia pt-3 text-sm lg:grid-cols-4">
                    {[
                      ['Stanowisko', e.position],
                      ['Dział', e.department],
                      ['Grupa szkoleniowa', categoryLabel(e.training_category)],
                    ].map(([nazwa, wartosc]) => (
                      <div key={nazwa} className="min-w-0">
                        <dt className="text-xs text-tusz-2">{nazwa}</dt>
                        <dd className="mt-0.5 font-medium break-words">{wartosc || '–'}</dd>
                      </div>
                    ))}
                    <div className="min-w-0">
                      <dt className="text-xs text-tusz-2">Najbliższy termin</dt>
                      {due && <dd className="mt-0.5 font-medium">{dueLabel(due.kind)}</dd>}
                      <dd className={`mt-0.5 font-semibold ${!due ? 'text-tusz-2' : st === 'expired' ? 'text-blad' : st === 'soon' ? 'text-tusz' : 'text-znak'}`}>
                        {due ? `${st === 'expired' ? 'po terminie' : 'ważne do'} ${formatDate(due.valid_until)}` : 'Brak terminów'}
                      </dd>
                    </div>
                  </dl>
                  {open === e.id && <Szkolenia emp={e} canWrite={canWrite} companyId={companyId} list={mine} rules={rules} onChange={wczytaj} />}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function Szkolenia({ emp, canWrite, companyId, list, rules, onChange }: { emp: Employee; canWrite: boolean; companyId: string; list: Training[]; rules: Rule[]; onChange: () => Promise<void> }) {
  const [kind, setKind] = useState<KindId>('okresowe')
  const [label, setLabel] = useState('')
  const [done, setDone] = useState(todayIso())
  const [valid, setValid] = useState('')
  const [cert, setCert] = useState('')
  const [provider, setProvider] = useState('')
  const [result, setResult] = useState<ResultId>('zdolny')
  const [restr, setRestr] = useState('')
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const months = ruleMonths(rules, kind, emp.training_category)
  const proposed = months && done ? addMonthsIso(done, months) : ''
  const validValue = touched ? valid : proposed
  const confirmed = rules.find((r) => r.kind === kind && (r.category === emp.training_category || r.category === '*'))?.confirmed

  async function dodaj(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!done) return setError('Podaj datę szkolenia.')
    if ((kind === 'specjalistyczne' || kind === 'uprawnienia') && !label.trim()) return setError(kind === 'uprawnienia' ? 'Podaj rodzaj uprawnień, np. SEP, UDT, wózki widłowe.' : 'Podaj nazwę szkolenia specjalistycznego.')
    if (kind === 'badania' && result === 'z_ograniczeniami' && !restr.trim()) return setError('Opisz ograniczenia z orzeczenia lekarskiego.')
    const { error } = await kontoClient().from('employee_trainings').insert({
      company_id: companyId,
      employee_id: emp.id,
      kind,
      label: label.trim() || null,
      completed_on: done,
      valid_until: validValue || null,
      certificate_no: cert.trim() || null,
      provider: kind === 'badania' ? null : provider.trim() || null,
      result: kind === 'badania' ? result : null,
      note: kind === 'badania' && result === 'z_ograniczeniami' ? restr.trim() : null,
    })
    if (error) return setError('Nie udało się zapisać szkolenia.')
    setLabel('')
    setCert('')
    setProvider('')
    setRestr('')
    setResult('zdolny')
    setTouched(false)
    setValid('')
    await onChange()
  }

  async function usun(id: string) {
    const { error } = await kontoClient().from('employee_trainings').delete().eq('id', id)
    if (error) return setError('Nie udało się usunąć wpisu.')
    await onChange()
  }

  return (
    <div className="mt-4 border-t border-linia pt-4">
      {list.length > 0 && (
        <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead>
            <tr className="text-tusz-2">
              <th className="py-2 pr-4 font-semibold">Rodzaj</th>
              <th className="py-2 pr-4 font-semibold">Data</th>
              <th className="py-2 pr-4 font-semibold">Ważne do (wstępne: termin okresowego)</th>
              <th className="py-2 pr-4 font-semibold">Szczegóły</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((t) => {
              const st = statusOf(t.valid_until)
              return (
                <tr key={t.id} className="border-t border-linia">
                  <td className="py-2 pr-4">{kindLabel(t.kind)}{t.label ? `: ${t.label}` : ''}</td>
                  <td className="py-2 pr-4">{formatDate(t.completed_on)}</td>
                  <td className={`py-2 pr-4 ${st === 'expired' ? 'font-semibold text-blad' : ''}`}>{t.valid_until ? formatDate(t.valid_until) : 'bez terminu'}</td>
                  <td className="py-2 pr-4 text-tusz-2">
                    {[t.result ? resultLabel(t.result) : null, t.result === 'z_ograniczeniami' ? t.note : null, t.certificate_no ? `nr ${t.certificate_no}` : null, t.provider].filter(Boolean).join(' · ') || '–'}
                  </td>
                  <td className="py-2 text-right">{canWrite && <button type="button" className="link text-blad" onClick={() => usun(t.id)}>Usuń</button>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      )}
      {canWrite && <form className={`${list.length > 0 ? 'mt-6 border-t-2 border-linia pt-5' : 'mt-2'} grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-4`} onSubmit={dodaj} aria-labelledby={`nowe-${emp.id}`}>
        <h4 id={`nowe-${emp.id}`} className="text-base font-bold uppercase tracking-wide text-znak-ciemny sm:col-span-3 lg:col-span-4">
          {list.length > 0 ? 'Dodaj kolejny dokument' : 'Dodaj dokument'}
        </h4>
        <div>
          <label htmlFor={`k-${emp.id}`} className="block text-sm font-semibold">Rodzaj</label>
          <select id={`k-${emp.id}`} className="pole mt-1 w-full" value={kind} onChange={(e) => (setKind(e.target.value as KindId), setTouched(false))}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`d-${emp.id}`} className="block text-sm font-semibold">Data szkolenia</label>
          <input id={`d-${emp.id}`} type="date" className="pole mt-1 w-full" value={done} onChange={(e) => setDone(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`v-${emp.id}`} className="block text-sm font-semibold">{validLabel(kind)}</label>
          <input id={`v-${emp.id}`} type="date" className="pole mt-1 w-full" value={validValue} onChange={(e) => (setValid(e.target.value), setTouched(true))} />
        </div>
        {(kind === 'specjalistyczne' || kind === 'uprawnienia') && (
          <div>
            <label htmlFor={`l-${emp.id}`} className="block text-sm font-semibold">{kind === 'uprawnienia' ? 'Rodzaj uprawnień' : 'Nazwa'}</label>
            <input id={`l-${emp.id}`} className="pole mt-1 w-full" placeholder={kind === 'uprawnienia' ? 'np. SEP, UDT, wózki widłowe' : undefined} value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
        )}
        {kind === 'badania' ? (
          <>
            <div>
              <label htmlFor={`r-${emp.id}`} className="block text-sm font-semibold">Orzeczenie lekarskie</label>
              <select id={`r-${emp.id}`} className="pole mt-1 w-full" value={result} onChange={(e) => setResult(e.target.value as ResultId)}>
                {RESULTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </div>
            {result === 'z_ograniczeniami' && (
              <div>
                <label htmlFor={`o-${emp.id}`} className="block text-sm font-semibold">Ograniczenia</label>
                <input id={`o-${emp.id}`} className="pole mt-1 w-full" value={restr} onChange={(e) => setRestr(e.target.value)} />
              </div>
            )}
          </>
        ) : (
          <div>
            <label htmlFor={`p-${emp.id}`} className="block text-sm font-semibold">Jednostka szkoląca (opcjonalnie)</label>
            <input id={`p-${emp.id}`} className="pole mt-1 w-full" value={provider} onChange={(e) => setProvider(e.target.value)} />
          </div>
        )}
        <div>
          <label htmlFor={`c-${emp.id}`} className="block text-sm font-semibold">{kind === 'badania' ? 'Numer orzeczenia (opcjonalnie)' : 'Numer zaświadczenia (opcjonalnie)'}</label>
          <input id={`c-${emp.id}`} className="pole mt-1 w-full" value={cert} onChange={(e) => setCert(e.target.value)} />
        </div>
        <div className="flex items-end"><button type="submit" className="btn btn-zielony">{list.length > 0 ? 'Dodaj kolejne szkolenie' : 'Dodaj szkolenie'}</button></div>
      </form>}
      {months && !touched && (
        <p className="mt-2 text-xs text-tusz-2">
          Termin policzony automatycznie ({months} mies.){confirmed === false ? ', wartość orientacyjna: sprawdź ją przed poleganiem na przypomnieniach' : ''}. Możesz go zmienić.
        </p>
      )}
      {error && <p role="alert" className="mt-2 font-semibold text-blad">{error}</p>}
    </div>
  )
}
