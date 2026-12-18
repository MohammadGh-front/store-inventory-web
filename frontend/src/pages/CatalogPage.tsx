import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { ImageOff, MapPin, Package, PackageOpen, Search, SearchX, Tag } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, errorDetail } from '../api'
import { AzinLogo, BaleIcon, InstagramIcon } from '../components/AzinLogo'
import { OfflineBanner } from '../components/OfflineBanner'
import { faPrice } from '../format'
import { priceShortLabels } from '../prices'
import { searchTerm } from '../search'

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
const SUBTITLE = 'قیمت محصولات به تومان می‌باشد'
const ADDRESS = 'بلوار ۱۵ خرداد، سرای حاج حسن، راهرو دوم'
const INSTAGRAM_URL = 'https://www.instagram.com/kharazi.azzin'
const BALE_URL = 'https://ble.ir/kharazi_azin'
const SEARCH_DELAY = 300 // milliseconds of quiet typing before the search runs
const SEARCH_MAX = 100 // the API's limit for `q`
const notice = 'flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center'
const noticeText = 'text-sm leading-7 text-slate-600 dark:text-text-dark'
const noticeIcon = 'mb-4 text-accent-strong dark:text-accent'

function useCatalog(search: string) {
  return useInfiniteQuery({
    queryKey: ['catalog', search],
    queryFn: async ({ pageParam }) =>
      (
        await api.get<CatalogProducts>('/public/products', {
          params: { q: search || undefined, cursor: pageParam ?? undefined },
        })
      ).data,
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.next_cursor,
    // Keep the previous results on screen while the next search loads.
    placeholderData: keepPreviousData,
  })
}

/** Public prices and shop contacts, without account navigation or session lookups (D88). */
export function CatalogPage() {
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const query = useCatalog(search)
  const products = query.data?.pages.flatMap((page) => page.items) ?? []

  useEffect(() => {
    document.title = TITLE
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchTerm(text)), SEARCH_DELAY)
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
      <header className="relative overflow-hidden bg-gradient-to-b from-[#FFF5F9] via-[#FCE7F3] to-[#FBD5E8] pt-[env(safe-area-inset-top)] dark:from-[#261824] dark:via-[#2C1A2B] dark:to-[#1F1722]">
        <OfflineBanner />
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-36 w-full sm:h-44"
        >
          <path
            d="M0,126 C320,38 720,185 1080,92 C1260,46 1365,78 1440,62 L1440,220 L0,220 Z"
            className="fill-[#F9A8D4]/25 dark:fill-[#F472B6]/10"
          />
          <path
            d="M0,164 C300,104 600,208 940,130 C1180,74 1335,134 1440,104 L1440,220 L0,220 Z"
            className="fill-white/40 dark:fill-[#18202C]/40"
          />
        </svg>

        <div className="relative mx-auto max-w-5xl px-4 pb-3 pt-4 sm:px-6 sm:pt-5">
          <div className="text-start">
            <h1 className="text-lg font-bold leading-snug text-charcoal dark:text-white sm:text-2xl">
              {TITLE}
            </h1>
            <p className="mt-1 text-xs leading-6 text-slate-700 dark:text-pink-100/90 sm:text-sm">
              {SUBTITLE}
            </p>
          </div>

          <div className="my-3 flex justify-center sm:my-4">
            <AzinLogo />
          </div>

          <div className="mt-3 flex flex-col items-start gap-2 text-xs text-slate-700 dark:text-pink-50 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:text-sm">
            <p className="flex min-w-0 max-w-full items-start gap-1.5 leading-6">
              <MapPin
                size={17}
                className="mt-1 shrink-0 text-pink-700 dark:text-pink-300"
                aria-hidden="true"
              />
              <span className="min-w-0 break-words font-medium">{ADDRESS}</span>
            </p>

            <div className="flex max-w-full flex-wrap items-center gap-2">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="اینستاگرام خیاطی و خرازی آذین: kharazi.azzin (باز شدن در برگه جدید)"
                className="focus-ring inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-pink-200/90 bg-white/80 px-3 py-1.5 font-medium text-charcoal transition-colors hover:bg-white dark:border-pink-300/20 dark:bg-white/10 dark:text-pink-50 dark:hover:bg-white/15"
              >
                <span className="text-pink-700 dark:text-pink-300">
                  <InstagramIcon />
                </span>
                <bdi dir="ltr" className="min-w-0 break-all">
                  @kharazi.azzin
                </bdi>
              </a>

              <a
                href={BALE_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="کانال بله آذین شاپ (باز شدن در برگه جدید)"
                className="focus-ring inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-pink-200/90 bg-white/80 px-3 py-1.5 font-medium text-charcoal transition-colors hover:bg-white dark:border-pink-300/20 dark:bg-white/10 dark:text-pink-50 dark:hover:bg-white/15"
              >
                <span className="text-pink-700 dark:text-pink-300">
                  <BaleIcon />
                </span>
                <span>کانال بله</span>
              </a>
            </div>
          </div>
        </div>
      </header>

      <main className="pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="sticky top-0 z-10 border-b border-pink-200/70 bg-[#FBD5E8]/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm dark:border-pink-300/15 dark:bg-[#1F1722]/95">
          <div className="mx-auto max-w-5xl px-4 pb-3.5 pt-2 sm:px-6">
            <div role="search" className="relative">
              <label htmlFor="catalog-search" className="sr-only">
                جستجوی محصول
              </label>
              <span className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center text-pink-700 dark:text-pink-300">
                <Search size={19} aria-hidden="true" />
              </span>
              <input
                id="catalog-search"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                maxLength={SEARCH_MAX}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="نام یا قیمت محصول..."
                className="focus-ring block min-h-12 w-full rounded-2xl border border-pink-200/90 bg-white py-2.5 pe-4 ps-11 text-base text-charcoal shadow-sm placeholder:text-slate-600 placeholder:opacity-100 dark:border-text-dark/20 dark:bg-charcoal dark:text-text-dark dark:placeholder:text-slate-300"
              />
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 pt-5 sm:px-6">
          {query.isPending ? (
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
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
                {products.map((product) => (
                  <li
                    key={product.id}
                    className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-sm dark:border-text-dark/15 dark:bg-charcoal sm:p-3"
                  >
                    {product.image ? (
                      // The name is right below, so the picture adds nothing for a screen reader.
                      <div className="aspect-square w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-charcoal-deep">
                        <img
                          src={product.image}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl bg-slate-100 px-2 text-center text-slate-600 dark:bg-charcoal-deep dark:text-text-dark">
                        <ImageOff size={28} aria-hidden="true" />
                        <span className="text-xs font-medium leading-5">تصویر موجود نیست</span>
                      </div>
                    )}
                    <div className="mt-3 flex flex-1 flex-col">
                      <h2 className="line-clamp-2 text-sm font-bold leading-6 text-charcoal dark:text-white sm:text-base">
                        {product.name}
                      </h2>
                      <div className="mt-auto pt-2.5">
                        <div className="border-t border-slate-100 pt-2.5 dark:border-text-dark/15">
                          <dl className="flex flex-wrap items-start justify-between gap-x-2 gap-y-2">
                            <div className="min-w-0">
                              <dt className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-text-dark">
                                <Tag
                                  size={12}
                                  className="shrink-0 text-pink-700 dark:text-pink-300"
                                  aria-hidden="true"
                                />
                                <span>{priceShortLabels.retail}</span>
                              </dt>
                              <dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-charcoal dark:text-white sm:text-base">
                                {faPrice(product.retail_price)}
                              </dd>
                            </div>
                            {/* No wholesale price, no line: customers see no empty value (D171). */}
                            {product.wholesale_price != null ? (
                              <div className="min-w-0">
                                <dt className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-text-dark">
                                  <Package
                                    size={12}
                                    className="shrink-0 text-pink-700 dark:text-pink-300"
                                    aria-hidden="true"
                                  />
                                  <span>{priceShortLabels.wholesale}</span>
                                </dt>
                                <dd className="mt-0.5 break-words text-sm font-bold tabular-nums text-charcoal dark:text-white sm:text-base">
                                  {faPrice(product.wholesale_price)}
                                </dd>
                              </div>
                            ) : null}
                          </dl>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {query.hasNextPage ? (
                <button
                  type="button"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                  className="secondary-button mx-auto mt-5 max-w-xs"
                >
                  {query.isFetchingNextPage ? 'در حال بارگذاری…' : 'نمایش بیشتر'}
                </button>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
