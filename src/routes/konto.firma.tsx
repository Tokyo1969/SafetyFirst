import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Haslo } from '../components/konto/Haslo'
import { Osoby } from '../components/konto/Osoby'
import { Uzytkownicy } from '../components/konto/Uzytkownicy'
import { kontoClient } from '../lib/konto'
import { useKonto } from '../lib/konto-ctx'

// Zakladka "Firma i konto": dane firmy (companies; trigger odbija je do profilu wlasciciela, z ktorego korzystaja
// faktury i stopka PDF) oraz haslo. Osoby zatwierdzajace i sporzadzajace dokumenty dojda w etapie 3.
export const Route = createFileRoute('/konto/firma')({ component: Firma })

type Form = { name: string; nip: string; address_street: string; address_postcode: string; address_city: string; phone: string }

function Firma() {
  const { company, reload, session, role } = useKonto()
  const [form, setForm] = useState<Form | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!company) return
    setForm({
      name: company.name ?? '',
      nip: company.nip ?? '',
      address_street: company.address_street ?? '',
      address_postcode: company.address_postcode ?? '',
      address_city: company.address_city ?? '',
      phone: company.phone ?? '',
    })
  }, [company])

  async function zapisz(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!form || !company) return
    setInfo(null)
    setError(null)
    const nip = form.nip.replace(/^PL/i, '').replace(/\D/g, '')
    if (nip && nip.length !== 10) return setError('NIP: 10 cyfr.')
    const t = (v: string) => v.trim() || null
    const { error } = await kontoClient()
      .from('companies')
      .update({
        name: t(form.name),
        nip: nip || null,
        address_street: t(form.address_street),
        address_postcode: t(form.address_postcode),
        address_city: t(form.address_city),
        phone: t(form.phone),
      })
      .eq('id', company.id)
    if (error) return setError('Nie udało się zapisać danych.')
    await reload()
    setInfo('Zapisano.')
  }

  if (!company || !form) return <p>Brak danych firmy. Odśwież stronę albo napisz do nas.</p>

  const pole = (key: keyof Form, label: string, wide = false) => (
    <div className={wide ? 'md:col-span-2' : ''}>
      <label htmlFor={`pf-${key}`} className="block text-sm font-semibold">{label}</label>
      <input id={`pf-${key}`} className="pole mt-1 w-full" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </div>
  )

  const owner = role === 'owner'
  return (
    <div className="grid gap-10">
      {owner ? (
      <form className="panel grid gap-4 p-6 sm:p-8 md:grid-cols-2" onSubmit={zapisz} aria-labelledby="dane-h">
        <h2 id="dane-h" className="text-2xl md:col-span-2">Dane firmy</h2>
        <p className="text-sm text-tusz-2 md:col-span-2">
          Faktury wystawiamy na dane podane przy płatności. Te dane trafiają także do spersonalizowanych dokumentów.
        </p>
        {pole('name', 'Nazwa firmy', true)}
        {pole('nip', 'NIP')}
        {pole('phone', 'Telefon')}
        {pole('address_street', 'Ulica i numer', true)}
        {pole('address_postcode', 'Kod pocztowy')}
        {pole('address_city', 'Miejscowość')}
        <div className="flex flex-wrap items-center gap-4 md:col-span-2">
          <button type="submit" className="btn btn-obrys">Zapisz dane</button>
          {info && <p role="status" className="font-semibold text-znak">{info}</p>}
          {error && <p role="alert" className="font-semibold text-blad">{error}</p>}
        </div>
      </form>
      ) : (
        <section className="panel p-6 sm:p-8">
          <h2 className="text-2xl">Dane firmy</h2>
          <p className="mt-2">{company.name ?? '-'}{company.nip ? `, NIP ${company.nip}` : ''}</p>
          <p className="mt-2 text-sm text-tusz-2">Dane firmy zmienia właściciel konta.</p>
        </section>
      )}

      {owner && <Osoby />}

      {owner && <Uzytkownicy />}

      <section className="panel p-6 sm:p-8" aria-labelledby="konto-h">
        <h2 id="konto-h" className="text-2xl">Konto</h2>
        <p className="mt-2 text-sm text-tusz-2">Adres e-mail logowania: <strong className="text-tusz">{session.user.email}</strong></p>
      </section>

      <Haslo />
    </div>
  )
}
