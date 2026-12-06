import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { ImageOff, PackageOpen, SearchX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, errorDetail } from '../api'
import { faPrice } from '../format'
import { searchAllowed, SEARCH_HINT } from '../search'
import { priceShortLabels } from '../prices'
import { OfflineBanner } from '../components/OfflineBanner'

/** Exactly what the public API returns (D88). */
interface CatalogProduct {
  id: number
  name: string
  image: string | null
  retail_price: number
  wholesale_price: number | null
}

interface CatalogProducts {
  items: CatalogProduct[]
  next_cursor: string | null
}

const TITLE = 'کاتالوگ محصولات'
const SEARCH_DELAY = 300 // milliseconds of quiet typing before the search runs
const SEARCH_MAX = 100 // the API's limit for `q`
const notice = 'flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center'
const noticeText = 'text-sm leading-7 text-slate-600 dark:text-text-dark'
const noticeIcon = 'mb-4 text-accent-strong dark:text-accent'

function useCatalog(search: string) {
  return useInfiniteQuery({
    queryKey: ['catalog', search],
    enabled: searchAllowed(search),
    queryFn: async ({ pageParam }) =>
      (
        await api.get<CatalogProducts>('/public/products', {
          params: { q: search || undefined, cursor: pageParam ?? undefined },
        })
      ).data,
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next_cursor,
    // Keep the previous results on screen while the next search loads.
    placeholderData: searchAllowed(search) ? keepPreviousData : undefined,
  })
}

/** The public price list: no login, no navigation, and no way into the app (D88). */
export function CatalogPage() {
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const query = useCatalog(search)
  const shortSearch = !searchAllowed(text) || !searchAllowed(search)
  const products = query.data?.pages.flatMap((page) => page.items) ?? []

  useEffect(() => {
    document.title = TITLE
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), SEARCH_DELAY)
    return () => clearTimeout(timer)
  }, [text])

  // Switched off by the Admin: a short message and nothing else (D164).
  if (query.isError && errorDetail(query.error).code === 'catalog_unavailable') {
    return (
      <main className={`${notice} min-h-dvh`}>
        <OfflineBanner />
        <PackageOpen size={36} className={noticeIcon} aria-hidden="true" />
        <h1 className="text-lg font-bold">{TITLE}</h1>
        <p className={`${noticeText} mt-2`}>کاتالوگ در حال حاضر در دسترس نیست.</p>
      </main>
    )
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-surface-light pt-[env(safe-area-inset-top)] dark:border-text-dark/15 dark:bg-charcoal">
        <OfflineBanner />
        <div className="mx-auto max-w-5xl px-4 py-3">
          <h1 className="text-lg font-bold">{TITLE}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-text-dark">قیمت‌ها به تومان</p>
          <div role="search" className="mt-2">
            <label htmlFor="catalog-search" className="sr-only">
              جستجوی محصول
            </label>
            <input
              id="catalog-search"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={SEARCH_MAX}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="نام یا قیمت محصول"
              className="field-input"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4">
        {shortSearch ? (
          <p role="status" className={`${notice} ${noticeText}`}>
            {SEARCH_HINT}
          </p>
        ) : query.isPending ? (
          <p role="status" className={`${notice} ${noticeText}`}>
            در حال بارگذاری محصولات…
          </p>
        ) : query.isError ? (
          <div role="alert" className="form-error flex flex-wrap items-center gap-3">
            <span>فهرست محصولات بارگذاری نشد.</span>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-bold underline"
            >
              تلاش دوباره
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className={notice}>
            {search ? (
              <SearchX size={36} className={noticeIcon} aria-hidden="true" />
            ) : (
              <PackageOpen size={36} className={noticeIcon} aria-hidden="true" />
            )}
            <p role="status" className={noticeText}>
              {search ? 'محصولی با این جستجو پیدا نشد.' : 'هنوز محصولی برای نمایش وجود ندارد.'}
            </p>
          </div>
        ) : (
          <>
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {products.map((product) => (
                <li
                  key={product.id}
                  className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal"
                >
                  {product.image ? (
                    // The name is right below, so the picture adds nothing for a screen reader.
                    <img
                      src={product.image}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center bg-slate-100 text-slate-400 dark:bg-text-dark/10 dark:text-text-dark/60">
                      <ImageOff size={32} aria-hidden="true" />
                    </div>
                  )}
                  <div className="p-3">
                    <h2 className="line-clamp-2 text-sm font-bold leading-6">{product.name}</h2>
                    <dl className="mt-2 space-y-1 text-sm">
                      <div>
                        <dt className="text-xs leading-5 text-slate-600 dark:text-text-dark">
                          {priceShortLabels.retail}
                        </dt>
                        <dd className="break-words font-medium tabular-nums">
                          {faPrice(product.retail_price)}
                        </dd>
                      </div>
                      {/* No wholesale price, no line: customers see no empty value (D171). */}
                      {product.wholesale_price != null ? (
                        <div>
                          <dt className="text-xs leading-5 text-slate-600 dark:text-text-dark">
                            {priceShortLabels.wholesale}
                          </dt>
                          <dd className="break-words font-medium tabular-nums">
                            {faPrice(product.wholesale_price)}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                </li>
              ))}
            </ul>
            {query.hasNextPage ? (
              <button
                type="button"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
                className="secondary-button mx-auto mt-4 max-w-xs"
              >
                {query.isFetchingNextPage ? 'در حال بارگذاری…' : 'نمایش بیشتر'}
              </button>
            ) : null}
          </>
        )}
      </main>
    </div>
  )
}
