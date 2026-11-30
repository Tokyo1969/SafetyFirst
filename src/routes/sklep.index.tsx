import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { PageHero } from '../components/blocks'
import { ProductRow, ShopSoon } from '../components/shop'
import { site } from '../config/site'
import type { Area } from '../lib/admin'
import { useShopEnabled } from '../lib/cart'
import { pageHead } from '../lib/seo'
import { getCatalog, type CatalogCategory, type CatalogProduct } from '../server/shop'

type Search = { kategoria?: string; q?: string; wszystkie?: boolean }

const PAGE = 30
const KIDS_PREVIEW = 4
const AREA_GROUPS: { area: Area; title: string }[] = [
  { area: 'bhp', title: 'Dokumenty BHP' },
  { area: 'os', title: 'Ochrona środowiska' },
  { area: 'both', title: 'BHP i ochrona środowiska' },
]

// Sklep z dokumentami (decyzja 8.11.2026: na start tylko dokumenty i pakiety, tylko z wlaczonych kategorii).
// Uklad (30.11.2026): dzialy (kategorie bez rodzica) -> podkategorie -> kompaktowa lista dokumentow, drzewo z `parent_id`.
// Do wlaczenia site.payments.enabled widoczny tylko w podgladzie (?platnosci=1), noindex i poza sitemap.
export const Route = createFileRoute('/sklep/')({
  validateSearch: (search: Record<string, unknown>): Search => ({
    ...(typeof search.kategoria === 'string' && /^[a-z0-9-]{1,120}$/.test(search.kategoria) ? { kategoria: search.kategoria } : {}),
    ...(typeof search.q === 'string' && search.q.trim() ? { q: search.q.slice(0, 80) } : {}),
    ...(search.wszystkie === true || search.wszystkie === 1 || search.wszystkie === '1' || search.wszystkie === 'true'
      ? { wszystkie: true }
      : {}),
  }),
  loader: () => getCatalog(),
  head: () =>
    pageHead({
      title: 'Sklep z dokumentami BHP i ochrony środowiska – Safety First',
      description:
        'Gotowe wzory dokumentów BHP i ochrony środowiska do pobrania: karty, instrukcje, procedury, rejestry i pakiety. Faktura VAT, pobieranie od razu po zapłacie.',
      path: '/sklep',
      noindex: !site.payments.enabled,
    }),
  component: Sklep,
})

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
}

function documents(n: number): string {
  if (n === 1) return '1 dokument'
  const last = n % 10
  const teen = n % 100 >= 12 && n % 100 <= 14
  return `${n} ${last >= 2 && last <= 4 && !teen ? 'dokumenty' : 'dokumentów'}`
}

function Sklep() {
  const enabled = useShopEnabled()
  const { categories, products } = Route.useLoaderData()
  const { kategoria, q, wszystkie } = Route.useSearch()
  const navigate = useNavigate({ from: '/sklep/' })
  const [query, setQuery] = useState(q ?? '')

  const tree = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]))
    const kids = new Map<string, CatalogCategory[]>()
    for (const c of categories) {
      if (c.parent_id) kids.set(c.parent_id, [...(kids.get(c.parent_id) ?? []), c])
    }
    return { byId, kids, roots: categories.filter((c) => !c.parent_id) }
  }, [categories])

  const current = categories.find((c) => c.slug === kategoria)
  const subcategories = current ? (tree.kids.get(current.id) ?? []) : []
  const searching = normalize(q ?? '').trim().length > 0

  const ancestors = useMemo(() => {
    const chain: CatalogCategory[] = []
    let node = current ? tree.byId.get(current.parent_id ?? '') : undefined
    while (node && chain.length < 6) {
      chain.unshift(node)
      node = node.parent_id ? tree.byId.get(node.parent_id) : undefined
    }
    return chain
  }, [current, tree])

  // Dokumenty do pokazania: w dziale tylko jego wlasne (albo z podkategoriami po ?wszystkie), przy szukaniu caly zakres.
  const visible = useMemo(() => {
    if (!current && !searching) return []
    let scope: Set<string> | null = null
    if (current) {
      scope = new Set([current.id])
      if (searching || wszystkie) {
        const stack = [current.id]
        while (stack.length) {
          for (const child of tree.kids.get(stack.pop() as string) ?? []) {
            scope.add(child.id)
            stack.push(child.id)
          }
        }
      }
    }
    const words = normalize(q ?? '').split(/\s+/).filter(Boolean)
    return products.filter((p) => {
      if (scope && !scope.has(p.category_id)) return false
      if (!words.length) return true
      const text = normalize(`${p.title} ${p.short_description ?? ''} ${p.doc_type ?? ''} ${p.sku}`)
      return words.every((w) => text.includes(w))
    })
  }, [products, current, searching, wszystkie, q, tree])

  function setSearch(next: Search) {
    void navigate({ search: (s) => ({ ...s, ...next }), replace: true, resetScroll: false })
  }

  const showPath = searching || Boolean(wszystkie)
  const pathOf = (p: CatalogProduct) => {
    const cat = tree.byId.get(p.category_id)
    if (!cat) return undefined
    const parent = cat.parent_id ? tree.byId.get(cat.parent_id) : undefined
    return parent ? `${parent.name} › ${cat.name}` : cat.name
  }

  const heading = searching
    ? current
      ? `Wyniki w dziale: ${current.name}`
      : 'Wyniki wyszukiwania'
    : current
      ? current.name
      : null
  const ownDocsHeading = current && subcategories.length > 0 && !searching

  return (
    <main>
      <PageHero
        crumb="Sklep"
        title="Dokumenty do pobrania"
        lead="Gotowe wzory dokumentów BHP i ochrony środowiska przygotowane przez specjalistę. Płacisz online, pobierasz od razu po zapłacie w zakładce Moje zakupy, fakturę VAT dostajesz e-mailem."
      />
      <section className="sekcja bg-znak-jasny/40">
        <div className="kontener">
          {!enabled ? (
            <div className="max-w-2xl">
              <ShopSoon />
            </div>
          ) : (
            <>
              <form
                role="search"
                className="flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault()
                  setSearch({ q: query.trim() || undefined })
                }}
              >
                <div className="flex-1">
                  <label htmlFor="sklep-szukaj" className="block text-sm font-semibold">
                    Szukaj w {products.length} dokumentach
                  </label>
                  <input
                    id="sklep-szukaj"
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      if (!e.target.value) setSearch({ q: undefined })
                    }}
                    placeholder="np. ocena ryzyka spawacza, apteczka, instrukcja"
                    className="pole mt-1 w-full"
                  />
                </div>
                <button type="submit" className="btn btn-glowny">Szukaj</button>
              </form>

              {(current || searching) && (
                <nav aria-label="Ścieżka w sklepie" className="mt-8 text-sm">
                  <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-tusz-2">
                    <li>
                      <Link
                        to="/sklep"
                        search={{}}
                        className="link"
                        onClick={() => setQuery('')}
                      >
                        Sklep
                      </Link>
                    </li>
                    {ancestors.map((a) => (
                      <li key={a.id} className="flex items-center gap-2">
                        <span aria-hidden="true">›</span>
                        <Link to="/sklep" search={{ kategoria: a.slug }} className="link" onClick={() => setQuery('')}>
                          {a.name}
                        </Link>
                      </li>
                    ))}
                    {current && (
                      <li className="flex items-center gap-2" aria-current="page">
                        <span aria-hidden="true">›</span>
                        <span className="font-semibold text-tusz">{current.name}</span>
                      </li>
                    )}
                  </ol>
                </nav>
              )}

              {!current && !searching && <Departments roots={tree.roots} kids={tree.kids} />}

              {(current || searching) && (
                <div className="mt-4">
                  {heading && (
                    <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-znak-pasek px-6 py-4 sm:px-7">
                      <h2 className="text-2xl">{heading}</h2>
                      {(searching || (current && subcategories.length === 0)) && (
                        <p className="text-sm text-tusz-2" aria-live="polite">
                          {documents(visible.length)}
                          {q ? ` dla „${q}”` : ''}
                        </p>
                      )}
                    </div>
                  )}
                  {current?.description && !searching && <p className="mt-3 max-w-3xl px-1 text-tusz-2">{current.description}</p>}
                  {searching && current && (
                    <p className="mt-2 text-sm text-tusz-2">
                      Szukamy tylko w tym dziale.{' '}
                      <button type="button" className="link font-semibold" onClick={() => setSearch({ kategoria: undefined, wszystkie: undefined })}>
                        Szukaj w całym sklepie
                      </button>
                    </p>
                  )}

                  {!searching && subcategories.length > 0 && (
                    <ul className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3 lg:gap-8">
                      {subcategories.map((c) => (
                        <li key={c.id}>
                          <CategoryTile category={c} kids={tree.kids.get(c.id) ?? []} />
                        </li>
                      ))}
                    </ul>
                  )}

                  {ownDocsHeading && visible.length > 0 && (
                    <div className="mt-12 flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-znak-pasek px-6 py-3 sm:px-7">
                      <h3 className="text-xl">{wszystkie ? `Wszystkie dokumenty w dziale (${visible.length})` : `Dokumenty w tym dziale (${visible.length})`}</h3>
                      <button type="button" className="link text-sm font-semibold" onClick={() => setSearch({ wszystkie: wszystkie ? undefined : true })}>
                        {wszystkie ? 'Pokaż tylko dokumenty z tego poziomu' : `Pokaż też dokumenty z podkategorii (${current.total})`}
                      </button>
                    </div>
                  )}
                  {ownDocsHeading && visible.length === 0 && !wszystkie && current.total > 0 && (
                    <p className="mt-8 text-sm text-tusz-2">
                      Dokumenty tego działu są w podkategoriach powyżej.
                    </p>
                  )}

                  {visible.length === 0 && (searching || subcategories.length === 0) ? (
                    <div className="mt-6 rounded-2xl bg-mgla p-6">
                      <p className="font-semibold">Nie znaleźliśmy dokumentu{q ? ` dla „${q}”` : ' w tej kategorii'}.</p>
                      <p className="mt-2">
                        Spróbuj innego słowa albo{' '}
                        <Link to="/sklep" search={{}} className="link font-semibold" onClick={() => setQuery('')}>
                          wróć do działów
                        </Link>
                        . Nie ma tego, czego szukasz?{' '}
                        <Link to="/kontakt" hash="konsultacja" className="link">Napisz do nas</Link>, przygotujemy dokument dla Twojej firmy.
                      </p>
                    </div>
                  ) : (
                    visible.length > 0 && (
                      <ProductList
                        key={`${kategoria ?? ''}|${q ?? ''}|${wszystkie ? 1 : 0}`}
                        items={visible}
                        showPath={showPath}
                        pathOf={pathOf}
                      />
                    )
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function ProductList({
  items,
  showPath,
  pathOf,
}: {
  items: CatalogProduct[]
  showPath: boolean
  pathOf: (p: CatalogProduct) => string | undefined
}) {
  const [limit, setLimit] = useState(PAGE)
  return (
    <>
      <ul className="mt-5 grid gap-4">
        {items.slice(0, limit).map((p) => (
          <li key={p.id}>
            <ProductRow product={p} path={showPath ? pathOf(p) : undefined} />
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <div className="mt-8 text-center">
          <button type="button" className="btn btn-obrys" onClick={() => setLimit((l) => l + PAGE)}>
            Pokaż więcej ({items.length - limit})
          </button>
        </div>
      )}
    </>
  )
}

function Departments({ roots, kids }: { roots: CatalogCategory[]; kids: Map<string, CatalogCategory[]> }) {
  const groups = AREA_GROUPS.map((g) => ({ ...g, list: roots.filter((c) => c.area === g.area) })).filter((g) => g.list.length)
  if (!groups.length) {
    return <p className="mt-8">Sklep jest w przygotowaniu. Zajrzyj do nas wkrótce.</p>
  }
  return (
    <div className="mt-10 grid gap-12">
      {groups.map((g) => (
        <section key={g.area} aria-label={g.title}>
          {groups.length > 1 && <h2 className="rounded-2xl bg-znak-pasek px-6 py-3 text-2xl sm:px-7">{g.title}</h2>}
          <ul className={`${groups.length > 1 ? 'mt-4' : ''} grid gap-6 sm:grid-cols-2 xl:grid-cols-3 lg:gap-8`}>
            {g.list.map((c) => (
              <li key={c.id}>
                <CategoryTile category={c} kids={kids.get(c.id) ?? []} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function CategoryTile({ category, kids }: { category: CatalogCategory; kids: CatalogCategory[] }) {
  const top = [...kids].sort((a, b) => b.total - a.total).slice(0, KIDS_PREVIEW)
  const rest = kids.length - top.length
  return (
    <article className="panel flex h-full flex-col overflow-hidden">
      <header className="bg-znak-pasek px-6 py-5 sm:px-7">
        <h3 className="text-xl leading-snug">
          <Link to="/sklep" search={{ kategoria: category.slug }} className="hover:text-znak hover:underline">
            {category.name}
          </Link>
        </h3>
        <p className="mt-1 text-sm font-semibold text-znak-ciemny">{documents(category.total)}</p>
      </header>
      <div className="flex flex-1 flex-col px-6 pt-5 pb-6 sm:px-7">
        {category.description && <p className="line-clamp-3 text-sm text-tusz-2">{category.description}</p>}
        {top.length > 0 && (
          <ul className={`${category.description ? 'mt-4 border-t border-linia pt-3 ' : ''}grid gap-1 text-sm`}>
            {top.map((k) => (
              <li key={k.id}>
                <Link
                  to="/sklep"
                  search={{ kategoria: k.slug }}
                  className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-mgla"
                >
                  <span>{k.name}</span>
                  <span className="shrink-0 text-tusz-2">{k.total}</span>
                </Link>
              </li>
            ))}
            {rest > 0 && <li className="px-2 py-1 text-tusz-2">i jeszcze {rest} {rest === 1 ? 'podkategoria' : rest < 5 ? 'podkategorie' : 'podkategorii'}</li>}
          </ul>
        )}
        <div className="mt-auto pt-5">
          <Link to="/sklep" search={{ kategoria: category.slug }} className="btn btn-obrys min-h-11 px-5">
            {kids.length > 0 ? 'Zobacz dział' : 'Zobacz dokumenty'}
          </Link>
        </div>
      </div>
    </article>
  )
}
