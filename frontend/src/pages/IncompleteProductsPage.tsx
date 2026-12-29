import { useQueryClient } from '@tanstack/react-query'
import { PackageCheck, Pencil } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { faDigits } from '../format'
import {
  incompleteReason,
  useIncompleteProducts,
  PRODUCTS_KEY,
  type IncompleteReason,
} from '../products'
import { Skeleton } from './ProductsPage'

const panel =
  'mt-6 rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal'
const filters: Record<IncompleteReason, { label: string; summary: string; empty: string }> = {
  price: {
    label: 'قیمت ناقص',
    summary: 'محصول با قیمت ناقص',
    empty: 'قیمت خرید، تک و عمده همه محصولات کامل است.',
  },
  code: { label: 'کد ناقص', summary: 'محصول بدون کد', empty: 'همه محصولات کد دارند.' },
  supplier: {
    label: 'تأمین‌کننده ناقص',
    summary: 'محصول بدون تأمین‌کننده',
    empty: 'همه محصولات تأمین‌کننده دارند.',
  },
  image: { label: 'بدون عکس', summary: 'محصول بدون عکس', empty: 'همه محصولات عکس دارند.' },
}
const mobileLabels: Record<IncompleteReason, string> = {
  image: 'بدون عکس',
  price: 'قیمت',
  code: 'کد',
  supplier: 'تأمین‌کننده',
}
const mobileEmpty: Record<IncompleteReason, string> = {
  image: 'همه محصولات عکس دارند',
  price: 'همه قیمت‌ها کامل هستند',
  code: 'همه محصولات کد دارند',
  supplier: 'همه محصولات تأمین‌کننده دارند',
}

/** Privileged review of one missing-field reason at a time (D250). */
export function IncompleteProductsPage() {
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const reason = incompleteReason(params.get('reason'))
  const query = useIncompleteProducts(reason)
  const pages = query.data?.pages ?? []
  const products = pages.flatMap((page) => page.items)
  const total = pages.at(-1)?.total ?? 0
  const empty = query.isSuccess && products.length === 0
  function selectReason(next: IncompleteReason) {
    if (next === reason) return
    // A new selection starts at page one, including a previously visited reason.
    queryClient.removeQueries({ queryKey: [...PRODUCTS_KEY, 'incomplete', next], exact: true })
    setParams({ reason: next })
  }

  return (
    <section className="relative -mx-4 -mt-4 sm:-mx-6 lg:mx-0 lg:mt-0">
      <div
        role="group"
        aria-label="نمایش محصولات ناقص"
        className="flex min-h-[54px] items-center gap-0.5 border-b border-slate-200 bg-white px-3 py-1 dark:border-text-dark/15 dark:bg-charcoal sm:px-6 lg:hidden"
      >
        <span className="text-[11px] text-slate-600 dark:text-text-dark">نمایش:</span>
        {(Object.keys(filters) as IncompleteReason[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={reason === value}
            onClick={() => selectReason(value)}
            className="focus-ring group inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-[11px] font-medium"
          >
            <span
              className={`inline-flex h-8 min-w-8 items-center justify-center rounded-[10px] border px-2 ${reason === value ? 'border-amber-400 bg-amber-400 text-on-accent' : 'border-slate-300 bg-white text-charcoal group-hover:bg-slate-50 dark:border-text-dark/25 dark:bg-charcoal dark:text-text-dark dark:group-hover:bg-text-dark/10'}`}
            >
              {mobileLabels[value]}
            </span>
          </button>
        ))}
      </div>
      <div className="px-4 pt-4 sm:px-6 lg:p-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="sr-only font-bold lg:not-sr-only lg:text-3xl">محصولات ناقص</h1>
            <p
              role="status"
              className={`${empty ? 'sr-only lg:not-sr-only' : 'flex'} min-h-11 items-center gap-2 text-xs leading-6 text-slate-600 dark:text-text-dark lg:mt-2 lg:flex lg:text-sm`}
            >
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-accent" />
              {query.isSuccess
                ? `${faDigits(String(total))} ${filters[reason].summary}`
                : filters[reason].label}
            </p>
          </div>
        </div>
        <div className="mt-3 hidden items-center gap-3 lg:flex">
          <label htmlFor="incomplete-reason" className="shrink-0 text-sm font-medium">
            نمایش
          </label>
          <select
            id="incomplete-reason"
            value={reason}
            onChange={(event) => selectReason(incompleteReason(event.target.value))}
            className="field-input min-w-0 flex-1"
          >
            {Object.entries(filters).map(([value, filter]) => (
              <option key={value} value={value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>

        {query.isPending ? (
          <>
            <p role="status" className="sr-only">
              در حال بارگذاری محصولات…
            </p>
            <Skeleton />
          </>
        ) : query.isError ? (
          <div role="alert" className="form-error mt-6 flex flex-wrap items-center gap-3">
            <span>فهرست محصولات ناقص بارگذاری نشد.</span>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-bold underline"
            >
              تلاش دوباره
            </button>
          </div>
        ) : products.length === 0 ? (
          <div
            className={`${panel} !mt-0 flex min-h-[14.5rem] flex-col items-center justify-center px-4 py-8 shadow-sm lg:!mt-6 lg:min-h-64 lg:px-6 lg:py-10 lg:shadow-none`}
          >
            <span className="mb-4 flex size-[76px] items-center justify-center rounded-xl bg-amber-100 dark:bg-accent/15 lg:mb-0 lg:size-auto lg:bg-transparent lg:dark:bg-transparent">
              <PackageCheck
                size={44}
                className="text-amber-600 dark:text-accent lg:mb-4 lg:size-9 lg:text-accent-strong lg:dark:text-accent [&>path:nth-child(2)]:stroke-success lg:[&>path:nth-child(2)]:stroke-current"
                aria-hidden="true"
              />
            </span>
            <p className="text-center text-sm font-bold leading-7 lg:hidden">
              {mobileEmpty[reason]}
            </p>
            <p className="hidden text-sm leading-7 text-slate-600 dark:text-text-dark lg:block">
              {filters[reason].empty}
            </p>
          </div>
        ) : (
          <>
            <ul aria-label="محصولات ناقص" className="mt-4 space-y-2">
              {products.map((product) => (
                <li
                  key={product.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-1 dark:border-text-dark/15 dark:bg-charcoal"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-[13px] font-bold leading-5">
                      {product.name}
                    </p>
                  </div>
                  {/* The existing edit form completes the product, then returns here (D160). */}
                  <Link
                    to={`/products/${product.id}/edit`}
                    state={{ fromIncomplete: true, incompleteReason: reason }}
                    aria-label={`تکمیل ${product.name}`}
                    className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-accent-strong px-2 text-xs font-bold text-accent-strong hover:bg-amber-50 dark:border-accent dark:text-accent dark:hover:bg-accent/10 sm:px-3 sm:text-sm"
                  >
                    <Pencil size={18} aria-hidden="true" />
                    تکمیل
                  </Link>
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
      </div>
    </section>
  )
}
