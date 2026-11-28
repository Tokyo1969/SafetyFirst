// Polecane dokumenty i abonament na podstawie ankiety firmy. Reguly sa proste i jawne, zeby Natalia mogla je
// poprawiac: kazda ma warunek (zagrozenie, branza, odpowiedz) i frazy wyszukiwania w sklepie (/sklep?q=...).
import { priceFor } from './pricing'
import { HAZARDS, SURVEY_BANDS, type SurveyAnswers } from './survey'

export type Recommendation = { id: string; title: string; why: string; q: string }

type Rule = { id: string; title: string; q: string; why: (a: SurveyAnswers) => string | null }

const hazardRule = (hazard: string, title: string, q: string, why: string): Rule => ({
  id: `hazard-${hazard}`,
  title,
  q,
  why: (a) => (a.hazards.includes(hazard) ? why : null),
})

const RULES: Rule[] = [
  {
    id: 'ocena-ryzyka',
    title: 'Karty oceny ryzyka zawodowego dla Twoich stanowisk',
    q: 'ocena ryzyka',
    why: (a) => (a.last_risk_assessment === 'never' || a.last_risk_assessment === 'over_2_years' || a.last_risk_assessment === 'unknown'
      ? 'Ocena ryzyka jest obowiązkowa i powinna być aktualizowana.'
      : a.positions.length ? 'Karty oceny ryzyka pasujące do wskazanych stanowisk.' : null),
  },
  {
    id: 'szkolenia-dokumenty',
    title: 'Dokumentacja szkoleń BHP: karty, programy, listy obecności',
    q: 'szkolenia',
    why: () => 'Każdy pracownik wymaga szkolenia wstępnego i okresowego, a pracodawca jego udokumentowania.',
  },
  hazardRule('chemia', 'Dokumenty dla substancji chemicznych', 'chemiczne', 'Zaznaczono substancje chemiczne: karty stanowiskowe, rejestr i oceny ryzyka.'),
  hazardRule('maszyny', 'Instrukcje i oceny ryzyka dla maszyn', 'maszyny', 'Zaznaczono maszyny i urządzenia techniczne.'),
  hazardRule('wysokosc', 'Dokumenty dla prac na wysokości', 'wysokości', 'Zaznaczono prace na wysokości: zezwolenia, instrukcje, ocena ryzyka.'),
  hazardRule('przestrzenie', 'Dokumenty dla przestrzeni zamkniętych', 'przestrzeni zamkniętej', 'Zaznaczono przestrzenie zamknięte: zezwolenia i plan akcji ratunkowej.'),
  hazardRule('elektryka', 'Dokumenty dla prac przy instalacjach elektrycznych', 'energetycznych', 'Zaznaczono prace przy urządzeniach elektrycznych.'),
  hazardRule('pozarowo', 'Zezwolenia na prace pożarowo niebezpieczne', 'pożarowo', 'Zaznaczono prace pożarowo niebezpieczne.'),
  hazardRule('transport', 'Dokumenty dla transportu wewnętrznego i kierowców', 'wózk', 'Zaznaczono transport wewnętrzny lub kierowców.'),
  hazardRule('ciezary', 'Karty i instrukcje dla ręcznych prac transportowych', 'ręcznych prac transportowych', 'Zaznaczono ręczne przenoszenie ciężarów.'),
  hazardRule('monitor', 'Dokumenty dla stanowisk komputerowych', 'monitorem', 'Zaznaczono pracę przy monitorze.'),
  hazardRule('mlodociani', 'Karta oceny ryzyka dla pracowników młodocianych', 'młodocian', 'Zatrudniasz młodocianych: wymagana jest odrębna ocena.'),
  hazardRule('ciaza', 'Karta oceny ryzyka dla pracownic w ciąży', 'ciąży', 'Pracownice w ciąży lub karmiące wymagają odrębnej oceny stanowiska.'),
  hazardRule('obcokrajowcy', 'Instrukcje i szkolenia dla cudzoziemców', 'cudzoziemców', 'Zatrudniasz pracowników z zagranicy.'),
  hazardRule('biologia', 'Dokumenty dla czynników biologicznych', 'biologiczne', 'Zaznaczono czynniki biologiczne.'),
  hazardRule('klient', 'Dokumenty dla pracy z klientem (agresja, stres)', 'psychospołeczne', 'Zaznaczono pracę z klientem lub osobami trzecimi.'),
]

export function recommend(a: SurveyAnswers): Recommendation[] {
  const out: Recommendation[] = []
  for (const rule of RULES) {
    const why = rule.why(a)
    if (why) out.push({ id: rule.id, title: rule.title, why, q: rule.q })
  }
  return out
}

export type SubscriptionOffer =
  | { kind: 'price'; priceNet: number; label: string; industryId: string; band: number }
  | { kind: 'custom'; label: string }
  | null

// Abonament BHP: cena "od" z cennika (netto/mies.) dla branzy i przedzialu; powyzej 50 osob wycena indywidualna.
export function subscriptionOffer(a: SurveyAnswers): SubscriptionOffer {
  if (a.employee_band === null || !a.industry_id) return null
  if (a.employee_band >= 6) return { kind: 'custom', label: 'Powyżej 50 osób: przygotujemy indywidualną ofertę.' }
  const priceNet = priceFor(a.industry_id, a.employee_band)
  if (priceNet === null) return { kind: 'custom', label: 'Dla Twojej branży przygotujemy indywidualną ofertę.' }
  return { kind: 'price', priceNet, label: `${SURVEY_BANDS[a.employee_band]}`, industryId: a.industry_id, band: a.employee_band }
}

export const hazardLabel = (id: string): string => HAZARDS.find((h) => h.id === id)?.label ?? id
