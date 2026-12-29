import { useQueryClient, useMutation } from '@tanstack/react-query'
import {
  ArrowDownUp,
  ChevronLeft,
  FileSpreadsheet,
  Info,
  ImageOff,
  PackageOpen,
  RefreshCw,
  Search,
  SearchX,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router'
import { useAuth } from '../auth-context'
import { VoiceButton, type VoiceProblem } from '../components/VoiceButton'
import { PullToRefresh } from '../components/PullToRefresh'
import { faPrice } from '../format'
import { exportProducts, PRICES, priceShortLabels, useProducts } from '../products'
import { searchTerm } from '../search'
import { staffNotice } from '../staff-access'

const panel =
  'mt-3 rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal lg:mt-6'

export function Skeleton() {
  return (
    <ul
      aria-hidden="true"
      className={`${panel} divide-y divide-slate-200 dark:divide-text-dark/15`}
    >
      {[1, 2, 3, 4, 5, 6].map((row) => (
        <li key={row} className="animate-pulse space-y-3 px-4 py-4 motion-reduce:animate-none">
          <div className="h-5 w-1/2 rounded bg-slate-200 dark:bg-text-dark/15" />
          <div className="h-4 w-full rounded bg-slate-200 dark:bg-text-dark/15" />
        </li>
      ))}
    </ul>
  )
}

const SEARCH_DELAY = 300 // milliseconds of quiet typing before the search runs (D153)
const SEARCH_MAX = 100 // the API's limit for `q`
const address = (search: string, sort: string): Record<string, string> => ({
  ...(search ? { q: search } : {}),
  ...(sort === 'name' ? { sort } : {}),
})
// Marks an address change made by the search box, as opposed to a link or the back button.
const fromSearchBox = { replace: true, state: { fromSearchBox: true } }

const voiceProblems: Record<VoiceProblem, string> = {
  denied: '⚠️ دسترسی به میکروفون داده نشد. لطفاً از جستجوی متنی استفاده کنید.',
  network: '⚠️ ارتباط جستجوی صوتی برقرار نشد. لطفاً از جستجوی متنی استفاده کنید.',
  failed: '⚠️ جستجوی صوتی انجام نشد. لطفاً از جستجوی متنی استفاده کنید.',
}

export function ProductsPage() {
  const queryClient = useQueryClient()
  const { can, sees, state, staffAccess } = useAuth()
  // The search lives in the address (`?q=`), so the browser's back button returns to it.
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const sort = params.get('sort') === 'name' ? 'name' : 'recent'
  const [text, setText] = useState(search)
  const [voiceProblem, setVoiceProblem] = useState<VoiceProblem | null>(null)
  const query = useProducts(search, sort)
  const products = query.data?.pages.flatMap((page) => page.items) ?? []
  const exportMutation = useMutation({ mutationFn: () => exportProducts(search) })

  // When something else changes the address (the «محصولات» link clears it, the back button
  // restores it), the box follows. A history entry keeps the box's own mark, so a step
  // back or forward is always followed.
  const location = useLocation()
  const steppedThroughHistory = useNavigationType() === 'POP'
  const [seenLocation, setSeenLocation] = useState(location.key)
  if (seenLocation !== location.key) {
    setSeenLocation(location.key)
    const ownChange = (location.state as { fromSearchBox?: boolean } | null)?.fromSearchBox
    if (steppedThroughHistory || !ownChange) setText(search)
  }

  useEffect(() => {
    const typed = searchTerm(text)
    if (typed === search) return
    const timer = setTimeout(() => setParams(address(typed, sort), fromSearchBox), SEARCH_DELAY)
    return () => clearTimeout(timer)
  }, [text, search, sort, setParams])

  return (
    <PullToRefresh refresh={() => query.refetch()} busy={query.isFetching}>
      <section className="products-reference-page">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-0 gap-y-1 lg:gap-x-3">
          <h1 className="sr-only font-bold lg:not-sr-only lg:col-span-2 lg:row-start-1 lg:text-3xl">
            محصولات
          </h1>
          <div
            role="search"
            className="products-search-control col-start-1 row-start-1 lg:row-start-2"
          >
            <label
              htmlFor="product-search"
              className="relative flex min-w-0 flex-1 items-center gap-1 pe-1 ps-2"
            >
              <Search
                size={20}
                aria-hidden="true"
                className="shrink-0 text-slate-500 dark:text-text-dark"
              />
              <span className="sr-only">جستجوی محصول</span>
              <input
                id="product-search"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                maxLength={SEARCH_MAX}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="جستجو"
                className="h-11 min-w-0 flex-1 bg-transparent py-2 text-base text-charcoal outline-none placeholder:text-slate-500 dark:text-text-dark dark:placeholder:text-text-dark/60"
              />
            </label>
            <VoiceButton
              compact
              attached
              onProblem={setVoiceProblem}
              onText={(spoken) => {
                // Voice search runs at once, without the typing delay (D154).
                const said = spoken.trim().slice(0, SEARCH_MAX)
                setText(said)
                setParams(address(searchTerm(said), sort), fromSearchBox)
              }}
            />
          </div>
          <div className="col-start-2 row-start-1 flex shrink-0 gap-0 lg:row-start-2 lg:gap-1">
            <div className="toolbar-icon rounded-[10px] focus-within:ring-2 focus-within:ring-charcoal dark:focus-within:ring-accent">
              <label htmlFor="products-sort" className="sr-only">
                مرتب‌سازی
              </label>
              <select
                id="products-sort"
                value={sort}
                title={`مرتب‌سازی: ${sort === 'name' ? 'الفبا' : 'آخرین ویرایش'}`}
                className="absolute inset-0 z-10 size-11 cursor-pointer appearance-none rounded-[10px] bg-transparent text-transparent outline-none [&>option]:bg-white [&>option]:text-charcoal dark:[&>option]:bg-charcoal dark:[&>option]:text-text-dark"
                onChange={(event) => {
                  const next = event.target.value === 'name' ? 'name' : 'recent'
                  queryClient.removeQueries({
                    queryKey: ['products', 'list', searchTerm(text), next],
                    exact: true,
                  })
                  setParams(address(searchTerm(text), next))
                }}
              >
                <option value="recent">آخرین ویرایش</option>
                <option value="name">الفبا</option>
              </select>
              <ArrowDownUp size={18} aria-hidden="true" className="pointer-events-none" />
            </div>
            {can('product:export') ? (
              <button
                type="button"
                aria-label="خروجی اکسل"
                disabled={exportMutation.isPending}
                onClick={() => exportMutation.mutate()}
                className="toolbar-icon"
              >
                <FileSpreadsheet size={18} aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              aria-label="تازه‌سازی فهرست"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
              className="toolbar-icon"
            >
              <RefreshCw
                size={18}
                aria-hidden="true"
                className={query.isFetching ? 'animate-spin motion-reduce:animate-none' : undefined}
              />
            </button>
          </div>
          <div className="col-span-2 row-start-2 flex items-center justify-between gap-2 lg:row-start-3">
            <p className="inline-flex items-center gap-1 rounded-md bg-cream/40 px-2 py-0.5 text-[11px] leading-4 text-slate-600 dark:bg-accent/10 dark:text-text-dark">
              <Info size={12} aria-hidden="true" />
              قیمت‌ها به تومان است.
            </p>
            {state.status === 'authenticated' && state.user.role === 'staff' ? (
              <p
                role="status"
                aria-label={staffNotice(staffAccess)}
                className="shrink-0 text-[10px] leading-4 text-slate-600 dark:text-text-dark"
              >
                {staffNotice(staffAccess, true)}
              </p>
            ) : null}
          </div>
        </div>
        {exportMutation.isError ? (
          <p role="alert" className="form-error mt-3">
            خروجی اکسل ساخته نشد. دوباره تلاش کنید.
          </p>
        ) : null}

        {voiceProblem ? (
          <p role="alert" className="form-error mt-3">
            {voiceProblems[voiceProblem]}
          </p>
        ) : null}

        {query.isPending ? (
          <>
            <p role="status" className="sr-only">
              در حال بارگذاری محصولات…
            </p>
            <Skeleton />
          </>
        ) : query.isError ? (
          <div role="alert" className="form-error mt-6 flex flex-wrap items-center gap-3">
            <span>فهرست محصولات بارگذاری نشد.</span>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-bold underline"
            >
              تلاش دوباره
            </button>
          </div>
        ) : products.length === 0 && search ? (
          <div className={`${panel} flex min-h-64 flex-col items-center justify-center px-6 py-10`}>
            <SearchX
              size={36}
              className="mb-4 text-accent-strong dark:text-accent"
              aria-hidden="true"
            />
            <p role="status" className="text-sm leading-7 text-slate-600 dark:text-text-dark">
              محصولی با این جستجو پیدا نشد.
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="products-empty-layout">
            <section
              aria-labelledby="products-empty-title"
              className="products-empty-card flex w-full flex-col items-center gap-4 rounded-xl border border-slate-200 bg-white px-6 py-6 text-center dark:border-text-dark/15 dark:bg-charcoal"
            >
              <div className="flex size-16 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-accent/15 dark:text-accent">
                <PackageOpen size={36} aria-hidden="true" />
              </div>
              <h2 id="products-empty-title" className="text-base font-bold leading-7">
                هنوز محصولی ثبت نشده است.
              </h2>
            </section>
          </div>
        ) : (
          <>
            <ul className={`${panel} divide-y divide-slate-200 dark:divide-text-dark/15`}>
              {products.map((product) => (
                // One layout for every width: stacked on phones, one line from `lg` up.
                <li
                  key={product.id}
                  className={`grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-2 ${sees('purchase_price') ? 'lg:grid-cols-[36px_minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]' : 'lg:grid-cols-[36px_minmax(0,2fr)_repeat(2,minmax(0,1fr))_auto]'} lg:gap-3 lg:px-4 lg:py-3`}
                >
                  <ProductThumbnail key={product.image} image={product.image} />
                  <div className="col-start-2 flex min-w-0 items-center gap-2 lg:col-start-auto">
                    <span className="min-w-0 truncate text-[13px] font-bold leading-5 lg:text-sm">
                      {product.name}
                    </span>
                    {sees('code') && product.code != null ? (
                      <span className="min-w-0 max-w-[50%] shrink-0 rounded-md bg-cream px-2 py-0.5 text-xs font-medium text-charcoal dark:bg-accent/15 dark:text-accent">
                        <span className="sr-only">کد </span>
                        <bdi className="[overflow-wrap:anywhere]">{product.code}</bdi>
                      </span>
                    ) : null}
                  </div>
                  {/* The whole row is not a link (D86); this is the one way into the product. */}
                  <Link
                    to={`/products/${product.id}`}
                    aria-label={`جزئیات ${product.name}`}
                    className="focus-ring col-start-3 row-span-2 row-start-1 inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2 text-sm font-medium text-accent-strong hover:bg-charcoal/10 dark:text-accent dark:hover:bg-text-dark/10 lg:order-last lg:col-start-auto lg:row-span-1 lg:row-start-auto"
                  >
                    <span className="hidden sm:inline">جزئیات</span>
                    <ChevronLeft size={20} aria-hidden="true" />
                  </Link>
                  <dl className="col-start-2 flex min-w-0 flex-wrap gap-1 lg:contents">
                    {PRICES.filter((price) => sees(`${price}_price`)).map((price) => (
                      <div
                        key={price}
                        className="inline-flex min-w-0 max-w-full items-baseline gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] dark:bg-text-dark/10 lg:block lg:bg-transparent lg:p-0 lg:dark:bg-transparent"
                      >
                        <dt className="shrink-0 text-slate-600 dark:text-text-dark lg:text-xs lg:leading-5">
                          {priceShortLabels[price]}
                        </dt>
                        <dd className="min-w-0 font-medium tabular-nums [overflow-wrap:anywhere] lg:text-sm">
                          {faPrice(product[`${price}_price`])}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            {query.hasNextPage ? (
              <button
                type="button"
                disabled={query.isFetchingNextPage || query.isPlaceholderData}
                onClick={() => void query.fetchNextPage()}
                className="secondary-button mx-auto mt-4 max-w-xs"
              >
                {query.isFetchingNextPage ? 'در حال بارگذاری…' : 'نمایش بیشتر'}
              </button>
            ) : null}
          </>
        )}
      </section>
    </PullToRefresh>
  )
}

function ProductThumbnail({ image }: { image: string | null }) {
  const [failed, setFailed] = useState(false)
  return (
    <div
      aria-hidden="true"
      className="col-start-1 row-span-2 row-start-1 flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-500 dark:bg-text-dark/10 dark:text-text-dark/70 lg:row-span-1"
    >
      {image && !failed ? (
        <img
          src={image}
          alt=""
          width={36}
          height={36}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <ImageOff size={18} />
      )}
    </div>
  )
}
