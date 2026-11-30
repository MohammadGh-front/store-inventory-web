import { ChevronLeft, PackageOpen, Plus, RefreshCw } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '../auth-context'
import { faDigits, faPrice } from '../format'
import { addProductPage } from '../navigation'
import { PRICES, priceShortLabels, useProducts } from '../products'

const panel =
  'mt-6 rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal'

function Skeleton() {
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

export function ProductsPage() {
  const { can } = useAuth()
  const query = useProducts()
  const products = query.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <section>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold leading-tight lg:text-3xl">کالاها</h1>
          <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-text-dark">
            قیمت‌ها به تومان است.
          </p>
        </div>
        <button
          type="button"
          aria-label="تازه‌سازی فهرست"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
          className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 hover:bg-charcoal/10 disabled:opacity-60 dark:border-text-dark/25 dark:hover:bg-text-dark/10"
        >
          <RefreshCw
            size={20}
            aria-hidden="true"
            className={query.isFetching ? 'animate-spin motion-reduce:animate-none' : undefined}
          />
        </button>
      </div>

      {query.isPending ? (
        <>
          <p role="status" className="sr-only">
            در حال بارگذاری کالاها…
          </p>
          <Skeleton />
        </>
      ) : query.isError ? (
        <div role="alert" className="form-error mt-6 flex flex-wrap items-center gap-3">
          <span>فهرست کالاها بارگذاری نشد.</span>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="font-bold underline"
          >
            تلاش دوباره
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className={`${panel} flex min-h-64 flex-col items-center justify-center px-6 py-10`}>
          <PackageOpen
            size={36}
            className="mb-4 text-accent-strong dark:text-accent"
            aria-hidden="true"
          />
          <p className="text-sm leading-7 text-slate-600 dark:text-text-dark">
            هنوز کالایی ثبت نشده است.
          </p>
          {can(addProductPage.permission) ? (
            <Link to={addProductPage.path} className="add-product mt-5">
              <Plus size={20} aria-hidden="true" />
              افزودن کالا
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <ul className={`${panel} divide-y divide-slate-200 dark:divide-text-dark/15`}>
            {products.map((product) => (
              // One layout for every width: stacked on phones, one line from `lg` up.
              <li
                key={product.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-bold">{product.name}</span>
                  {product.code != null ? (
                    <span className="shrink-0 rounded-md bg-cream px-2 py-0.5 text-xs font-medium text-charcoal dark:bg-accent/15 dark:text-accent">
                      <span className="sr-only">کد </span>
                      <bdi>{faDigits(String(product.code))}</bdi>
                    </span>
                  ) : null}
                </div>
                {/* The whole row is not a link (D86); this is the one way into the product. */}
                <Link
                  to={`/products/${product.id}`}
                  aria-label={`جزئیات ${product.name}`}
                  className="focus-ring inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2 text-sm font-medium text-accent-strong hover:bg-charcoal/10 dark:text-accent dark:hover:bg-text-dark/10 lg:order-last"
                >
                  <span className="hidden sm:inline">جزئیات</span>
                  <ChevronLeft size={20} aria-hidden="true" />
                </Link>
                <dl className="col-span-2 grid grid-cols-3 gap-2 lg:col-span-1 lg:contents">
                  {PRICES.map((price) => (
                    <div key={price} className="min-w-0">
                      <dt className="text-xs leading-5 text-slate-600 dark:text-text-dark">
                        {priceShortLabels[price]}
                      </dt>
                      <dd className="truncate text-sm font-medium">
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
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
              className="secondary-button mx-auto mt-4 max-w-xs"
            >
              {query.isFetchingNextPage ? 'در حال بارگذاری…' : 'نمایش بیشتر'}
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}
