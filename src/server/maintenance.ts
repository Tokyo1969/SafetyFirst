import { site } from '../config/site'

// Tryb przerwy: plansza 503 zamiast calej strony. Wyjatki, zeby nic nie przestalo dzialac w tle:
// panel /admin i server functions (/_serverFn). Webhook Stripe, pobieranie i cron obsluguje server.ts przed ta funkcja.
const ALLOWED = [/^\/admin(\/|$)/, /^\/_serverFn(\/|$)/]

export function maintenanceResponse(path: string): Response | null {
  if (!site.maintenance.enabled || ALLOWED.some((re) => re.test(path))) return null
  const html = `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${site.brand} – strona chwilowo niedostępna</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f5f7;color:#1d2b3e;font:18px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{width:min(36rem,calc(100% - 2rem));background:#fff;border-radius:1.25rem;overflow:hidden;box-shadow:0 12px 32px -18px rgb(29 43 62/.35)}
.tasma{height:.75rem;background:repeating-linear-gradient(-45deg,#ffc72c 0 14px,#1d2b3e 14px 28px)}
.tresc{padding:2rem 2rem 2.25rem}h1{margin:0 0 .75rem;font-size:1.75rem;line-height:1.25}p{margin:.5rem 0}
a{color:#237033;font-weight:600}.marka{font-weight:700;letter-spacing:.02em;margin-bottom:1rem}
</style></head><body><main><div class="tasma"></div><div class="tresc">
<div class="marka">${site.brand}</div>
<h1>Strona jest chwilowo niedostępna</h1>
<p>Pracujemy nad nią i wkrótce wrócimy. W sprawach BHP i ochrony środowiska skontaktuj się z nami bezpośrednio.</p>
<p><a href="mailto:${site.emails.main}">${site.emails.main}</a><br><a href="${site.phone.href}">${site.phone.display}</a></p>
</div></main></body></html>`
  return new Response(html, {
    status: 503,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'retry-after': '3600',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  })
}
