import { useState, type FormEvent } from 'react'
import { site } from '../../config/site'
import { kontoClient } from '../../lib/konto'
import { requestLoginLink } from '../../server/account'

export function Logowanie({ info }: { info?: string }) {
  const [wyslano, setWyslano] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(info ?? null)
  const [sending, setSending] = useState<'link' | 'haslo' | null>(null)

  async function link(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email') ?? '')
    setError(null)
    setSending('link')
    try {
      const result = await requestLoginLink({ data: { email, website: String(form.get('website') ?? '') } })
      if (result.ok) setWyslano(email)
      else
        setError(
          result.error === 'invalid'
            ? 'Podaj poprawny adres e-mail.'
            : result.error === 'limit'
              ? 'Za dużo prób. Spróbuj za godzinę.'
              : `Nie udało się wysłać linku. Napisz na ${site.emails.main}.`,
        )
    } catch {
      setError(`Nie udało się wysłać linku. Napisz na ${site.emails.main}.`)
    } finally {
      setSending(null)
    }
  }

  async function haslo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setError(null)
    setSending('haslo')
    const { error } = await kontoClient().auth.signInWithPassword({
      email: String(form.get('email') ?? ''),
      password: String(form.get('password') ?? ''),
    })
    setSending(null)
    if (error) setError('Nieprawidłowy e-mail lub hasło. Jeśli nie masz hasła, zaloguj się linkiem.')
  }

  return (
    <div className="mt-8 grid gap-6 md:grid-cols-2">
      <p className="text-lg text-tusz-2 md:col-span-2">
        Konto zakładamy automatycznie przy pierwszym zakupie, na adres e-mail z zamówienia. Tu pobierzesz kupione dokumenty
        i faktury.
      </p>
      <form className="panel grid content-start gap-3 p-6 sm:p-8" onSubmit={link}>
        <h2 className="text-xl">Zaloguj się linkiem</h2>
        {wyslano ? (
          <p role="status" className="rounded-xl bg-znak-jasny p-4">
            Wysłaliśmy link logowania na {wyslano}. Sprawdź skrzynkę (także spam). Link działa przez godzinę.
          </p>
        ) : (
          <>
            <label htmlFor="k-email" className="text-sm font-semibold">E-mail</label>
            <input id="k-email" name="email" type="email" required autoComplete="email" className="pole w-full" />
            <div aria-hidden="true" className="hidden">
              <input name="website" tabIndex={-1} autoComplete="off" />
            </div>
            <button type="submit" className="btn btn-glowny justify-self-start" disabled={sending !== null}>
              {sending === 'link' ? 'Wysyłam…' : 'Wyślij link logowania'}
            </button>
          </>
        )}
      </form>
      <form className="panel grid content-start gap-3 p-6 sm:p-8" onSubmit={haslo}>
        <h2 className="text-xl">Zaloguj się hasłem</h2>
        <label htmlFor="k-email2" className="text-sm font-semibold">E-mail</label>
        <input id="k-email2" name="email" type="email" required autoComplete="username" className="pole w-full" />
        <label htmlFor="k-pass" className="text-sm font-semibold">Hasło</label>
        <input id="k-pass" name="password" type="password" required autoComplete="current-password" className="pole w-full" />
        <button type="submit" className="btn btn-obrys justify-self-start" disabled={sending !== null}>
          {sending === 'haslo' ? 'Logowanie…' : 'Zaloguj'}
        </button>
      </form>
      {error && <p role="alert" className="font-semibold text-blad md:col-span-2">{error}</p>}
    </div>
  )
}
