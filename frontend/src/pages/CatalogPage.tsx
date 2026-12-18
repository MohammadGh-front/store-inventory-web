import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { ImageOff, MapPin, Package, PackageOpen, Phone, Search, SearchX, Tag } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, errorDetail } from '../api'
import { BaleIcon, InstagramIcon } from '../components/CatalogSocialIcons'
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
const ADDRESS = 'بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم'
const MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`
const INSTAGRAM_URL = 'https://www.instagram.com/kharazi.azzin'
const BALE_URL = 'https://ble.ir/kharazi_azin'
const PHONES = [
  { display: '۰۲۱-۵۵۵۹۴۷۲۱', href: 'tel:+982155594721' },
  { display: '۰۹۳۵۸۰۹۲۶۰۹', href: 'tel:+989358092609' },
  { display: '۰۹۱۲۳۰۴۲۶۱۷', href: 'tel:+989123042617' },
]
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
      <header className="catalog-hero min-h-80 overflow-hidden pt-[env(safe-area-inset-top)] text-charcoal">
        <OfflineBanner />
        <div className="mx-auto max-w-5xl px-4 pb-3 pt-4 sm:px-6 sm:pt-5">
          <div className="text-start">
            <h1 className="text-lg font-bold leading-snug sm:text-2xl">{TITLE}</h1>
            <p className="mt-1 text-xs leading-6 text-slate-700 sm:text-sm">{SUBTITLE}</p>
          </div>

          <div className="my-3 flex justify-center sm:my-4">
            <img
              src="/images/catalog/catalog-logo.svg"
              alt="آذین شاپ"
              width="254"
              height="123"
              className="h-auto w-44 max-w-full sm:w-52"
            />
          </div>

          <div className="mt-3 flex flex-col gap-2 text-sm text-slate-700 sm:flex-row sm:items-start sm:justify-between">
            <details className="min-w-0 max-w-full sm:flex-1">
              <summary className="focus-ring min-h-11 cursor-pointer rounded-lg py-3 font-bold dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100">
                <span>فروشگاه آنلاین خرازی آذین</span>
                <span className="ms-2 text-xs font-normal text-slate-600">درباره و تماس</span>
              </summary>
              <div className="pb-3">
                <p className="leading-7 text-slate-700">
                  خرازی آذین | فروش انواع دکمه، زیپ، قیچی و سایر ابزارآلات خیاطی — خرید آنلاین و
                  حضوری
                </p>
                <a
                  href={MAP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`نشانی فروشگاه: ${ADDRESS} (باز شدن در برگه جدید)`}
                  className="focus-ring flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-lg leading-6 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100"
                >
                  <MapPin size={17} className="shrink-0 text-pink-800" aria-hidden="true" />
                  <span className="min-w-0 break-words font-medium">{ADDRESS}</span>
                </a>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PHONES.map((phone) => (
                    <a
                      key={phone.href}
                      href={phone.href}
                      aria-label={`تماس با شماره ${phone.display}`}
                      className="focus-ring inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-pink-200 bg-white px-3 font-medium hover:bg-pink-50 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100"
                    >
                      <Phone size={15} aria-hidden="true" className="shrink-0" />
                      <bdi dir="ltr">{phone.display}</bdi>
                    </a>
                  ))}
                </div>
              </div>
            </details>

            <div className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="اینستاگرام خیاطی و خرازی آذین: kharazi.azzin (باز شدن در برگه جدید)"
                className="focus-ring inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-pink-200 bg-white px-3 py-1.5 font-medium transition-colors hover:bg-pink-50 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100"
              >
                <span className="text-pink-800">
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
                className="focus-ring inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-pink-200 bg-white px-3 py-1.5 font-medium transition-colors hover:bg-pink-50 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100"
              >
                <span className="text-pink-800">
                  <BaleIcon />
                </span>
                <span>کانال بله</span>
              </a>
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-5 pt-2 sm:px-6">
          <div role="search" className="relative">
            <label htmlFor="catalog-search" className="sr-only">
              جستجوی محصول
            </label>
            <span className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center text-pink-800">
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
              className="focus-ring block min-h-12 w-full rounded-2xl border border-pink-200 bg-white py-2.5 pe-4 ps-11 text-base text-charcoal shadow-sm placeholder:text-slate-600 placeholder:opacity-100 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100"
            />
          </div>
        </div>
      </header>
      <main className="pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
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
              <ul
                aria-label="محصولات کاتالوگ"
                className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5"
              >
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
