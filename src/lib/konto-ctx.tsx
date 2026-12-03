// Stan panelu klienta (/konto): sesja, firma i ankieta wczytane raz w ukladzie i udostepnione zakladkom.
import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { SurveyAnswers } from '../data/survey'

export type Company = {
  id: string
  name: string | null
  nip: string | null
  address_street: string | null
  address_postcode: string | null
  address_city: string | null
  phone: string | null
}

export type SurveyRow = SurveyAnswers & { completed_at: string | null }

export type MemberRole = 'owner' | 'manager' | 'viewer'

export type KontoState = {
  session: Session
  role: MemberRole
  departments: string[] | null
  company: Company | null
  survey: SurveyRow | null
  reload: () => Promise<void>
}

export const KontoContext = createContext<KontoState | null>(null)

export function useKonto(): KontoState {
  const ctx = useContext(KontoContext)
  if (!ctx) throw new Error('useKonto poza panelem /konto')
  return ctx
}

export function dataPl(iso: string): string {
  return new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeZone: 'Europe/Warsaw' }).format(new Date(iso))
}

export const SURVEY_SKIP_KEY = 'sf-ankieta-pominieta'

// Podglad zakladki Pracownicy przed wlaczeniem site.panel.pracownicy: wejscie na /konto?pracownicy=1 zapamietuje
// wybor w karcie (sessionStorage). Dziala tylko po stronie przegladarki, zakladka nadal wymaga akceptacji umowy powierzenia.
export const PRACOWNICY_PREVIEW_KEY = 'sf-pracownicy'
export function pracownicyPreview(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get('pracownicy') === '1') sessionStorage.setItem(PRACOWNICY_PREVIEW_KEY, '1')
    return sessionStorage.getItem(PRACOWNICY_PREVIEW_KEY) === '1'
  } catch {
    return false
  }
}
