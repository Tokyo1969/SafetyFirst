import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { kontoClient } from '../../lib/konto'
import { inviteMember, listMembers, removeMember, updateMember, type Member, type Role } from '../../server/members'

// Uzytkownicy firmy (tylko wlasciciel): zaproszenia, rola i zakres dzialow. Dzialy to wolny tekst zgodny z polem
// "Dzial" przy pracowniku; pusty zakres = wszyscy pracownicy firmy.
const ROLE_LABEL: Record<Member['role'], string> = { owner: 'Właściciel', manager: 'Zarządzanie (edycja w swoich działach)', viewer: 'Podgląd' }
const ERRORS: Record<string, string> = {
  exists: 'Ten adres ma już własne konto w sklepie, więc nie można go dodać do firmy. Użyj innego adresu.',
  invalid: 'Niepoprawny adres e-mail.',
  not_configured: 'Wysyłka maili nie jest skonfigurowana.',
  mail: 'Użytkownik został dodany, ale nie udało się wysłać maila z linkiem. Poproś go o logowanie linkiem na stronie Konta.',
}

async function token(): Promise<string> {
  const { data } = await kontoClient().auth.getSession()
  return data.session?.access_token ?? ''
}
const parseDepartments = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean)

export function Uzytkownicy() {
  const [members, setMembers] = useState<Member[] | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('manager')
  const [departments, setDepartments] = useState('')
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const r = await listMembers({ data: { accessToken: await token() } })
    if (r.ok) setMembers(r.members)
    else setError('Nie udało się wczytać użytkowników.')
  }, [])
  useEffect(() => {
    load()
  }, [load])

  async function zapros(e: FormEvent) {
    e.preventDefault()
    setInfo(null)
    setError(null)
    setBusy(true)
    const r = await inviteMember({ data: { accessToken: await token(), email, role, departments: parseDepartments(departments) } })
    setBusy(false)
    if (!r.ok) return setError(ERRORS[r.error] ?? 'Nie udało się dodać użytkownika.')
    setInfo('Użytkownik dodany. Wysłaliśmy mu link do logowania.')
    setEmail('')
    setDepartments('')
    await load()
  }

  async function zmien(m: Member, nextRole: Role, nextDepartments: string) {
    setError(null)
    const r = await updateMember({ data: { accessToken: await token(), userId: m.user_id, role: nextRole, departments: parseDepartments(nextDepartments) } })
    if (!r.ok) return setError('Nie udało się zmienić uprawnień.')
    await load()
  }

  async function usun(m: Member) {
    if (!window.confirm(`Odebrać dostęp użytkownikowi ${m.email}?`)) return
    const r = await removeMember({ data: { accessToken: await token(), userId: m.user_id } })
    if (!r.ok) return setError('Nie udało się usunąć użytkownika.')
    await load()
  }

  return (
    <section className="panel p-6 sm:p-8" aria-labelledby="uzyt-h">
      <h2 id="uzyt-h" className="text-2xl">Użytkownicy firmy</h2>
      <p className="mt-2 max-w-2xl text-sm text-tusz-2">
        Dodaj osoby, które mają pracować w panelu. Rola „Zarządzanie” pozwala edytować pracowników i szkolenia, „Podgląd” tylko je oglądać.
        Wpisz działy po przecinku, żeby ograniczyć dostęp do wybranych działów (puste = wszyscy pracownicy). Zamówienia, faktury i dokumenty widzi tylko właściciel.
      </p>
      {members && (
        <ul className="mt-4 grid gap-3">
          {members.map((m) => (
            <MemberRow key={m.user_id} m={m} onSave={zmien} onRemove={usun} />
          ))}
        </ul>
      )}
      <form className="mt-6 grid gap-3 border-t border-linia pt-5 md:grid-cols-4" onSubmit={zapros}>
        <div className="md:col-span-2">
          <label htmlFor="inv-email" className="block text-sm font-semibold">E-mail nowego użytkownika</label>
          <input id="inv-email" type="email" required className="pole mt-1 w-full" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="inv-role" className="block text-sm font-semibold">Rola</label>
          <select id="inv-role" className="pole mt-1 w-full" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="manager">Zarządzanie</option>
            <option value="viewer">Podgląd</option>
          </select>
        </div>
        <div>
          <label htmlFor="inv-dep" className="block text-sm font-semibold">Działy (opcjonalnie)</label>
          <input id="inv-dep" className="pole mt-1 w-full" placeholder="np. Produkcja, Magazyn" value={departments} onChange={(e) => setDepartments(e.target.value)} />
        </div>
        <div className="flex items-center gap-4 md:col-span-4">
          <button type="submit" className="btn btn-zielony" disabled={busy}>{busy ? 'Dodaję…' : 'Dodaj i wyślij link'}</button>
          {info && <p role="status" className="font-semibold text-znak">{info}</p>}
          {error && <p role="alert" className="font-semibold text-blad">{error}</p>}
        </div>
      </form>
    </section>
  )
}

function MemberRow({ m, onSave, onRemove }: { m: Member; onSave: (m: Member, role: Role, departments: string) => Promise<void>; onRemove: (m: Member) => Promise<void> }) {
  const [role, setRole] = useState<Role>(m.role === 'viewer' ? 'viewer' : 'manager')
  const [deps, setDeps] = useState((m.departments ?? []).join(', '))
  const owner = m.role === 'owner'
  return (
    <li className="flex flex-wrap items-end gap-3 rounded-xl border border-linia p-4">
      <div className="min-w-[14rem] flex-1">
        <p className="font-semibold">{m.email}{m.self ? ' (Ty)' : ''}</p>
        <p className="text-sm text-tusz-2">{owner ? ROLE_LABEL.owner : m.departments?.length ? `Działy: ${m.departments.join(', ')}` : 'Wszystkie działy'}</p>
      </div>
      {!owner && (
        <>
          <select aria-label={`Rola ${m.email}`} className="pole" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="manager">Zarządzanie</option>
            <option value="viewer">Podgląd</option>
          </select>
          <input aria-label={`Działy ${m.email}`} className="pole" placeholder="Działy" value={deps} onChange={(e) => setDeps(e.target.value)} />
          <button type="button" className="btn btn-obrys" onClick={() => onSave(m, role, deps)}>Zapisz</button>
          <button type="button" className="link text-blad" onClick={() => onRemove(m)}>Odbierz dostęp</button>
        </>
      )}
    </li>
  )
}
