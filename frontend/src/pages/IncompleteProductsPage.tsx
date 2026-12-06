import { useMutation } from '@tanstack/react-query'
import { FileSpreadsheet, PackageCheck, Pencil } from 'lucide-react'
import { Link } from 'react-router'
import { faDigits } from '../format'
import { exportIncompleteProducts, useIncompleteProducts } from '../products'
import { Skeleton } from './ProductsPage'

const panel =
  'mt-6 rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal'
const badge =
  'rounded-md bg-cream px-2 py-0.5 text-xs font-medium text-charcoal dark:bg-accent/15 dark:text-accent'

/** Admin only: products that still need a Code or a Supplier (D26). */
export function IncompleteProductsPage() {
  const query = useIncompleteProducts()
  const pages = query.data?.pages ?? []
  const products = pages.flatMap((page) => page.items)
  const total = pages.at(-1)?.total ?? 0
  const exportMutation = useMutation({ mutationFn: exportIncompleteProducts })

  return (
    <section>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold leading-tight lg:text-3xl">محصولات ناقص</h1>
          <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-text-dark">
            {query.isSuccess && total > 0
              ? `${faDigits(String(total))} محصول کد یا تأمین‌کننده ندارد.`
              : 'محصولاتی که کد یا تأمین‌کننده ندارند.'}
          </p>
        </div>
        <button
          type="button"
          aria-label="خروجی اکسل"
          disabled={exportMutation.isPending}
          onClick={() => exportMutation.mutate()}
          className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 hover:bg-charcoal/10 disabled:opacity-60 dark:border-text-dark/25 dark:hover:bg-text-dark/10"
        >
          <FileSpreadsheet size={20} aria-hidden="true" />
        </button>
      </div>
      {exportMutation.isError ? (
        <p role="alert" className="form-error mt-3">
          خروجی اکسل ساخته نشد. دوباره تلاش کنید.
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
        <div className={`${panel} flex min-h-64 flex-col items-center justify-center px-6 py-10`}>
          <PackageCheck
            size={36}
            className="mb-4 text-accent-strong dark:text-accent"
            aria-hidden="true"
          />
          <p className="text-sm leading-7 text-slate-600 dark:text-text-dark">
            همه محصولات کد و تأمین‌کننده دارند.
          </p>
        </div>
      ) : (
        <>
          <ul className={`${panel} divide-y divide-slate-200 dark:divide-text-dark/15`}>
            {products.map((product) => (
              <li key={product.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{product.name}</p>
                  <p className="mt-1 flex flex-wrap gap-2">
                    {product.code == null ? <span className={badge}>بدون کد</span> : null}
                    {product.supplier?.trim() ? null : (
                      <span className={badge}>بدون تأمین‌کننده</span>
                    )}
                  </p>
                </div>
                {/* The existing edit form completes the product, then returns here (D160). */}
                <Link
                  to={`/products/${product.id}/edit`}
                  state={{ fromIncomplete: true }}
                  aria-label={`تکمیل ${product.name}`}
                  className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-medium text-accent-strong hover:bg-charcoal/10 dark:text-accent dark:hover:bg-text-dark/10"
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
    </section>
  )
}
