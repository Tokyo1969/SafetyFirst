import { Link, createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { site } from '../config/site'
import { kontoClient } from '../lib/konto'
import { dataPl } from '../lib/konto-ctx'
import { type ProductType } from '../lib/shop'

export const Route = createFileRoute('/konto/dokumenty')({ component: Dokumenty })

type Uprawnienie = {
  id: string
  product_id: string
  granted_at: string
  download_limit: number | null
  products: { title: string; type: ProductType; edition: string | null; short_description: string | null } | null
  order_items: { orders: { order_number: string } | null } | null
}

function Dokumenty() {
  const [uprawnienia, setUprawnienia] = useState<Uprawnienie[] | null>(null)
  const [pobrania, setPobrania] = useState<Record<string, number>>({})
  const [limitDomyslny, setLimitDomyslny] = useState(10)
  const [error, setError] = useState<string | null>(null)
  const [wTrakcie, setWTrakcie] = useState<string | null>(null)
  const [komunikat, setKomunikat] = useState<{ id: string; text: string } | null>(null)

  const wczytaj = useCallback(async () => {
    const supabase = kontoClient()
    const [u, d, s] = await Promise.all([
      supabase
        .from('entitlements')
        .select('id,product_id,granted_at,download_limit,products(title,type,edition,short_description),order_items(orders(order_number))')
        .is('revoked_at', null)
        .order('granted_at', { ascending: false }),
      supabase.from('download_log').select('product_id'),
      supabase.from('app_settings').select('max_downloads_per_item').maybeSingle(),
    ])
    if (u.error) return setError('Nie udało się wczytać zakupów. Odśwież stronę.')
    setUprawnienia(u.data as unknown as Uprawnienie[])
    const count: Record<string, number> = {}
    for (const row of (d.data ?? []) as { product_id: string | null }[]) if (row.product_id) count[row.product_id] = (count[row.product_id] ?? 0) + 1
    setPobrania(count)
    if (s.data) setLimitDomyslny(s.data.max_downloads_per_item)
  }, [])

  useEffect(() => {
    wczytaj()
  }, [wczytaj])

  async function pobierz(u: Uprawnienie) {
    setKomunikat(null)
    setWTrakcie(u.id)
    try {
      const { data } = await kontoClient().auth.getSession()
      const response = await fetch('/api/konto/pobierz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
        body: JSON.stringify({ productId: u.product_id }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        setKomunikat({
          id: u.id,
          text:
            body.error === 'limit'
              ? `Limit pobrań został wykorzystany. Napisz na ${site.emails.main}, jeśli potrzebujesz pobrać plik ponownie.`
              : body.error === 'unauthorized'
                ? 'Sesja wygasła. Zaloguj się ponownie.'
                : body.error === 'no_file'
                  ? 'Plik jest w przygotowaniu. Poinformujemy, gdy będzie dostępny.'
                  : `Nie udało się pobrać pliku. Napisz na ${site.emails.main}.`,
        })
        return
      }
      const blob = await response.blob()
      const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'dokument'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      await wczytaj()
    } catch {
      setKomunikat({ id: u.id, text: `Nie udało się pobrać pliku. Napisz na ${site.emails.main}.` })
    } finally {
      setWTrakcie(null)
    }
  }

  const [szukaj, setSzukaj] = useState('')
  const widoczne = useMemo(() => {
    const q = szukaj.trim().toLowerCase()
    return (uprawnienia ?? []).filter((u) => !q || (u.products?.title ?? '').toLowerCase().includes(q))
  }, [uprawnienia, szukaj])

  return (
    <div className="grid gap-10">
      <section aria-labelledby="zakupy-h">
        <h2 id="zakupy-h" className="text-2xl">Dokumenty i szkolenia</h2>
        {error && <p role="alert" className="mt-4 font-semibold text-blad">{error}</p>}
        {!uprawnienia && !error && <p className="mt-4">Ładowanie…</p>}
        {uprawnienia && uprawnienia.length > 3 && (
          <div className="mt-4">
            <label htmlFor="dok-szukaj" className="block text-sm font-semibold">Szukaj w zakupionych dokumentach</label>
            <input id="dok-szukaj" className="pole mt-1 w-full max-w-md" value={szukaj} onChange={(e) => setSzukaj(e.target.value)} />
          </div>
        )}
        {uprawnienia && uprawnienia.length === 0 && (
          <p className="mt-4">
            Nie masz jeszcze zakupów. Dokumenty pojawią się tu po opłaceniu zamówienia.
          </p>
        )}
        <ul className="mt-4 grid gap-4">
          {widoczne.map((u) => {
            const limit = u.download_limit ?? limitDomyslny
            const uzyte = pobrania[u.product_id] ?? 0
            const szkolenie = u.products?.type === 'training_online'
            return (
              <li key={u.id} className="panel p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg">{u.products?.title ?? 'Produkt'}</h3>
                    <p className="text-sm text-tusz-2">
                      {u.products?.edition ? `Wydanie ${u.products.edition} · ` : ''}
                      Zakup {dataPl(u.granted_at)}
                      {u.order_items?.orders ? ` · zamówienie ${u.order_items.orders.order_number}` : ''}
                    </p>
                  </div>
                  {szkolenie ? (
                    <p className="text-sm">Dostęp do szkolenia przekażemy e-mailem.</p>
                  ) : (
                    <div className="text-right">
                      <button type="button" className="btn btn-zielony" disabled={wTrakcie === u.id || uzyte >= limit} onClick={() => pobierz(u)}>
                        {wTrakcie === u.id ? 'Przygotowuję…' : 'Pobierz'}
                      </button>
                      <p className="mt-1 text-xs text-tusz-2">Pobrano {uzyte} z {limit}</p>
                    </div>
                  )}
                </div>
                {komunikat?.id === u.id && <p role="alert" className="mt-3 font-semibold text-blad">{komunikat.text}</p>}
              </li>
            )
          })}
        </ul>
        <p className="mt-4 text-sm text-tusz-2">
          Pobierany plik PDF ma w stopce nazwę nabywcy i numer zamówienia. Zasady licencji i pobrań opisują §6 i §7{' '}
          <Link to="/regulamin" className="link">Regulaminu</Link>.
        </p>
      </section>
    </div>
  )
}
