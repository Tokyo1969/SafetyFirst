import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PDFHexString, PDFName, PDFString, PDFTextField } from 'pdf-lib'
import { site } from '../config/site'
import { adminRest } from './supabase-admin'

// Wstepne wypelnienie pol formularza w kupionym PDF-ie danymi firmy z panelu (companies, company_people).
// Pola w naszych wzorach maja nazwy p1_001..., a ich etykiete w podpowiedzi (/TU), wiec dopasowujemy po etykiecie
// i nie ruszamy niepustych pol. Kazde pole zostaje edytowalne. Czcionka z polskimi znakami (IBM Plex Sans, public/fonts).
export type CompanyFill = {
  name: string | null
  nip: string | null
  street: string | null
  postcode: string | null
  city: string | null
  approver: string | null
  author: string | null
}

const COMPANY_LABELS = new Set(['zakład pracy', 'zakład / komórka', 'zakład pracy / komórka', 'pracodawca (nazwa)', 'pracodawca', 'zakład'])

export async function loadCompanyFill(companyId: string): Promise<CompanyFill | null> {
  const c = await adminRest(`companies?select=name,nip,address_street,address_postcode,address_city&id=eq.${companyId}`)
  const p = await adminRest(`company_people?select=kind,full_name,position&company_id=eq.${companyId}&order=sort_order,created_at`)
  if (!c.ok || !p.ok) return null
  const company = ((await c.json()) as Record<string, string | null>[])[0]
  if (!company) return null
  const people = (await p.json()) as { kind: string; full_name: string; position: string | null }[]
  const fmt = (x?: { full_name: string; position: string | null }) => (x ? [x.full_name, x.position].filter(Boolean).join(', ') : null)
  return {
    name: company.name,
    nip: company.nip,
    street: company.address_street,
    postcode: company.address_postcode,
    city: company.address_city,
    approver: fmt(people.find((x) => x.kind === 'zatwierdzajacy')),
    author: fmt(people.find((x) => x.kind === 'sporzadzajacy')),
  }
}

function valueFor(label: string, d: CompanyFill): string | null {
  const l = label.trim().toLowerCase()
  if (COMPANY_LABELS.has(l)) return d.name
  if (l === 'nip') return d.nip
  if (l === 'adres' || l === 'adres zakładu') return [d.street, [d.postcode, d.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null
  if (l === 'miejscowość') return d.city
  if (l.startsWith('zatwierdził')) return d.approver
  if (l.startsWith('opracował') || l.startsWith('sporządził')) return d.author
  return null
}

// Zwraca nowe bajty albo null, gdy nic nie wpisano (brak pol, brak danych, brak czcionki).
export async function prefillPdf(bytes: ArrayBuffer | Uint8Array, data: CompanyFill): Promise<Uint8Array | null> {
  const pdf = await PDFDocument.load(bytes)
  const form = pdf.getForm()
  const fields = form.getFields().filter((f): f is PDFTextField => f instanceof PDFTextField)
  const todo: [PDFTextField, string][] = []
  for (const field of fields) {
    if (field.getText()) continue
    const tu = field.acroField.dict.get(PDFName.of('TU'))
    const label = tu instanceof PDFString || tu instanceof PDFHexString ? tu.decodeText() : ''
    const value = label ? valueFor(label, data) : null
    if (value) todo.push([field, value])
  }
  if (!todo.length) return null
  const fontRes = await fetch(`https://${site.domain}/fonts/IBMPlexSans_400Regular.ttf`)
  if (!fontRes.ok) return null
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(await fontRes.arrayBuffer(), { subset: true })
  for (const [field, value] of todo) field.setText(value)
  form.updateFieldAppearances(font)
  return pdf.save()
}
