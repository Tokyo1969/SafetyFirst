import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { kontoClient } from '../lib/konto'
import { dataPl } from '../lib/konto-ctx'
import { formatGrosze } from '../lib/shop'

export const Route = createFileRoute('/konto/zamowienia')({ component: Zamowienia })

type Zamowienie = {
  id: string
  order_number: string
  status: string
  created_at: string
  total_gross_cents: number
  invoice_number: string | null
  invoice_pdf_url: string | null
  order_items: { title: string; quantity: number }[]
}

const STATUS: Record<string, string> = { pending: 'oczekuje na płatność', paid: 'opłacone', failed: 'płatność nieudana', refunded: 'zwrócone', cancelled: 'anulowane' }

function Zamowienia() {
  const [zamowienia, setZamowienia] = useState<Zamowienie[] | null>(null)
  useEffect(() => {
    kontoClient()
      .from('orders')
      .select('id,order_number,status,created_at,total_gross_cents,invoice_number,invoice_pdf_url,order_items(title,quantity)')
      .order('created_at', { ascending: false })
      .then(({ data }) => setZamowienia((data ?? []) as Zamowienie[]))
  }, [])
  return (
    <div className="grid gap-10">
      <section aria-labelledby="zam-h">
        <h2 id="zam-h" className="text-2xl">Zamówienia i faktury</h2>
        {zamowienia && zamowienia.length === 0 && <p className="mt-4">Brak zamówień.</p>}
        <ul className="mt-4 grid gap-3">
          {(zamowienia ?? []).map((z) => (
            <li key={z.id} className="panel flex flex-wrap items-center justify-between gap-4 p-6 text-sm sm:p-8">
              <div>
                <p className="font-semibold">{z.order_number} · {STATUS[z.status] ?? z.status}</p>
                <p className="text-tusz-2">
                  {dataPl(z.created_at)} · {z.order_items.map((i) => `${i.title} × ${i.quantity}`).join(', ')}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold">{formatGrosze(z.total_gross_cents)}</p>
                {z.invoice_pdf_url && (
                  <a href={z.invoice_pdf_url} target="_blank" rel="noreferrer" className="link">{z.invoice_number ?? 'Faktura'} (PDF)</a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
