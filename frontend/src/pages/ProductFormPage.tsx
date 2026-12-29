import { useQueryClient } from '@tanstack/react-query'
import { Camera, ImageOff, LoaderCircle, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { BACKUP_IN_PROGRESS_MESSAGE, errorDetail } from '../api'
import { useAuth } from '../auth-context'
import { DateField } from '../components/DateField'
import { OfflineBanner } from '../components/OfflineBanner'
import { todayJalali } from '../jalali'
import { prepareImage } from '../image-compression'
import { staffNotice } from '../staff-access'
import { incompleteProductsPath } from '../navigation'
import {
  PRICES,
  priceLabels,
  incompleteReason,
  PRODUCTS_KEY,
  removeImage,
  saveProduct,
  saveProductWithImage,
  uploadImage,
  useProduct,
  type Price,
  type Product,
  type ProductChanges,
} from '../products'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const saveErrors: Record<string, string> = {
  backup_in_progress: BACKUP_IN_PROGRESS_MESSAGE,
  invalid_date: 'تاریخ واردشده معتبر نیست.',
  invalid_image: 'تصویر باید JPEG، PNG یا WebP معتبر باشد.',
  image_too_large: 'حجم تصویر بیش از ۵ مگابایت است.',
  future_date: 'تاریخ قیمت نمی‌تواند در آینده باشد.',
  product_not_found: 'این محصول حذف شده است و دیگر قابل ویرایش نیست.',
  network_error: 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.',
  staff_daily_limit:
    'سقف تغییرات روزانه محصولات برای کاربران عادی تکمیل شده است. فردا دوباره تلاش کنید.',
}

interface PriceState {
  /** Raw price text, or empty when the price is not entered. */
  amount: string
}

function toAmount(text: string): string | null {
  return text.trim() || null
}

/** True when the form was opened from the Incomplete Products list, which it then returns to (D160). */
function useCameFromIncomplete(): boolean {
  return (useLocation().state as { fromIncomplete?: boolean } | null)?.fromIncomplete === true
}

function useIncompleteReturnPath(): string {
  const state = useLocation().state as { incompleteReason?: unknown } | null
  const reason = incompleteReason(state?.incompleteReason)
  return reason === 'price' ? incompleteProductsPath : `${incompleteProductsPath}?reason=${reason}`
}

function FullScreen({ title, backTo, children }: FullScreenProps) {
  return (
    <div className="flex min-h-dvh flex-col lg:min-h-[calc(100dvh-5rem)]">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-surface-light pt-[env(safe-area-inset-top)] dark:border-text-dark/15 dark:bg-charcoal lg:top-20">
        <div className="lg:hidden">
          <OfflineBanner />
        </div>
        <div className="mx-auto flex min-h-16 w-full max-w-xl items-center gap-2 px-4">
          <Link
            to={backTo}
            aria-label="بستن"
            className="focus-ring flex size-11 items-center justify-center rounded-xl hover:bg-charcoal/10 dark:hover:bg-text-dark/10"
          >
            <X size={22} aria-hidden="true" />
          </Link>
          <h1 className="text-base font-bold">{title}</h1>
          <p className="ms-auto text-xs">قیمت‌ها به تومان</p>
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  )
}

interface FullScreenProps {
  title: string
  backTo: string
  children: ReactNode
}

interface ProductFormProps {
  /** The product as loaded when the form opened; null when adding a product. */
  initial: Product | null
  /** Fetch the latest product and start the form again; used after a save conflict. */
  onReload?: () => void
}

function ProductForm({ initial, onReload }: ProductFormProps) {
  const { sees, writeBlocked, staffAccess, state } = useAuth()
  const navigate = useNavigate()
  const fromIncomplete = useCameFromIncomplete()
  const incompleteReturnPath = useIncompleteReturnPath()
  const queryClient = useQueryClient()
  const today = todayJalali()
  // Keep the copy the form was opened with. A background refresh must not swap in a newer
  // version number under values the user is still looking at (D143).
  const [product] = useState(initial)

  const [name, setName] = useState(product?.name ?? '')
  const [code, setCode] = useState(product?.code ?? '')
  const [supplier, setSupplier] = useState(product?.supplier ?? '')
  const [dollarPrice, setDollarPrice] = useState(product?.dollar_price ?? '')
  const [prices, setPrices] = useState(
    () =>
      Object.fromEntries(
        PRICES.map((price) => {
          const amount = product?.[`${price}_price`]
          const state: PriceState = {
            amount: amount == null ? '' : String(amount),
          }
          return [price, state]
        }),
      ) as Record<Price, PriceState>,
  )
  const [purchaseDate, setPurchaseDate] = useState(product?.purchase_price_date ?? '')
  const [dateTouched, setDateTouched] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [imageRemoved, setImageRemoved] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<'duplicate' | 'conflict' | null>(null)
  const [busy, setBusy] = useState(false)

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview)
  }, [preview])
  const shownImage = preview ?? (imageRemoved ? null : (product?.image ?? null))

  function setPrice(price: Price, change: Partial<PriceState>) {
    setPrices((current) => ({ ...current, [price]: { ...current[price], ...change } }))
  }

  function dateOfPurchase(): string {
    if (dateTouched) return purchaseDate
    return toAmount(prices.purchase.amount) ===
      (product?.purchase_price == null ? null : String(product.purchase_price))
      ? purchaseDate
      : today
  }

  const [preparing, setPreparing] = useState(false)
  const imageGeneration = useRef(0)
  useEffect(
    () => () => {
      imageGeneration.current++
    },
    [],
  )

  async function chooseImage(chosen: File | undefined) {
    if (!chosen) return
    const generation = ++imageGeneration.current
    setPreparing(true)
    const prepared = await prepareImage(chosen)
    if (generation !== imageGeneration.current) return
    setPreparing(false)
    chosen = prepared
    if (chosen.size > MAX_IMAGE_BYTES) {
      setErrors((current) => ({ ...current, image: 'حجم تصویر بیش از ۵ مگابایت است.' }))
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(chosen.type)) {
      setErrors((current) => ({ ...current, image: 'تصویر باید JPEG، PNG یا WebP باشد.' }))
      return
    }
    setErrors((current) => {
      const rest = { ...current }
      delete rest.image
      return rest
    })
    setFile(chosen)
    setImageRemoved(false)
  }

  async function save(confirmDuplicate: boolean) {
    if (preparing || writeBlocked) return
    const trimmedName = name.trim()
    const found: Record<string, string> = {}
    if (!trimmedName) found.name = 'نام محصول را وارد کنید.'
    setErrors(found)
    setProblem(null)
    if (Object.keys(found).length > 0) return

    // Send only what changed. Hidden fields are never in the form, so never in the request.
    const changes: Record<string, unknown> = {}
    if (trimmedName !== product?.name) changes.name = trimmedName
    if (sees('code') && (code.trim() || null) !== (product?.code ?? null))
      changes.code = code.trim() || null
    if (sees('supplier') && (supplier.trim() || null) !== (product?.supplier ?? null)) {
      changes.supplier = supplier.trim() || null
    }
    if (sees('dollar_price') && (dollarPrice.trim() || null) !== (product?.dollar_price ?? null)) {
      changes.dollar_price = dollarPrice.trim() || null
    }
    for (const price of PRICES) {
      if (!sees(`${price}_price`)) continue
      const amount = toAmount(prices[price].amount)
      const current = product?.[`${price}_price`]
      if (amount !== (current == null ? null : String(current))) changes[`${price}_price`] = amount
      // Without a picked date the server dates a changed price today.
      if (price === 'purchase' && dateTouched && amount !== null) {
        changes.purchase_price_date = purchaseDate
      }
    }
    if (confirmDuplicate) changes.confirm_duplicate_name = true

    setBusy(true)
    let saved = product
    const atomic = (!product || Object.keys(changes).length > 0) && (file !== null || imageRemoved)
    try {
      if (!product || Object.keys(changes).length > 0) {
        saved = atomic
          ? await saveProductWithImage(product, changes as ProductChanges, file, imageRemoved)
          : await saveProduct(product, changes as ProductChanges)
      }
    } catch (error) {
      const { code: errorCode, message } = errorDetail(error)
      if (errorCode === 'duplicate_name') setProblem('duplicate')
      else if (errorCode === 'version_conflict') setProblem('conflict')
      else
        setErrors({
          form:
            ['staff_daily_limit', 'staff_editing_locked'].includes(errorCode) && message
              ? message
              : (saveErrors[errorCode] ?? 'ذخیره انجام نشد. دوباره تلاش کنید.'),
        })
      void queryClient.invalidateQueries({ queryKey: ['staff-access'] })
      setBusy(false)
      return
    }
    if (!saved) return

    // The image is a separate request; the product itself is already saved at this point.
    let imageFailed = false
    let imageBusy = false
    try {
      if (!atomic && file) await uploadImage(saved.id, file)
      else if (!atomic && imageRemoved && product?.image) await removeImage(saved.id)
    } catch (error) {
      const detail = errorDetail(error)
      if (['staff_daily_limit', 'staff_editing_locked'].includes(detail.code)) {
        setErrors({ form: detail.message ?? saveErrors.staff_daily_limit! })
        void queryClient.invalidateQueries({ queryKey: ['staff-access'] })
        setBusy(false)
        return
      }
      imageFailed = true
      imageBusy = errorDetail(error).code === 'backup_in_progress'
    }
    await queryClient.invalidateQueries({ queryKey: ['staff-access'] })
    await queryClient.invalidateQueries({ queryKey: PRODUCTS_KEY })
    // A failed image is reported on the product's own page, so go there in that case.
    navigate(fromIncomplete && !imageFailed ? incompleteReturnPath : `/products/${saved.id}`, {
      replace: true,
      state: imageFailed ? { notice: imageBusy ? 'image_backup_busy' : 'image_failed' } : null,
    })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void save(false)
  }

  const fieldError = (field: string) =>
    errors[field] ? (
      <p id={`${field}-error`} className="mt-1 text-sm leading-6 text-red-700 dark:text-red-300">
        {errors[field]}
      </p>
    ) : null
  const invalid = (field: string) =>
    errors[field] ? { 'aria-invalid': true, 'aria-describedby': `${field}-error` } : {}

  return (
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
      {state.status === 'authenticated' && state.user.role === 'staff' ? (
        <p role="status" className="mx-auto w-full max-w-xl px-4 pt-3 text-sm">
          {staffNotice(staffAccess)}
        </p>
      ) : null}
      <fieldset
        disabled={busy || writeBlocked}
        className="mx-auto w-full min-w-0 max-w-xl flex-1 space-y-5 px-4 py-6"
      >
        <div>
          <label htmlFor="name" className="field-label">
            نام محصول
          </label>
          <input
            id="name"
            required
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field-input"
            {...invalid('name')}
          />
          {fieldError('name')}
        </div>

        {sees('code') ? (
          <div>
            <label htmlFor="code" className="field-label">
              کد
            </label>
            <input
              id="code"
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="field-input"
            />
          </div>
        ) : null}
        {sees('supplier') ? (
          <div>
            <label htmlFor="supplier" className="field-label">
              تأمین‌کننده
            </label>
            <input
              id="supplier"
              maxLength={200}
              value={supplier}
              onChange={(event) => setSupplier(event.target.value)}
              className="field-input"
            />
          </div>
        ) : null}

        {sees('purchase_price_date') ? (
          <div>
            <label htmlFor="purchase_price_date" className="field-label">
              تاریخ
            </label>
            <DateField
              id="purchase_price_date"
              value={dateOfPurchase() || today}
              onChange={(date) => {
                setPurchaseDate(date)
                setDateTouched(true)
              }}
            />
          </div>
        ) : null}
        {sees('dollar_price') ? (
          <div>
            <label htmlFor="dollar_price" className="field-label">
              قیمت دلار
            </label>
            <input
              id="dollar_price"
              type="text"
              value={dollarPrice}
              onChange={(event) => setDollarPrice(event.target.value)}
              className="field-input"
            />
          </div>
        ) : null}

        {PRICES.filter((price) => sees(`${price}_price`)).map((price) => (
          <fieldset key={price} className="space-y-3">
            <legend className="sr-only">{priceLabels[price]}</legend>
            <div>
              <label htmlFor={`${price}_price`} className="field-label">
                {priceLabels[price]}
              </label>
              <input
                id={`${price}_price`}
                type="text"
                value={prices[price].amount}
                onChange={(event) => setPrice(price, { amount: event.target.value })}
                className="field-input"
                {...invalid(`${price}_price`)}
              />
              {fieldError(`${price}_price`)}
            </div>
          </fieldset>
        ))}

        <div>
          <p className="field-label">تصویر</p>
          <div className="flex items-center gap-4">
            <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-300 bg-white dark:border-text-dark/25 dark:bg-charcoal">
              {shownImage ? (
                <img src={shownImage} alt="تصویر محصول" className="size-full object-contain" />
              ) : (
                <ImageOff size={28} className="text-slate-500" aria-hidden="true" />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div>
                <input
                  id="camera"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="peer sr-only"
                  onChange={(event) => {
                    chooseImage(event.target.files?.[0])
                    event.target.value = ''
                  }}
                  {...invalid('image')}
                />
                <label
                  htmlFor="camera"
                  className="secondary-button cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-charcoal dark:peer-focus-visible:ring-accent"
                >
                  <Camera size={18} aria-hidden="true" />
                  گرفتن عکس
                </label>
              </div>
              <input
                id="image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="peer sr-only"
                onChange={(event) => {
                  chooseImage(event.target.files?.[0])
                  event.target.value = '' // let the same file be chosen again
                }}
                {...invalid('image')}
              />
              <label
                htmlFor="image"
                className="secondary-button cursor-pointer peer-focus-visible:ring-2 peer-focus-visible:ring-charcoal dark:peer-focus-visible:ring-accent"
              >
                انتخاب تصویر
              </label>
              {shownImage ? (
                <button
                  type="button"
                  onClick={() => {
                    imageGeneration.current++
                    setPreparing(false)
                    setFile(null)
                    setImageRemoved(true)
                  }}
                  className="secondary-button"
                >
                  حذف تصویر
                </button>
              ) : null}
            </div>
          </div>
          {preparing ? (
            <p role="status" className="mt-2 flex items-center gap-2 text-sm">
              <LoaderCircle
                size={16}
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
              در حال آماده‌سازی و فشرده‌سازی تصویر...
            </p>
          ) : null}
          {busy && file ? (
            <p role="status" className="mt-2 flex items-center gap-2 text-sm">
              <LoaderCircle
                size={16}
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
              در حال بارگذاری تصویر…
            </p>
          ) : null}
          {fieldError('image')}
        </div>

        {errors.form ? (
          <p role="alert" className="form-error">
            {errors.form}
          </p>
        ) : null}
        {problem === 'duplicate' ? (
          <div role="alert" className="form-error">
            <p>محصول دیگری با همین نام ثبت شده است.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy || preparing || writeBlocked}
                onClick={() => void save(true)}
                className="focus-ring min-h-11 rounded-xl border border-current px-4 text-sm font-bold"
              >
                ذخیره با همین نام
              </button>
              <button
                type="button"
                onClick={() => {
                  setProblem(null)
                  document.getElementById('name')?.focus()
                }}
                className="focus-ring min-h-11 rounded-xl px-4 text-sm font-medium underline"
              >
                تغییر نام
              </button>
            </div>
          </div>
        ) : null}
        {problem === 'conflict' ? (
          <div role="alert" className="form-error">
            <p>
              این محصول هم‌زمان توسط شخص دیگری تغییر کرده است. برای دیدن آخرین اطلاعات، فرم را
              دوباره بارگذاری کنید. تغییرات ذخیره‌نشده شما از بین می‌رود.
            </p>
            <button
              type="button"
              onClick={onReload}
              className="focus-ring mt-3 min-h-11 rounded-xl border border-current px-4 text-sm font-bold"
            >
              بارگذاری دوباره
            </button>
          </div>
        ) : null}
      </fieldset>

      <div className="sticky bottom-0 border-t border-slate-200 bg-surface-light px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 dark:border-text-dark/15 dark:bg-charcoal">
        <button
          type="submit"
          disabled={busy || preparing || writeBlocked}
          className="primary-button mx-auto max-w-xl"
        >
          {busy ? 'در حال ذخیره…' : 'ذخیره'}
        </button>
      </div>
    </form>
  )
}

function EditProduct({ id }: { id: number }) {
  const query = useProduct(id)
  const [attempt, setAttempt] = useState(0)
  const fromIncomplete = useCameFromIncomplete()
  const incompleteReturnPath = useIncompleteReturnPath()
  const backTo = fromIncomplete ? incompleteReturnPath : `/products/${id}`

  if (query.isError) {
    const missing = errorDetail(query.error).code === 'product_not_found' || Number.isNaN(id)
    return (
      <FullScreen title="ویرایش محصول" backTo={fromIncomplete ? incompleteReturnPath : '/products'}>
        <div className="mx-auto w-full max-w-xl px-4 py-6">
          <p role="alert" className="form-error">
            {missing ? 'محصول پیدا نشد.' : 'محصول بارگذاری نشد. دوباره تلاش کنید.'}
          </p>
        </div>
      </FullScreen>
    )
  }
  // Wait for a fresh copy: a form opened on stale data would carry a new version number
  // with old values and overwrite someone else's change without a conflict (D143).
  if (!query.data || !query.isFetchedAfterMount) {
    return (
      <FullScreen title="ویرایش محصول" backTo={backTo}>
        <p role="status" className="px-4 py-6 text-center text-sm">
          در حال بارگذاری محصول…
        </p>
      </FullScreen>
    )
  }
  return (
    <FullScreen title="ویرایش محصول" backTo={backTo}>
      <ProductForm
        key={attempt}
        initial={query.data}
        onReload={() => void query.refetch().then(() => setAttempt((count) => count + 1))}
      />
    </FullScreen>
  )
}

export function ProductFormPage() {
  const { id } = useParams()
  if (id !== undefined) return <EditProduct id={Number(id)} />
  return (
    <FullScreen title="افزودن محصول" backTo="/products">
      <ProductForm initial={null} />
    </FullScreen>
  )
}
