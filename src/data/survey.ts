// Ankieta firmy w panelu klienta (/konto/ankieta). Branze i przedzialy pochodza z cennika (pricing.ts), zeby
// propozycja abonamentu liczyla sie od razu tymi samymi cenami. Identyfikatory zapisuja sie w company_surveys.
import { BANDS, INDUSTRIES } from './pricing'

export const SURVEY_BANDS = [...BANDS, 'powyżej 50 osób'] as const // indeks = company_surveys.employee_band (0-6)

export const SURVEY_INDUSTRIES = [...INDUSTRIES.map((i) => ({ id: i.id, name: i.name })), { id: 'inna', name: 'Inna działalność' }]

export const POSITION_PRESETS = [
  'Pracownik biurowy',
  'Kierownik / dyrektor',
  'Sprzedawca / obsługa klienta',
  'Magazynier',
  'Kierowca',
  'Operator wózka widłowego',
  'Operator maszyn / produkcja',
  'Pracownik budowlany',
  'Elektryk / instalator',
  'Mechanik / serwisant',
  'Kucharz / obsługa gastronomii',
  'Sprzątaczka / pracownik sprzątający',
  'Opiekun / nauczyciel',
  'Kosmetyczka / fryzjer',
  'Pracownik fizyczny',
]

export type Hazard = { id: string; label: string; hint: string }
export const HAZARDS: Hazard[] = [
  { id: 'chemia', label: 'Substancje chemiczne', hint: 'środki czyszczące, farby, kleje, paliwa' },
  { id: 'maszyny', label: 'Maszyny i urządzenia techniczne', hint: 'obrabiarki, prasy, urządzenia tnące' },
  { id: 'wysokosc', label: 'Prace na wysokości', hint: 'drabiny, rusztowania, dach, podesty' },
  { id: 'przestrzenie', label: 'Przestrzenie zamknięte', hint: 'zbiorniki, studnie, kanały' },
  { id: 'elektryka', label: 'Prace przy urządzeniach elektrycznych', hint: 'instalacje, rozdzielnie' },
  { id: 'pozarowo', label: 'Prace pożarowo niebezpieczne', hint: 'spawanie, cięcie, otwarty ogień' },
  { id: 'transport', label: 'Transport wewnętrzny i kierowcy', hint: 'wózki widłowe, pojazdy służbowe' },
  { id: 'ciezary', label: 'Ręczne przenoszenie ciężarów', hint: 'magazyn, produkcja, budowa' },
  { id: 'monitor', label: 'Praca przy monitorze', hint: 'stanowiska komputerowe' },
  { id: 'halas', label: 'Hałas lub drgania', hint: 'hale produkcyjne, warsztaty' },
  { id: 'biologia', label: 'Czynniki biologiczne', hint: 'opieka, odpady, laboratoria' },
  { id: 'mlodociani', label: 'Pracownicy młodociani', hint: 'nauka zawodu, praktyki' },
  { id: 'ciaza', label: 'Pracownice w ciąży lub karmiące', hint: 'obecnie lub w przewidywalnej przyszłości' },
  { id: 'obcokrajowcy', label: 'Pracownicy z zagranicy', hint: 'instrukcje i szkolenia w innym języku' },
  { id: 'zmianowa', label: 'Praca zmianowa lub nocna', hint: 'system zmianowy, dyżury' },
  { id: 'klient', label: 'Praca z klientem lub osobami trzecimi', hint: 'ryzyko agresji, obciążenie psychiczne' },
]

export const RISK_ASSESSMENT_OPTIONS = [
  { id: 'under_2_years', label: 'Tak, wykonana w ciągu ostatnich 2 lat' },
  { id: 'over_2_years', label: 'Tak, ale starsza niż 2 lata' },
  { id: 'never', label: 'Nie mamy oceny ryzyka' },
  { id: 'unknown', label: 'Nie wiem' },
] as const

export type SurveyAnswers = {
  industry_id: string
  employee_band: number | null
  positions: string[]
  hazards: string[]
  has_external_bhp: boolean | null
  last_risk_assessment: string
  locations: number | null
  notes: string
  marketing_consent: boolean
}

export const EMPTY_SURVEY: SurveyAnswers = {
  industry_id: '',
  employee_band: null,
  positions: [],
  hazards: [],
  has_external_bhp: null,
  last_risk_assessment: '',
  locations: 1,
  notes: '',
  marketing_consent: false,
}
