import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import {
  ImageOff,
  LayoutGrid,
  List,
  MapPin,
  Package,
  PackageOpen,
  Search,
  SearchX,
  Tag,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, errorDetail } from '../api'
import { BaleIcon, InstagramIcon } from '../components/CatalogSocialIcons'
import { OfflineBanner } from '../components/OfflineBanner'
import { VoiceButton, type VoiceProblem } from '../components/VoiceButton'
import { faPrice } from '../format'
import { priceShortLabels } from '../prices'
import { defaultContacts, phoneHref, type CatalogContacts } from '../catalog-contacts'
import { searchTerm } from '../search'

/** Exactly what the public API returns (D88). */
interface CatalogProduct {
  id: number
  name: string
  image: string | null
  retail_price: string | number | null
  wholesale_price: string | number | null
}

interface CatalogProducts {
  contacts?: CatalogContacts
  items: CatalogProduct[]
  next_cursor: string | null
}

const PRICE_NOTICE = 'قیمت محصولات به تومان می‌باشد'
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
  const [view, setView] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('store-inventory-catalog-view') === 'list' ? 'list' : 'grid'
    } catch {
      return 'grid'
    }
  })
  const [voiceProblem, setVoiceProblem] = useState<VoiceProblem | null>(null)
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const query = useCatalog(search)
  const contacts = query.data?.pages[0]?.contacts ?? defaultContacts
  const TITLE = contacts.title
  const ADDRESS = contacts.address
  const MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`
  const INSTAGRAM_URL = contacts.instagram_url
  const BALE_URL = contacts.bale_url
  const PHONES = contacts.phones.map((display) => ({ display, href: phoneHref(display) }))
  const products = query.data?.pages.flatMap((page) => page.items) ?? []
  function chooseView(value: 'grid' | 'list') {
    setView(value)
    try {
      localStorage.setItem('store-inventory-catalog-view', value)
    } catch {
      /* Preference remains usable without storage. */
    }
  }

  useEffect(() => {
    document.title = TITLE
  }, [TITLE])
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
          <div className="flex items-center justify-between gap-2 text-start">
            <h1 className="text-lg font-bold leading-snug sm:text-2xl">{TITLE}</h1>
            <div role="group" aria-label="حالت نمایش محصولات" className="flex shrink-0 gap-1">
              <button
                type="button"
                title="کارت/کاشی"
                aria-label="نمایش کارت/کاشی"
                aria-pressed={view === 'grid'}
                onClick={() => chooseView('grid')}
                className={`focus-ring flex size-11 items-center justify-center rounded-xl border border-pink-300 ${view === 'grid' ? 'bg-white shadow-sm' : 'bg-pink-50'}`}
              >
                <LayoutGrid size={19} aria-hidden="true" />
              </button>
              <button
                type="button"
                title="لیست"
                aria-label="نمایش لیست"
                aria-pressed={view === 'list'}
                onClick={() => chooseView('list')}
                className={`focus-ring flex size-11 items-center justify-center rounded-xl border border-pink-300 ${view === 'list' ? 'bg-white shadow-sm' : 'bg-pink-50'}`}
              >
                <List size={19} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="my-2 flex justify-center sm:my-3">
            <img
              src="/images/catalog/catalog-logo.svg"
              alt="آذین شاپ"
              width="254"
              height="123"
              className="h-auto w-32 max-w-full sm:w-40"
            />
          </div>

          <div className="mt-3 flex flex-col gap-2 text-sm text-slate-700 sm:flex-row sm:items-start sm:justify-between">
            <section aria-labelledby="catalog-store-title" className="min-w-0 max-w-full sm:flex-1">
              <h2 id="catalog-store-title" className="text-base font-bold leading-6">
                {contacts.store_title}
              </h2>
              <div className="mt-1">
                <p className="text-xs leading-5 text-slate-700 sm:text-sm sm:leading-6">
                  {contacts.description}
                </p>
                <a
                  href={MAP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`نشانی فروشگاه: ${ADDRESS} (باز شدن در برگه جدید)`}
                  className="focus-ring flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-lg text-xs leading-5 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100 sm:text-sm"
                >
                  <MapPin size={17} className="shrink-0 text-pink-800" aria-hidden="true" />
                  <span className="min-w-0 break-words font-medium">{ADDRESS}</span>
                </a>
                <div className="flex flex-wrap gap-1.5">
                  {PHONES.map((phone) => (
                    <a
                      key={phone.href}
                      href={phone.href}
                      aria-label={`تماس با شماره ${phone.display}`}
                      className="focus-ring inline-flex min-h-11 max-w-full items-center justify-center rounded-lg border border-pink-200 bg-white px-2 text-xs font-medium hover:bg-pink-50 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100 sm:px-3 sm:text-sm"
                    >
                      <bdi dir="ltr">{phone.display}</bdi>
                    </a>
                  ))}
                </div>
              </div>
            </section>

            <div className="flex max-w-full flex-wrap items-center gap-2 sm:shrink-0">
              {INSTAGRAM_URL ? (
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="صفحه اینستاگرام آذین شاپ (باز شدن در برگه جدید)"
                  className="focus-ring inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-pink-200 bg-white px-3 py-1.5 font-medium transition-colors hover:bg-pink-50 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100"
                >
                  <span className="text-pink-800">
                    <InstagramIcon />
                  </span>
                  <span>صفحه اینستاگرام</span>
                </a>
              ) : null}

              {BALE_URL ? (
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
              ) : null}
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
              aria-describedby="catalog-price-notice"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="نام یا قیمت محصول..."
              className="focus-ring block min-h-12 w-full rounded-2xl border border-pink-200 bg-white py-2.5 pe-16 ps-11 text-base text-charcoal shadow-sm placeholder:text-slate-600 placeholder:opacity-100 dark:focus-visible:ring-charcoal dark:focus-visible:ring-offset-pink-100"
            />
            <div className="absolute inset-y-0 end-0 flex items-center rounded-2xl bg-white">
              <VoiceButton
                onText={(value) => {
                  const recognized = value.slice(0, SEARCH_MAX)
                  setText(recognized)
                  setSearch(searchTerm(recognized))
                }}
                onProblem={setVoiceProblem}
              />
            </div>
          </div>
          {voiceProblem ? (
            <p role="alert" className="mt-2 text-sm text-red-800">
              {voiceProblem === 'denied'
                ? 'دسترسی به میکروفون داده نشد. لطفاً از جستجوی متنی استفاده کنید.'
                : voiceProblem === 'network'
                  ? 'ارتباط جستجوی صوتی برقرار نشد. لطفاً از جستجوی متنی استفاده کنید.'
                  : 'جستجوی صوتی انجام نشد. لطفاً از جستجوی متنی استفاده کنید.'}
            </p>
          ) : null}
          <p
            id="catalog-price-notice"
            className="mt-2 text-center text-xs leading-5 text-slate-700"
          >
            {PRICE_NOTICE}
          </p>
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
                data-view={view}
                className={
                  view === 'grid'
                    ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))] gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5'
                    : 'flex flex-col gap-3'
                }
              >
                {products.map((product) => (
                  <li
                    key={product.id}
                    className={`${view === 'grid' ? 'flex flex-col' : 'grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[5rem_minmax(0,1fr)]'} min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-sm dark:border-text-dark/15 dark:bg-charcoal sm:p-3`}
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
                    <div
                      className={`${view === 'grid' ? 'mt-3' : ''} flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]`}
                    >
                      <h2 className="line-clamp-2 text-[13px] font-bold leading-5 text-charcoal dark:text-white sm:text-sm">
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
