import { createServerFn } from '@tanstack/react-start'
import { site } from '../config/site'
import { HAZARDS, SURVEY_BANDS, SURVEY_INDUSTRIES, RISK_ASSESSMENT_OPTIONS, type SurveyAnswers } from '../data/survey'
import { subscriptionOffer } from '../data/recommendations'
import { userFromToken } from './auth-admin'
import { escapeHtml, layout, mailerConfigured, sendMail } from './mailer'
import { adminConfigured, adminRest } from './supabase-admin'

// Powiadomienie dla Natalii (biuro@) o wypelnionej ankiecie firmy. Raz na firme: company_leads.notified_at.
// Dane czytamy kluczem serwisowym po sprawdzeniu sesji klienta (firma = profiles.company_id tego uzytkownika).
export type SurveyNotifyResult = { ok: boolean }

export const notifySurveyCompleted = createServerFn({ method: 'POST' })
  .inputValidator((data: { accessToken: string }) => data)
  .handler(async ({ data }): Promise<SurveyNotifyResult> => {
    try {
      const user = await userFromToken(typeof data.accessToken === 'string' ? data.accessToken : '')
      if (!user || !adminConfigured() || !mailerConfigured()) return { ok: false }
      const profile = ((await (await adminRest(`profiles?select=company_id,email&id=eq.${user.id}`)).json()) as { company_id: string | null; email: string | null }[])[0]
      const companyId = profile?.company_id
      if (!companyId) return { ok: false }
      const lead = ((await (await adminRest(`company_leads?select=notified_at&company_id=eq.${companyId}`)).json()) as { notified_at: string | null }[])[0]
      if (!lead || lead.notified_at) return { ok: true }
      const company = ((await (await adminRest(`companies?select=name,nip,address_street,address_postcode,address_city,phone&id=eq.${companyId}`)).json()) as Record<string, string | null>[])[0]
      const s = ((await (await adminRest(`company_surveys?select=*&company_id=eq.${companyId}`)).json()) as (Record<string, unknown> & { completed_at: string | null })[])[0]
      if (!company || !s || !s.completed_at) return { ok: false }

      const answers: SurveyAnswers = {
        industry_id: String(s.industry_id ?? ''),
        employee_band: typeof s.employee_band === 'number' ? s.employee_band : null,
        positions: (s.positions as string[]) ?? [],
        hazards: (s.hazards as string[]) ?? [],
        has_external_bhp: (s.has_external_bhp as boolean | null) ?? null,
        last_risk_assessment: String(s.last_risk_assessment ?? ''),
        locations: typeof s.locations === 'number' ? s.locations : null,
        notes: String(s.notes ?? ''),
        marketing_consent: Boolean(s.marketing_consent),
      }
      const offer = subscriptionOffer(answers)
      const e = escapeHtml
      const industry = SURVEY_INDUSTRIES.find((i) => i.id === answers.industry_id)?.name ?? '-'
      const band = answers.employee_band === null ? '-' : SURVEY_BANDS[answers.employee_band]
      const risk = RISK_ASSESSMENT_OPTIONS.find((o) => o.id === answers.last_risk_assessment)?.label ?? '-'
      const hazards = answers.hazards.map((h) => HAZARDS.find((x) => x.id === h)?.label ?? h).join(', ') || '-'
      const offerText = !offer ? '-' : offer.kind === 'price' ? `od ${offer.priceNet} zł netto/mies. (${offer.label})` : offer.label
      const address = [company.address_street, [company.address_postcode, company.address_city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '-'
      const { html, text } = layout([
        `<strong>Nowa ankieta firmy w panelu „Moje zakupy”</strong>`,
        `Firma: ${e(company.name ?? '-')}, NIP ${e(company.nip ?? '-')}<br>Adres: ${e(address)}<br>Telefon: ${e(company.phone ?? '-')}<br>E-mail konta: ${e(profile.email ?? user.email)}`,
        `Branża: ${e(industry)}<br>Liczba pracowników: ${e(band)}<br>Lokalizacje: ${e(String(answers.locations ?? '-'))}<br>Obecna obsługa BHP zewnętrzna: ${answers.has_external_bhp === null ? '-' : answers.has_external_bhp ? 'tak' : 'nie'}<br>Ocena ryzyka: ${e(risk)}`,
        `Stanowiska: ${e(answers.positions.join(', ') || '-')}<br>Zagrożenia: ${e(hazards)}`,
        `Wstępna propozycja abonamentu: ${e(offerText)}<br>Zgoda na kontakt w sprawie oferty: <strong>${answers.marketing_consent ? 'TAK' : 'nie'}</strong>`,
        answers.notes ? `Uwagi klienta: ${e(answers.notes)}` : '',
      ].filter(Boolean))
      const sent = await sendMail({ to: site.emails.main, subject: `Ankieta firmy: ${company.name ?? user.email}`, html, text })
      if (sent) await adminRest(`company_leads?company_id=eq.${companyId}`, { method: 'PATCH', prefer: 'return=minimal', body: { notified_at: new Date().toISOString() } })
      return { ok: sent }
    } catch (error) {
      console.error('survey: powiadomienie nieudane', error)
      return { ok: false }
    }
  })
