import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { encode } from 'uqr'
import { api } from '../api'
import {
  StaffSettings,
  ContactSettings,
  type OperationalValues,
} from '../components/OperationalSettings'

interface AppSettings extends OperationalValues {
  catalog_enabled: boolean
  /** The address inside the QR code; null until the Developer sets `PUBLIC_APP_URL` (D169). */
  catalog_url: string | null
  /** Bale notifications (P7 Q&A batch). Unconfigured means the bot token or chat ID is empty. */
  bale_enabled: boolean
  bale_bot_token: string
  bale_chat_id: string
}

const SETTINGS_KEY = ['settings'] as const
const QR_BORDER = 4 // the white margin, in modules, that scanners need
const QR_PIXELS = 1024 // size of the downloaded image, large enough to print (D88)
const panel =
  'rounded-2xl border border-slate-200 bg-white p-4 dark:border-text-dark/15 dark:bg-charcoal lg:p-5'
const muted = 'text-sm leading-7 text-slate-600 dark:text-text-dark'

/** Dark and light modules, row by row, margin included. */
function qrModules(text: string): boolean[][] {
  return encode(text, { ecc: 'M', border: QR_BORDER }).data
}

function qrPath(modules: boolean[][]): string {
  return modules
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('')
}

function svgBlob(modules: boolean[][]): Blob {
  const size = modules.length
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ` +
    `width="${QR_PIXELS}" height="${QR_PIXELS}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#fff"/>` +
    `<path fill="#000" d="${qrPath(modules)}"/></svg>`
  return new Blob([svg], { type: 'image/svg+xml' })
}

async function pngBlob(modules: boolean[][]): Promise<Blob> {
  const size = modules.length
  const scale = Math.ceil(QR_PIXELS / size) // whole pixels per module keep the edges sharp
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * scale
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas unavailable')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#000'
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) context.fillRect(x * scale, y * scale, scale, scale)
    }),
  )
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.size && blob.type === 'image/png') resolve(blob)
      else reject(new Error('PNG encoding failed'))
    }, 'image/png')
  })
}

function CatalogQr({ url }: { url: string }) {
  const modules = useMemo(() => qrModules(url), [url])
  const [files, setFiles] = useState<{ source: string; svg: string; png: string | null } | null>(
    null,
  )
  useEffect(() => {
    let active = true
    const svg = URL.createObjectURL(svgBlob(modules))
    let png: string | null = null
    // Prepare before clicking: Safari retains the download's user gesture, and
    // object URLs stay alive until the QR changes or the settings page closes.
    void pngBlob(modules)
      .catch(() => null)
      .then((blob) => {
        if (!active) return
        png = blob ? URL.createObjectURL(blob) : null
        setFiles({ source: url, svg, png })
      })
    return () => {
      active = false
      URL.revokeObjectURL(svg)
      if (png) URL.revokeObjectURL(png)
    }
  }, [modules, url])
  const ready = files?.source === url ? files : null
  return (
    <div className="mt-3 flex items-center gap-3 lg:gap-4">
      <svg
        role="img"
        aria-label="کد QR کاتالوگ"
        viewBox={`0 0 ${modules.length} ${modules.length}`}
        shapeRendering="crispEdges"
        className="size-20 shrink-0 rounded-xl border border-slate-200 bg-white min-[360px]:size-24 sm:size-28 lg:size-36"
      >
        <rect width={modules.length} height={modules.length} fill="#fff" />
        <path fill="#000" d={qrPath(modules)} />
      </svg>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">نشانی کاتالوگ</p>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="focus-ring mt-1 block min-h-11 break-all rounded py-1 text-left text-xs leading-5 text-accent-strong underline dark:text-accent min-[360px]:text-sm"
        >
          {url}
        </a>
        <div className="mt-2 flex flex-wrap gap-2">
          {ready?.png ? (
            <a
              href={ready.png}
              download="catalog-qr.png"
              aria-label="دریافت PNG"
              className="secondary-button w-auto px-2 text-xs sm:text-sm"
            >
              <Download size={16} aria-hidden="true" className="shrink-0" />
              <span>
                <span className="sr-only sm:not-sr-only">دریافت </span>PNG
              </span>
            </a>
          ) : (
            <p role="status" className={muted}>
              {ready
                ? 'ساخت PNG انجام نشد. از SVG استفاده کنید یا صفحه را دوباره باز کنید.'
                : 'در حال آماده‌سازی کد QR…'}
            </p>
          )}
          {ready ? (
            <a
              href={ready.svg}
              download="catalog-qr.svg"
              aria-label="دریافت SVG"
              className="secondary-button w-auto px-2 text-xs sm:text-sm"
            >
              <Download size={16} aria-hidden="true" className="shrink-0" />
              <span>
                <span className="sr-only sm:not-sr-only">دریافت </span>SVG
              </span>
            </a>
          ) : null}
        </div>
      </div>
    </div>
  )
}

interface BaleFields {
  bale_enabled: boolean
  bale_bot_token: string
  bale_chat_id: string
}

function BaleSection({
  settings,
  queryClient,
}: {
  settings: AppSettings
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const [token, setToken] = useState(settings.bale_bot_token)
  const [chatId, setChatId] = useState(settings.bale_chat_id)
  const save = useMutation({
    mutationFn: async (fields: BaleFields) =>
      (await api.patch<AppSettings>('/settings', fields)).data,
    onSuccess: (saved) => queryClient.setQueryData(SETTINGS_KEY, saved),
  })

  return (
    <div className={panel}>
      <div className="flex items-center justify-between gap-4">
        <h2 id="bale-heading" className="text-base font-bold lg:text-lg">
          پیام‌رسان بله
        </h2>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="text-sm font-medium">
            {settings.bale_enabled ? 'روشن' : 'خاموش'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.bale_enabled}
            aria-labelledby="bale-heading"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({
                bale_enabled: !settings.bale_enabled,
                bale_bot_token: token,
                bale_chat_id: chatId,
              })
            }
            className="focus-ring flex min-h-11 items-center rounded-full disabled:opacity-60"
          >
            <span
              className={`relative block h-8 w-14 rounded-full transition-colors motion-reduce:transition-none ${
                settings.bale_enabled ? 'bg-accent' : 'bg-slate-400 dark:bg-text-dark/40'
              }`}
            >
              <span
                className={`absolute top-1 block size-6 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${
                  settings.bale_enabled ? 'start-7' : 'start-1'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      <form
        className="mt-3 grid grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate({
            bale_enabled: settings.bale_enabled,
            bale_bot_token: token,
            bale_chat_id: chatId,
          })
        }}
      >
        <div className="min-w-0">
          <label htmlFor="bale-token" className="text-sm font-medium">
            توکن ربات
          </label>
          <input
            id="bale-token"
            type="password"
            autoComplete="off"
            dir="ltr"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            className="field-input mt-1"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="bale-chat-id" className="text-sm font-medium">
            شناسه چت
          </label>
          <input
            id="bale-chat-id"
            type="text"
            autoComplete="off"
            dir="ltr"
            value={chatId}
            onChange={(event) => setChatId(event.target.value)}
            className="field-input mt-1"
          />
        </div>
        {save.isError ? (
          <p role="alert" className="form-error col-span-2">
            تغییر ذخیره نشد. دوباره تلاش کنید.
          </p>
        ) : null}
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={save.isPending} className="primary-button w-auto">
            ذخیره
          </button>
          <Link
            to="/bale-outbox"
            className="focus-ring inline-flex min-h-11 items-center rounded px-1 text-sm font-medium text-accent-strong underline dark:text-accent"
          >
            صف پیام‌های بله
          </Link>
        </div>
      </form>
    </div>
  )
}

/** Admin only. Each feature adds its own section here (D158); the catalog is the first. */
export function SettingsPage() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: async () => (await api.get<AppSettings>('/settings')).data,
  })
  const save = useMutation({
    mutationFn: async (enabled: boolean) =>
      (await api.patch<AppSettings>('/settings', { catalog_enabled: enabled })).data,
    onSuccess: (saved) => queryClient.setQueryData(SETTINGS_KEY, saved),
  })
  const settings = query.data

  return (
    <section>
      <h1 className="sr-only font-bold lg:not-sr-only lg:text-3xl">تنظیمات</h1>
      <div className="space-y-4 lg:mt-6 lg:space-y-6">
        {query.isPending ? (
          <p role="status" className={`${muted} mt-6`}>
            در حال بارگذاری تنظیمات…
          </p>
        ) : !settings ? (
          <div role="alert" className="form-error mt-6 flex flex-wrap items-center gap-3">
            <span>تنظیمات بارگذاری نشد.</span>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-bold underline"
            >
              تلاش دوباره
            </button>
          </div>
        ) : (
          <div className={panel}>
            <div className="flex items-center justify-between gap-4">
              <h2 id="catalog-heading" className="text-base font-bold lg:text-lg">
                کاتالوگ مشتریان
              </h2>
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="text-sm font-medium">
                  {settings.catalog_enabled ? 'روشن' : 'خاموش'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.catalog_enabled}
                  aria-labelledby="catalog-heading"
                  disabled={save.isPending}
                  onClick={() => save.mutate(!settings.catalog_enabled)}
                  className="focus-ring flex min-h-11 items-center rounded-full disabled:opacity-60"
                >
                  <span
                    className={`relative block h-8 w-14 rounded-full transition-colors motion-reduce:transition-none ${
                      settings.catalog_enabled ? 'bg-accent' : 'bg-slate-400 dark:bg-text-dark/40'
                    }`}
                  >
                    <span
                      className={`absolute top-1 block size-6 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${
                        settings.catalog_enabled ? 'start-7' : 'start-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
            {save.isError ? (
              <p role="alert" className="form-error mt-3">
                تغییر ذخیره نشد. دوباره تلاش کنید.
              </p>
            ) : null}

            {settings.catalog_url ? (
              <CatalogQr url={settings.catalog_url} />
            ) : (
              <p
                role="note"
                className={`${muted} mt-5 border-t border-slate-200 pt-4 dark:border-text-dark/15`}
              >
                نشانی عمومی برنامه هنوز تنظیم نشده است. برای ساخت کد QR، توسعه‌دهنده باید مقدار{' '}
                <code dir="ltr">PUBLIC_APP_URL</code> را روی سرور تنظیم کند.
              </p>
            )}
          </div>
        )}

        {settings ? <BaleSection settings={settings} queryClient={queryClient} /> : null}
        {settings ? <StaffSettings settings={settings} /> : null}
        {settings ? <ContactSettings contacts={settings.catalog_contacts} /> : null}
      </div>
    </section>
  )
}
