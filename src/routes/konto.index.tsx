import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { recommend, subscriptionOffer } from '../data/recommendations'
import { SURVEY_INDUSTRIES } from '../data/survey'
import { formatPln } from '../data/pricing'
import { site } from '../config/site'
import { kontoClient } from '../lib/konto'
import { useKonto } from '../lib/konto-ctx'

// Przeglad panelu: stan ankiety, polecane dokumenty i orientacyjny abonament, skrot zakupow.
export const Route = createFileRoute('/konto/')({ component: Przeglad })

function Przeglad() {
  const { survey, company } = useKonto()
  const [zakupy, setZakupy] = useState<number | null>(null)
  const [zamowienia, setZamowienia] = useState<number | null>(null)

  useEffect(() => {
    const supabase = kontoClient()
    supabase.from('entitlements').select('id', { count: 'exact', head: true }).is('revoked_at', null).then(({ count }) => setZakupy(count ?? 0))
    supabase.from('orders').select('id', { count: 'exact', head: true }).then(({ count }) => setZamowienia(count ?? 0))
  }, [])

  const polecane = survey?.completed_at ? recommend(survey) : []
  const oferta = survey?.completed_at ? subscriptionOffer(survey) : null
  const branza = SURVEY_INDUSTRIES.find((i) => i.id === survey?.industry_id)?.name

  return (
    <div className="grid gap-8">
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Skrót konta">
        <Kafel href="/konto/dokumenty" liczba={zakupy} tekst="kupionych dokumentów" />
        <Kafel href="/konto/zamowienia" liczba={zamowienia} tekst="zamówień" />
        <div className="panel p-6">
          <p className="text-3xl font-semibold">{survey?.completed_at ? 'Gotowa' : 'Brak'}</p>
          <p className="text-sm text-tusz-2">ankieta firmy</p>
          <Link to="/konto/ankieta" className="link mt-2 inline-block text-sm font-semibold">{survey?.completed_at ? 'Zmień odpowiedzi' : 'Wypełnij ankietę'}</Link>
        </div>
      </section>

      {!survey?.completed_at && (
        <section className="panel p-6 sm:p-8" aria-labelledby="pol-h">
          <h2 id="pol-h" className="text-2xl">Polecane dla Ciebie</h2>
          <p className="mt-2 max-w-2xl">
            Po wypełnieniu ankiety pokażemy tu dokumenty dopasowane do stanowisk i zagrożeń w Twojej firmie oraz orientacyjną cenę abonamentu BHP.
          </p>
          <Link to="/konto/ankieta" className="btn btn-zielony mt-4">Wypełnij ankietę (3 minuty)</Link>
        </section>
      )}

      {polecane.length > 0 && (
        <section className="panel p-6 sm:p-8" aria-labelledby="pol-h">
          <h2 id="pol-h" className="text-2xl">Polecane dla {company?.name ? company.name : 'Twojej firmy'}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {polecane.map((r) => (
              <li key={r.id} className="rounded-xl border border-linia p-4">
                <p className="font-semibold">{r.title}</p>
                <p className="mt-1 text-sm text-tusz-2">{r.why}</p>
                <Link to="/sklep" search={{ q: r.q }} className="link mt-2 inline-block text-sm font-semibold">Zobacz dokumenty</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {oferta && (
        <section className="panel p-6 sm:p-8" aria-labelledby="abo-h">
          <h2 id="abo-h" className="text-2xl">Abonament BHP dla Twojej firmy</h2>
          {oferta.kind === 'price' ? (
            <>
              <p className="mt-3 text-3xl font-semibold">od {formatPln(oferta.priceNet)} zł <span className="text-base font-normal text-tusz-2">netto / miesiąc</span></p>
              <p className="mt-1 text-sm text-tusz-2">{branza}, {oferta.label}. Cena orientacyjna; ostateczną ustalamy po rozmowie.</p>
            </>
          ) : (
            <p className="mt-3">{oferta.label}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/obsluga-bhp" search={{ branza: survey?.industry_id }} className="btn btn-obrys">Zobacz zakres obsługi</Link>
            <Link to="/kontakt" hash="konsultacja" className="btn btn-zielony">Umów rozmowę</Link>
          </div>
        </section>
      )}

      <p className="text-sm text-tusz-2">
        Pytania? Napisz na <a className="link" href={`mailto:${site.emails.main}`}>{site.emails.main}</a>.
      </p>
    </div>
  )
}

function Kafel({ href, liczba, tekst }: { href: '/konto/dokumenty' | '/konto/zamowienia'; liczba: number | null; tekst: string }) {
  return (
    <Link to={href} className="panel block p-6 no-underline">
      <p className="text-3xl font-semibold">{liczba ?? '…'}</p>
      <p className="text-sm text-tusz-2">{tekst}</p>
    </Link>
  )
}
