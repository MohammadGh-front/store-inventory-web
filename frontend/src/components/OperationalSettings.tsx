import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { defaultContacts, type CatalogContacts } from '../catalog-contacts'
import { faDigits } from '../format'

export interface OperationalValues {
  hide_purchase_price_from_staff?: boolean
  staff_editing_locked?: boolean
  staff_daily_limit?: number | null
  catalog_contacts?: CatalogContacts
}

const panel =
  'rounded-2xl border border-slate-200 bg-white p-4 dark:border-text-dark/15 dark:bg-charcoal lg:p-5'
// Keep the familiar 20px checkbox face inside a full 44px native touch/focus target.
const checkbox =
  "focus-ring relative size-11 shrink-0 appearance-none rounded-lg before:absolute before:inset-3 before:rounded before:border before:border-slate-500 checked:before:border-accent-strong checked:before:bg-accent-strong after:absolute after:inset-0 after:grid after:place-items-center after:text-sm after:text-white checked:after:content-['✓'] dark:before:border-text-dark/60 dark:checked:before:border-accent dark:checked:before:bg-accent dark:after:text-charcoal"

function useSaveSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (body: OperationalValues) => (await api.patch('/settings', body)).data,
    onSuccess: async (saved: unknown) => {
      client.setQueryData(['settings'], saved)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['products'] }),
        client.invalidateQueries({ queryKey: ['staff-access'] }),
        client.invalidateQueries({ queryKey: ['staff-counters'] }),
        client.invalidateQueries({ queryKey: ['catalog'] }),
      ])
    },
  })
}

interface Counter {
  id: number
  display_name: string
  used: number
  remaining: number | null
}

export function StaffSettings({ settings }: { settings: OperationalValues }) {
  const [locked, setLocked] = useState(settings.staff_editing_locked ?? false)
  const [hidden, setHidden] = useState(settings.hide_purchase_price_from_staff ?? false)
  const [unlimited, setUnlimited] = useState(settings.staff_daily_limit === null)
  const [limit, setLimit] = useState(String(settings.staff_daily_limit ?? 30))
  const save = useSaveSettings()
  const client = useQueryClient()
  const counters = useQuery({
    queryKey: ['staff-counters'],
    queryFn: async () => (await api.get<{ items: Counter[] }>('/settings/staff')).data,
  })
  const reset = useMutation({
    mutationFn: async (id: number) => api.post(`/settings/staff/${id}/reset`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['staff-counters'] })
    },
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate({
      staff_editing_locked: locked,
      hide_purchase_price_from_staff: hidden,
      staff_daily_limit: unlimited ? null : Number(limit),
    })
  }
  return (
    <section className={panel} aria-labelledby="staff-settings-title">
      <h2 id="staff-settings-title" className="text-base font-bold">
        دسترسی و تغییرات کارکنان
      </h2>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={hidden}
            onChange={(event) => setHidden(event.target.checked)}
            className={checkbox}
          />
          پنهان کردن قیمت خرید از کارکنان
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={locked}
            onChange={(event) => setLocked(event.target.checked)}
            className={checkbox}
          />
          قفل تغییر محصولات برای کارکنان
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={unlimited}
            onChange={(event) => setUnlimited(event.target.checked)}
            className={checkbox}
          />
          تغییرات نامحدود
        </label>
        {!unlimited ? (
          <div>
            <label htmlFor="staff-daily-limit" className="field-label">
              سقف روزانه هر کارمند
            </label>
            <input
              id="staff-daily-limit"
              type="number"
              min="1"
              max="1000000"
              required
              value={limit}
              onChange={(event) => setLimit(event.target.value)}
              className="field-input"
            />
          </div>
        ) : null}
        <p className="text-xs leading-6 text-slate-600 dark:text-text-dark">
          شمارنده هر کارمند در نیمه‌شب تهران خودکار صفر می‌شود. باز کردن قفل، شمارنده را ریست
          نمی‌کند.
        </p>
        <button disabled={save.isPending} className="primary-button">
          ذخیره دسترسی کارکنان
        </button>
        {save.isSuccess ? (
          <p role="status" className="text-sm">
            تنظیمات کارکنان ذخیره شد.
          </p>
        ) : null}
        {save.isError ? (
          <p role="alert" className="form-error">
            تنظیمات ذخیره نشد. دوباره تلاش کنید.
          </p>
        ) : null}
      </form>
      <h3 className="mt-5 text-sm font-bold">شمارنده تغییرات امروز</h3>
      {counters.isPending ? (
        <p role="status" className="mt-2 text-sm">
          در حال بارگذاری شمارنده‌ها…
        </p>
      ) : counters.isError ? (
        <button className="secondary-button mt-2" onClick={() => void counters.refetch()}>
          تلاش دوباره برای شمارنده‌ها
        </button>
      ) : (
        <ul className="mt-2 divide-y divide-slate-200 dark:divide-text-dark/15">
          {counters.data.items.map((row) => (
            <li
              key={row.id}
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-3"
            >
              <div className="min-w-0 text-sm">
                <bdi className="[overflow-wrap:anywhere]">{row.display_name}</bdi>
                <p className="mt-1 text-xs">
                  مصرف‌شده: {faDigits(String(row.used))} · باقی‌مانده:{' '}
                  {row.remaining == null ? 'نامحدود' : faDigits(String(row.remaining))}
                </p>
              </div>
              <button
                disabled={reset.isPending}
                onClick={() => reset.mutate(row.id)}
                aria-label={`ریست شمارنده تغییرات ${row.display_name}`}
                className="secondary-button w-auto text-xs"
              >
                ریست شمارنده تغییرات
              </button>
            </li>
          ))}
        </ul>
      )}
      {reset.isError ? (
        <p role="alert" className="form-error">
          شمارنده ریست نشد. دوباره تلاش کنید.
        </p>
      ) : reset.isSuccess ? (
        <p role="status" className="text-sm">
          شمارنده امروز ریست شد.
        </p>
      ) : null}
    </section>
  )
}

const contactLabels = {
  title: 'عنوان کاتالوگ',
  store_title: 'نام فروشگاه',
  description: 'توضیحات فروشگاه',
  address: 'نشانی فروشگاه',
  instagram_url: 'پیوند اینستاگرام',
  bale_url: 'پیوند کانال بله',
}

export function ContactSettings({ contacts }: { contacts?: CatalogContacts }) {
  const [fields, setFields] = useState(contacts ?? defaultContacts)
  const [phones, setPhones] = useState(fields.phones.join('\n'))
  const save = useSaveSettings()
  return (
    <section className={panel} aria-labelledby="contact-settings-title">
      <h2 id="contact-settings-title" className="text-base font-bold">
        اطلاعات تماس کاتالوگ
      </h2>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate({
            catalog_contacts: {
              ...fields,
              phones: phones
                .split('\n')
                .map((phone) => phone.trim())
                .filter(Boolean),
            },
          })
        }}
        className="mt-3 space-y-3"
      >
        {Object.entries(contactLabels).map(([field, label]) => (
          <div key={field}>
            <label htmlFor={`catalog-${field}`} className="field-label">
              {label}
            </label>
            <input
              id={`catalog-${field}`}
              required={field === 'title' || field === 'store_title'}
              maxLength={
                field === 'description'
                  ? 600
                  : field === 'title' || field === 'store_title'
                    ? 100
                    : 300
              }
              type={field.endsWith('_url') ? 'url' : 'text'}
              value={fields[field as keyof typeof contactLabels]}
              onChange={(event) => setFields({ ...fields, [field]: event.target.value })}
              className="field-input"
            />
          </div>
        ))}
        <div>
          <label htmlFor="catalog-phones" className="field-label">
            شماره‌های تماس (هر شماره در یک خط، حداکثر ۵ شماره)
          </label>
          <textarea
            id="catalog-phones"
            rows={3}
            value={phones}
            onChange={(event) => setPhones(event.target.value)}
            className="field-input"
            dir="ltr"
          />
        </div>
        <button disabled={save.isPending} className="primary-button">
          ذخیره اطلاعات تماس
        </button>
        {save.isError ? (
          <p role="alert" className="form-error">
            اطلاعات ذخیره نشد. شماره‌ها و پیوندهای HTTPS را بررسی کنید.
          </p>
        ) : save.isSuccess ? (
          <p role="status" className="text-sm">
            اطلاعات تماس ذخیره شد.
          </p>
        ) : null}
      </form>
    </section>
  )
}
