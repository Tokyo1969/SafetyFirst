// Pracownicy i rejestr szkolen (panel klienta, etap 2): kategorie, rodzaje, terminy waznosci, CSV.
// Okresy waznosci pochodza z tabeli training_rules (edytowalna, niepotwierdzone wartosci maja confirmed = false).

export const CATEGORIES = [
  { id: 'administracyjno_biurowi', label: 'Administracyjno-biurowi' },
  { id: 'robotniczy', label: 'Robotnicze' },
  { id: 'robotniczy_niebezpieczne', label: 'Robotnicze – prace szczególnie niebezpieczne' },
  { id: 'inzynieryjno_techniczni', label: 'Inżynieryjno-techniczni' },
  { id: 'pracodawca_kierujacy', label: 'Pracodawcy i osoby kierujące' },
  { id: 'sluzba_bhp', label: 'Służba BHP' },
  { id: 'pozostali', label: 'Pozostali (np. pracownicy ochrony, lekarze, nauczyciele)' },
] as const

export const KINDS = [
  { id: 'wstepne', label: 'Szkolenie wstępne' },
  { id: 'okresowe', label: 'Szkolenie okresowe' },
  { id: 'ppoz', label: 'Ochrona przeciwpożarowa' },
  { id: 'pierwsza_pomoc', label: 'Pierwsza pomoc' },
  { id: 'specjalistyczne', label: 'Szkolenie specjalistyczne' },
  { id: 'badania', label: 'Badania lekarskie' },
  { id: 'uprawnienia', label: 'Uprawnienia (SEP, UDT, wózki, wysokość…)' },
] as const

export const RESULTS = [
  { id: 'zdolny', label: 'Zdolny do pracy' },
  { id: 'z_ograniczeniami', label: 'Zdolny z ograniczeniami' },
  { id: 'niezdolny', label: 'Niezdolny do pracy' },
] as const
export type ResultId = (typeof RESULTS)[number]['id']
export const resultLabel = (id: string | null) => RESULTS.find((r) => r.id === id)?.label ?? ''

export type CategoryId = (typeof CATEGORIES)[number]['id']
export type KindId = (typeof KINDS)[number]['id']

export type Employee = {
  id: string
  first_name: string
  last_name: string
  position: string | null
  department: string | null
  training_category: CategoryId
  email: string | null
  birth_date: string | null
  hired_on: string | null
  ended_on: string | null
  note: string | null
}

export type Training = {
  id: string
  employee_id: string
  kind: KindId
  label: string | null
  completed_on: string
  valid_until: string | null
  note: string | null
  certificate_no: string | null
  provider: string | null
  result: ResultId | null
}

export type Rule = { kind: string; category: string; months: number | null; confirmed: boolean }

export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id
export const kindLabel = (id: string) => KINDS.find((k) => k.id === id)?.label ?? id
// Dla szkolenia wstepnego termin w rejestrze to termin szkolenia okresowego (po nim trzeba wykonac okresowe).
export const dueLabel = (id: string) => (id === 'wstepne' ? 'Szkolenie okresowe (po wstępnym)' : kindLabel(id))
export const validLabel = (kind: string) => (kind === 'wstepne' ? 'Termin szkolenia okresowego' : 'Ważne do')

// Okres w miesiacach dla rodzaju szkolenia i kategorii (null = brak reguly, wpisz termin recznie).
export function ruleMonths(rules: Rule[], kind: string, category: string): number | null {
  const r = rules.find((x) => x.kind === kind && x.category === category) ?? rules.find((x) => x.kind === kind && x.category === '*')
  return r?.months ?? null
}

// Dodaje miesiace do daty ISO (RRRR-MM-DD) w UTC; konczy w ostatnim dniu miesiaca, gdy dzien nie istnieje.
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const target = new Date(Date.UTC(y, m - 1 + months, 1))
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, last))
  return target.toISOString().slice(0, 10)
}

export function todayIso(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date())
}

export function daysUntil(iso: string, from: string = todayIso()): number {
  return Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)
}

export type Status = 'ok' | 'soon' | 'expired' | 'none'
export function statusOf(validUntil: string | null): Status {
  if (!validUntil) return 'none'
  const d = daysUntil(validUntil)
  return d < 0 ? 'expired' : d <= 30 ? 'soon' : 'ok'
}

export const formatDate = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '')

// Najblizszy termin pracownika: najpozniejsze szkolenie kazdego rodzaju (nowsze zastepuje starsze), najwczesniejsza waznosc.
export function nextDue(trainings: Training[]): { kind: string; valid_until: string } | null {
  const latest = new Map<string, Training>()
  for (const t of trainings) {
    const key = t.kind === 'specjalistyczne' || t.kind === 'uprawnienia' ? `s:${t.label ?? ''}` : t.kind
    const cur = latest.get(key)
    if (!cur || cur.completed_on < t.completed_on) latest.set(key, t)
  }
  let best: { kind: string; valid_until: string } | null = null
  for (const t of latest.values()) {
    if (!t.valid_until) continue
    // Wykonane szkolenie okresowe zastepuje termin wyznaczony przez wstepne.
    if (t.kind === 'wstepne' && trainings.some((x) => x.kind === 'okresowe' && x.completed_on >= t.completed_on)) continue
    if (!best || t.valid_until < best.valid_until) best = { kind: t.kind, valid_until: t.valid_until }
  }
  return best
}

// CSV (srednik, UTF-8 z BOM, Excel w PL). Daty RRRR-MM-DD lub DD.MM.RRRR.
const HEADERS = ['imie', 'nazwisko', 'stanowisko', 'dzial', 'kategoria', 'email', 'data_urodzenia', 'data_rozpoczecia', 'data_zakonczenia'] as const

export function normalizeDate(raw: string): string | null | 'bad' {
  const s = raw.trim()
  if (!s) return null
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  let y: string, mo: string, d: string
  if (m) [, y, mo, d] = m
  else if ((m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s))) [, d, mo, y] = m
  else return 'bad'
  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  const t = new Date(iso + 'T00:00:00Z')
  return Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== iso ? 'bad' : iso
}

function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '')
  const sep = (t.split('\n')[0].match(/;/g)?.length ?? 0) >= (t.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') (cell += '"'), i++
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === sep) (row.push(cell), (cell = ''))
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(cell)
      cell = ''
      if (row.some((x) => x.trim())) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some((x) => x.trim())) rows.push(row)
  return rows
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z]/g, '')

export type ImportRow = Omit<Employee, 'id' | 'note'>
export type ImportResult = { rows: ImportRow[]; errors: string[] }

export function parseEmployeesCsv(text: string): ImportResult {
  const data = parseCsv(text)
  const errors: string[] = []
  if (data.length < 2) return { rows: [], errors: ['Plik jest pusty albo ma tylko nagłówek.'] }
  const head = data[0].map(fold)
  const idx = (name: string) => head.indexOf(name)
  if (idx('imie') < 0 || idx('nazwisko') < 0) return { rows: [], errors: ['Brak kolumn „imie” i „nazwisko” w nagłówku.'] }
  const rows: ImportRow[] = []
  data.slice(1).forEach((r, n) => {
    const line = n + 2
    const get = (name: string) => (idx(name) >= 0 ? (r[idx(name)] ?? '').trim() : '')
    const first = get('imie')
    const last = get('nazwisko')
    if (!first || !last) return errors.push(`Wiersz ${line}: brak imienia lub nazwiska.`)
    const catRaw = fold(get('kategoria'))
    const cat = catRaw ? CATEGORIES.find((c) => fold(c.id) === catRaw || fold(c.label) === catRaw || fold(c.label).startsWith(catRaw)) : undefined
    if (catRaw && !cat) return errors.push(`Wiersz ${line}: nieznana kategoria „${get('kategoria')}”.`)
    const email = get('email')
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return errors.push(`Wiersz ${line}: niepoprawny e-mail.`)
    const dates = [get('data_urodzenia'), get('data_rozpoczecia'), get('data_zakonczenia')].map(normalizeDate)
    if (dates.includes('bad')) return errors.push(`Wiersz ${line}: niepoprawna data (użyj RRRR-MM-DD lub DD.MM.RRRR).`)
    rows.push({
      first_name: first,
      last_name: last,
      position: get('stanowisko') || null,
      department: get('dzial') || null,
      training_category: cat?.id ?? 'administracyjno_biurowi',
      email: email || null,
      birth_date: dates[0] as string | null,
      hired_on: dates[1] as string | null,
      ended_on: dates[2] as string | null,
    })
  })
  return { rows, errors }
}

const q = (v: string | null | undefined) => {
  const s = v ?? ''
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function employeesCsv(list: Employee[]): string {
  const lines = [HEADERS.join(';')]
  for (const e of list)
    lines.push([e.first_name, e.last_name, e.position, e.department, categoryLabel(e.training_category), e.email, e.birth_date, e.hired_on, e.ended_on].map(q).join(';'))
  return '﻿' + lines.join('\r\n') + '\r\n'
}

export function templateCsv(): string {
  return '﻿' + HEADERS.join(';') + '\r\n' + 'Anna;Kowalska;Księgowa;Biuro;Administracyjno-biurowi;anna@firma.pl;;2024-03-01;\r\n'
}

export function trainingsCsv(list: Employee[], trainings: Training[]): string {
  const lines = ['imie;nazwisko;rodzaj;nazwa;data_szkolenia;wazne_do;numer_zaswiadczenia;jednostka;wynik']
  for (const t of trainings) {
    const e = list.find((x) => x.id === t.employee_id)
    if (e) lines.push([e.first_name, e.last_name, kindLabel(t.kind), t.label, t.completed_on, t.valid_until, t.certificate_no, t.provider, resultLabel(t.result)].map(q).join(';'))
  }
  return '﻿' + lines.join('\r\n') + '\r\n'
}
