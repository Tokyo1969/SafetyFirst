import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { kontoClient } from '../../lib/konto'
import { useKonto } from '../../lib/konto-ctx'

// Osoby, ktore zatwierdzaja i sporzadzaja dokumenty firmy (company_people). Trafiaja do spersonalizowanych
// dokumentow (np. gotowe ORZ: "zatwierdzil", "sporzadzil"). Zapis tylko wlasciciel (RLS).
type Kind = 'zatwierdzajacy' | 'sporzadzajacy'
type Person = { id: string; kind: Kind; full_name: string; position: string | null }

const KINDS: { id: Kind; title: string; hint: string }[] = [
  { id: 'zatwierdzajacy', title: 'Osoby zatwierdzające dokumenty', hint: 'Np. pracodawca, członek zarządu. Pierwsza osoba z listy jest domyślną.' },
  { id: 'sporzadzajacy', title: 'Osoby sporządzające dokumenty', hint: 'Np. specjalista ds. BHP, kierownik działu.' },
]

export function Osoby() {
  const { company } = useKonto()
  const [people, setPeople] = useState<Person[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await kontoClient().from('company_people').select('id,kind,full_name,position').order('sort_order').order('created_at')
    if (error) return setError('Nie udało się wczytać osób.')
    setPeople(data as Person[])
  }, [])
  useEffect(() => {
    load()
  }, [load])

  if (!company) return null
  return (
    <section className="panel grid gap-6 p-6 sm:p-8" aria-labelledby="osoby-h">
      <div>
        <h2 id="osoby-h" className="text-2xl">Osoby zatwierdzające i sporządzające</h2>
        <p className="mt-2 max-w-2xl text-sm text-tusz-2">Ich imiona, nazwiska i stanowiska wpiszemy do dokumentów, które dla Ciebie przygotowujemy.</p>
      </div>
      {KINDS.map((k) => (
        <Grupa key={k.id} kind={k} companyId={company.id} list={(people ?? []).filter((p) => p.kind === k.id)} onChange={load} onError={setError} />
      ))}
      {error && <p role="alert" className="font-semibold text-blad">{error}</p>}
    </section>
  )
}

function Grupa({ kind, companyId, list, onChange, onError }: { kind: { id: Kind; title: string; hint: string }; companyId: string; list: Person[]; onChange: () => Promise<void>; onError: (m: string | null) => void }) {
  const [name, setName] = useState('')
  const [position, setPosition] = useState('')

  async function dodaj(e: FormEvent) {
    e.preventDefault()
    onError(null)
    if (name.trim().length < 2) return onError('Podaj imię i nazwisko.')
    const { error } = await kontoClient().from('company_people').insert({
      company_id: companyId,
      kind: kind.id,
      full_name: name.trim(),
      position: position.trim() || null,
      sort_order: list.length,
    })
    if (error) return onError('Nie udało się zapisać osoby.')
    setName('')
    setPosition('')
    await onChange()
  }

  async function usun(id: string) {
    const { error } = await kontoClient().from('company_people').delete().eq('id', id)
    if (error) return onError('Nie udało się usunąć osoby.')
    await onChange()
  }

  return (
    <div>
      <h3 className="text-lg font-semibold">{kind.title}</h3>
      <p className="text-sm text-tusz-2">{kind.hint}</p>
      {list.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {list.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-linia px-4 py-2">
              <span>{p.full_name}{p.position ? `, ${p.position}` : ''}</span>
              <button type="button" className="link text-sm text-blad" onClick={() => usun(p.id)}>Usuń</button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={dodaj}>
        <div>
          <label htmlFor={`os-n-${kind.id}`} className="block text-sm font-semibold">Imię i nazwisko</label>
          <input id={`os-n-${kind.id}`} className="pole mt-1" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`os-p-${kind.id}`} className="block text-sm font-semibold">Stanowisko</label>
          <input id={`os-p-${kind.id}`} className="pole mt-1" value={position} onChange={(e) => setPosition(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-obrys">Dodaj</button>
      </form>
    </div>
  )
}
