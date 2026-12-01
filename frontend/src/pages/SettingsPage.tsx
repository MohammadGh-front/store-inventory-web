import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { encode } from 'uqr'
import { api } from '../api'

interface AppSettings {
  catalog_enabled: boolean
  /** The address inside the QR code; null until the Developer sets `PUBLIC_APP_URL` (D169). */
  catalog_url: string | null
}

const SETTINGS_KEY = ['settings'] as const
const QR_BORDER = 4 // the white margin, in modules, that scanners need
const QR_PIXELS = 1024 // size of the downloaded image, large enough to print (D88)
const panel =
  'mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-text-dark/15 dark:bg-charcoal'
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

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function downloadSvg(modules: boolean[][]) {
  const size = modules.length
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ` +
    `width="${QR_PIXELS}" height="${QR_PIXELS}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#fff"/>` +
    `<path fill="#000" d="${qrPath(modules)}"/></svg>`
  download(new Blob([svg], { type: 'image/svg+xml' }), 'catalog-qr.svg')
}

function downloadPng(modules: boolean[][]) {
  const size = modules.length
  const scale = Math.ceil(QR_PIXELS / size) // whole pixels per module keep the edges sharp
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * scale
  const context = canvas.getContext('2d')
  if (!context) return
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#000'
  modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) context.fillRect(x * scale, y * scale, scale, scale)
    }),
  )
  canvas.toBlob((blob) => {
    if (blob) download(blob, 'catalog-qr.png')
  }, 'image/png')
}

function CatalogQr({ url }: { url: string }) {
  const modules = qrModules(url)
  return (
    <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start">
      <svg
        role="img"
        aria-label="کد QR کاتالوگ"
        viewBox={`0 0 ${modules.length} ${modules.length}`}
        shapeRendering="crispEdges"
        className="size-44 shrink-0 rounded-xl border border-slate-200 bg-white"
      >
        <path fill="#000" d={qrPath(modules)} />
      </svg>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">نشانی کاتالوگ</p>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="focus-ring mt-1 block break-all rounded text-left text-sm text-accent-strong underline dark:text-accent"
        >
          {url}
        </a>
        <p className={`${muted} mt-2`}>
          کد QR به همین نشانی می‌رود. پیش از چاپ، آن را با تلفن همراه امتحان کنید.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadPng(modules)}
            className="secondary-button w-auto"
          >
            <Download size={18} aria-hidden="true" />
            دریافت PNG
          </button>
          <button
            type="button"
            onClick={() => downloadSvg(modules)}
            className="secondary-button w-auto"
          >
            <Download size={18} aria-hidden="true" />
            دریافت SVG
          </button>
        </div>
      </div>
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
      <h1 className="text-2xl font-bold leading-tight lg:text-3xl">تنظیمات</h1>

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
            <h2 id="catalog-heading" className="text-lg font-bold">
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
          <p className={`${muted} mt-3`}>
            وقتی کاتالوگ روشن است، هر کسی که نشانی یا کد QR آن را داشته باشد، بدون ورود به برنامه،
            نام، تصویر، قیمت خرده‌فروشی و قیمت عمده‌فروشی کالاها را می‌بیند. کد، تأمین‌کننده و قیمت
            خرید هرگز در کاتالوگ نمایش داده نمی‌شود.
          </p>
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
    </section>
  )
}
