import { useState, type FormEvent } from 'react'
import { kontoClient } from '../../lib/konto'

export function Haslo() {
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function zapisz(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    const password = String(form.get('password') ?? '')
    setInfo(null)
    setError(null)
    if (password.length < 8) return setError('Hasło: co najmniej 8 znaków.')
    if (password !== String(form.get('password2') ?? '')) return setError('Hasła się różnią.')
    const { error } = await kontoClient().auth.updateUser({ password })
    if (error) return setError('Nie udało się ustawić hasła. Spróbuj innego hasła.')
    formEl.reset()
    setInfo('Hasło ustawione. Możesz logować się hasłem.')
  }

  return (
    <form className="panel grid gap-4 p-6 sm:p-8 md:grid-cols-2" onSubmit={zapisz} aria-labelledby="haslo-h">
      <h2 id="haslo-h" className="text-2xl md:col-span-2">Hasło</h2>
      <div>
        <label htmlFor="h-1" className="block text-sm font-semibold">Nowe hasło</label>
        <input id="h-1" name="password" type="password" autoComplete="new-password" className="pole mt-1 w-full" required />
      </div>
      <div>
        <label htmlFor="h-2" className="block text-sm font-semibold">Powtórz hasło</label>
        <input id="h-2" name="password2" type="password" autoComplete="new-password" className="pole mt-1 w-full" required />
      </div>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <button type="submit" className="btn btn-obrys">Ustaw hasło</button>
        {info && <p role="status" className="font-semibold text-znak">{info}</p>}
        {error && <p role="alert" className="font-semibold text-blad">{error}</p>}
      </div>
    </form>
  )
}
