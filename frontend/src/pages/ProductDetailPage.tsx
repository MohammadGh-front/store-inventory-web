import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ImageOff, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { BACKUP_IN_PROGRESS_MESSAGE, errorDetail } from '../api'
import { useAuth } from '../auth-context'
import { EMPTY, faDate, faDateTime, faPrice } from '../format'
import {
  deleteProduct,
  PRICES,
  priceLabels,
  PRODUCTS_KEY,
  useProduct,
  useProductHistory,
  type HistoryEntry,
} from '../products'
import { PlaceholderPage } from './PlaceholderPage'

const card =
  'rounded-2xl border border-slate-200 bg-white dark:border-text-dark/15 dark:bg-charcoal'

const fieldLabels: Record<string, string> = {
  name: 'نام',
  code: 'کد',
  supplier: 'تأمین‌کننده',
  dollar_price: 'قیمت دلار',
  image: 'تصویر',
  ...Object.fromEntries(PRICES.map((price) => [`${price}_price`, priceLabels[price]])),
  purchase_price_date: 'تاریخ قیمت خرید',
}

function historyValue(field: string, value: string | null): string {
  if (value === null) return EMPTY
  if (field.endsWith('_price')) return faPrice(value)
  if (field.endsWith('_date')) return faDate(value)
  return value
}

function describe(entry: HistoryEntry): string {
  if (entry.action === 'created') return 'محصول ثبت شد.'
  if (entry.action === 'deleted') return 'محصول حذف شد.'
  if (entry.action === 'restored') return 'محصول بازیابی شد.'
  const field = entry.field ?? ''
  const label = fieldLabels[field] ?? field
  if (field === 'image') {
    return entry.new_value === null ? 'تصویر حذف شد.' : 'تصویر تغییر کرد.'
  }
  return `${label}: از ${historyValue(field, entry.old_value)} به ${historyValue(field, entry.new_value)}`
}

export function ProductDetailPage() {
  const id = Number(useParams().id)
  const { can, sees, writeBlocked } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  const query = useProduct(id)
  const history = useProductHistory(id, can('history:read') && query.isSuccess)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState<string | null>(null)

  if (query.isPending) {
    return (
      <p role="status" className="text-sm leading-7">
        در حال بارگذاری محصول…
      </p>
    )
  }
  if (query.isError) {
    if (errorDetail(query.error).code === 'product_not_found' || Number.isNaN(id)) {
      return <PlaceholderPage title="محصول پیدا نشد" variant="notFound" />
    }
    return (
      <div role="alert" className="form-error flex flex-wrap items-center gap-3">
        <span>محصول بارگذاری نشد.</span>
        <button type="button" onClick={() => void query.refetch()} className="font-bold underline">
          تلاش دوباره
        </button>
      </div>
    )
  }
  const product = query.data

  async function remove() {
    setDeleting(true)
    setDeleteFailed(null)
    try {
      await deleteProduct(product.id)
    } catch (error) {
      // Someone else already deleted it: the outcome the user wanted.
      if (errorDetail(error).code !== 'product_not_found') {
        setDeleteFailed(
          ['staff_daily_limit', 'staff_editing_locked'].includes(errorDetail(error).code)
            ? (errorDetail(error).message ??
                'سقف تغییرات روزانه محصولات تکمیل شده است. فردا دوباره تلاش کنید.')
            : errorDetail(error).code === 'backup_in_progress'
              ? BACKUP_IN_PROGRESS_MESSAGE
              : 'حذف انجام نشد. دوباره تلاش کنید.',
        )
        void queryClient.invalidateQueries({ queryKey: ['staff-access'] })
        setDeleting(false)
        return
      }
    }
    // Leave first, so this page does not ask the server again for a product that is gone.
    navigate('/products', { replace: true })
    queryClient.removeQueries({ queryKey: [...PRODUCTS_KEY, 'detail', product.id] })
    queryClient.removeQueries({ queryKey: [...PRODUCTS_KEY, 'history', product.id] })
    void queryClient.invalidateQueries({ queryKey: [...PRODUCTS_KEY, 'list'] })
    void queryClient.invalidateQueries({ queryKey: ['staff-access'] })
  }

  return (
    <section>
      <Link
        to="/products"
        className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-accent-strong dark:text-accent"
      >
        <ArrowRight size={18} aria-hidden="true" />
        فهرست محصولات
      </Link>
      <h1 className="mt-2 text-xl font-bold leading-tight lg:text-2xl">{product.name}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-text-dark">قیمت‌ها به تومان</p>

      {notice === 'image_failed' || notice === 'image_backup_busy' ? (
        <p role="alert" className="form-error mt-4">
          {notice === 'image_backup_busy'
            ? 'محصول ذخیره شد؛ تغییر تصویر به علت پشتیبان‌گیری انجام نشد. پس از پایان آن، تصویر را از صفحه ویرایش دوباره ثبت کنید.'
            : 'محصول ذخیره شد، اما تصویر بارگذاری نشد. از صفحه ویرایش دوباره تلاش کنید.'}
        </p>
      ) : null}

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-6">
        <div
          className={`${card} flex aspect-square w-full max-w-72 items-center justify-center overflow-hidden`}
        >
          {product.image ? (
            <img
              src={product.image}
              alt={`تصویر ${product.name}`}
              className="size-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-text-dark">
              <ImageOff size={36} aria-hidden="true" />
              <span className="text-sm">بدون تصویر</span>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <dl className={`${card} divide-y divide-slate-200 dark:divide-text-dark/15`}>
            {sees('dollar_price') ? (
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <dt className="text-sm text-slate-600 dark:text-text-dark">قیمت دلار</dt>
                <dd className="min-w-0 flex-1 text-end text-sm font-bold [overflow-wrap:anywhere]">
                  {faPrice(product.dollar_price)}
                </dd>
              </div>
            ) : null}
            {/* Code and Supplier exist only for accounts that may see them. */}
            {sees('code') ? (
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <dt className="text-sm text-slate-600 dark:text-text-dark">کد</dt>
                <dd className="min-w-0 flex-1 text-end text-sm font-bold">
                  {product.code == null ? (
                    EMPTY
                  ) : (
                    <bdi className="[overflow-wrap:anywhere]">{product.code}</bdi>
                  )}
                </dd>
              </div>
            ) : null}
            {sees('supplier') ? (
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <dt className="text-sm text-slate-600 dark:text-text-dark">تأمین‌کننده</dt>
                <dd className="min-w-0 flex-1 text-end text-sm font-bold [overflow-wrap:anywhere]">
                  {product.supplier ?? EMPTY}
                </dd>
              </div>
            ) : null}
            {PRICES.filter((price) => sees(`${price}_price`)).map((price) => (
              <div key={price} className="flex items-center justify-between gap-4 px-5 py-4">
                <dt className="shrink-0 text-sm text-slate-600 dark:text-text-dark">
                  {priceLabels[price]}
                </dt>
                <dd className="min-w-0 flex-1 text-end [overflow-wrap:anywhere]">
                  <span className="block text-sm font-bold">
                    {faPrice(product[`${price}_price`])}
                  </span>
                  {price === 'purchase' && product.purchase_price_date ? (
                    <span className="block text-xs leading-6 text-slate-600 dark:text-text-dark">
                      تاریخ: <bdi>{faDate(product.purchase_price_date)}</bdi>
                    </span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            {can('product:write') ? (
              <Link
                to={`/products/${product.id}/edit`}
                aria-disabled={writeBlocked}
                onClick={(event) => {
                  if (writeBlocked) event.preventDefault()
                }}
                className="primary-button sm:w-auto"
              >
                <Pencil size={20} aria-hidden="true" />
                ویرایش
              </Link>
            ) : null}
            {can('product:delete') && !confirming ? (
              <button
                type="button"
                disabled={writeBlocked}
                onClick={() => setConfirming(true)}
                className="secondary-button sm:w-auto"
              >
                <Trash2 size={20} aria-hidden="true" />
                حذف
              </button>
            ) : null}
          </div>
          {confirming ? (
            <div role="group" aria-label="تأیید حذف" className="form-error mt-4">
              <p>این محصول از فهرست حذف شود؟</p>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  disabled={deleting || writeBlocked}
                  onClick={() => void remove()}
                  className="focus-ring min-h-11 rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {deleting ? 'در حال حذف…' : 'بله، حذف شود'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirming(false)}
                  className="focus-ring min-h-11 rounded-xl border border-current px-4 text-sm font-medium"
                >
                  انصراف
                </button>
              </div>
              {deleteFailed ? (
                <p role="alert" className="mt-3">
                  {deleteFailed}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {can('history:read') ? (
        <section aria-labelledby="history-title" className="mt-8">
          <h2 id="history-title" className="text-lg font-bold">
            تاریخچه تغییرات
          </h2>
          {history.isPending ? (
            <p role="status" className="mt-3 text-sm leading-7">
              در حال بارگذاری تاریخچه…
            </p>
          ) : history.isError ? (
            <p role="alert" className="form-error mt-3">
              تاریخچه بارگذاری نشد.
            </p>
          ) : (
            <ol className={`${card} mt-3 divide-y divide-slate-200 dark:divide-text-dark/15`}>
              {history.data
                .filter(
                  (entry) =>
                    (!entry.field || sees(entry.field)) &&
                    !['retail_price_date', 'wholesale_price_date'].includes(entry.field ?? ''),
                )
                .map((entry) => (
                  <li key={entry.id} className="px-5 py-3">
                    <p className="text-sm leading-7 [overflow-wrap:anywhere]">{describe(entry)}</p>
                    <p className="text-xs leading-6 text-slate-600 dark:text-text-dark">
                      {entry.actor ?? 'توسعه‌دهنده'} · {faDateTime(entry.created_at)}
                    </p>
                  </li>
                ))}
            </ol>
          )}
        </section>
      ) : null}
    </section>
  )
}
