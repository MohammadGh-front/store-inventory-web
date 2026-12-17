import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errorDetail } from './api'

export interface BackupRow {
  id: string
  trigger: 'manual' | 'scheduled'
  status: 'pending' | 'processing' | 'retry_wait' | 'succeeded' | 'failed' | 'expired' | 'deleted'
  local_available?: boolean
  stage: string
  attempts: number
  filename: string | null
  size: number | null
  sha256: string | null
  error_code: string | null
  created_at: string
  updated_at: string
  completed_at: string | null
  next_attempt_at: string | null
  s3_status:
    | 'skipped'
    | 'pending'
    | 'processing'
    | 'sent'
    | 'failed'
    | 'cancelled'
    | 'delete_pending'
    | 'deleted'
  s3_attempts: number
  s3_error_code: string | null
}

export interface BackupConfig {
  time: string
  timezone: string
  retention_days: number
  s3_enabled: boolean
  s3_endpoint: string
  s3_bucket: string
  s3_region: string
  s3_access_key: string
  s3_secret_key: string
}

export interface BackupSettings {
  config: BackupConfig
  available: boolean
}

interface BackupPage {
  items: BackupRow[]
  next_offset: number | null
}

export const BACKUPS_KEY = ['backups'] as const
export const BACKUP_SETTINGS_KEY = ['backup-settings'] as const

export function useBackups() {
  return useInfiniteQuery({
    queryKey: BACKUPS_KEY,
    queryFn: async ({ pageParam }) =>
      (await api.get<BackupPage>('/backups', { params: { offset: pageParam, limit: 50 } })).data,
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_offset,
    refetchInterval: 5000,
  })
}

export function useBackupSettings() {
  return useQuery({
    queryKey: BACKUP_SETTINGS_KEY,
    queryFn: async () => (await api.get<BackupSettings>('/backups/settings')).data,
    // A window-focus refresh must not replace an Admin's unfinished settings form.
    refetchOnWindowFocus: false,
  })
}

export function useTriggerBackup() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => (await api.post<BackupRow>('/backups')).data,
    onSuccess: () => client.invalidateQueries({ queryKey: BACKUPS_KEY }),
  })
}

export function useRetryUpload() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.post<BackupRow>(`/backups/${id}/retry-upload`)).data,
    onSuccess: () => client.invalidateQueries({ queryKey: BACKUPS_KEY }),
  })
}

export function useSaveBackupSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (changes: Partial<BackupConfig>) =>
      (await api.patch<BackupSettings>('/backups/settings', changes)).data,
    onSuccess: (saved) => client.setQueryData(BACKUP_SETTINGS_KEY, saved),
  })
}

/** Refresh expired cookies through Axios, then let the browser stream the file to disk. */
export async function downloadBackup(row: BackupRow): Promise<void> {
  const fresh = (await api.get<BackupRow>(`/backups/${encodeURIComponent(row.id)}`)).data
  if (fresh.status !== 'succeeded') throw new Error('backup_not_available')
  const anchor = document.createElement('a')
  anchor.href = `/api/backups/${encodeURIComponent(row.id)}/download`
  anchor.download = row.filename ?? 'backup.tar.gz.gpg'
  anchor.click()
}

const messages: Record<string, string> = {
  backup_not_configured: 'پشتیبان‌گیری هنوز آماده نشده است. با توسعه‌دهنده تماس بگیرید.',
  backup_settings_unreadable: 'تنظیمات پشتیبان‌گیری خوانده نشد. از توسعه‌دهنده کمک بگیرید.',
  invalid_backup_settings: 'زمان، منطقه زمانی، مدت نگه‌داری و اطلاعات فضای ابری را بررسی کنید.',
  backup_not_available: 'این فایل هنوز برای دریافت آماده نیست.',
  backup_file_missing: 'فایل پشتیبان در دسترس نیست. از توسعه‌دهنده کمک بگیرید.',
  s3_destination_changed: 'مقصد فضای ابری تغییر کرده است. یک پشتیبان تازه تهیه کنید.',
  s3_not_configured: 'ابتدا تنظیمات فضای ابری را کامل و ذخیره کنید.',
  upload_not_failed: 'این ارسال در وضعیت تلاش دوباره نیست. فهرست را تازه‌سازی کنید.',
  disk_low: 'فضای ذخیره‌سازی کم است. از توسعه‌دهنده بخواهید فضا را آزاد کند، سپس دوباره تلاش کنید.',
  pg_dump_failed: 'تهیه نسخه پایگاه داده انجام نشد. از توسعه‌دهنده کمک بگیرید.',
  gpg_failed: 'رمزگذاری فایل انجام نشد. از توسعه‌دهنده کمک بگیرید.',
  product_writes_busy: 'تغییر محصولات هنوز تمام نشده است. پس از چند لحظه دوباره تلاش کنید.',
  worker_interrupted: 'پشتیبان‌گیری پیش از پایان متوقف شد.',
  s3_upload_failed: 'ارسال به فضای ابری انجام نشد. اتصال و تنظیمات را بررسی کنید.',
  s3_delete_failed: 'پاک‌سازی نسخه قدیمی در فضای ابری انجام نشد؛ سامانه دوباره تلاش می‌کند.',
  network_error: 'ارتباط با سرور برقرار نشد. اتصال را بررسی و دوباره تلاش کنید.',
}

export function backupError(error: unknown): string {
  const local = error instanceof Error ? messages[error.message] : undefined
  if (local) return local
  return messages[errorDetail(error).code] ?? 'عملیات انجام نشد. دوباره تلاش کنید.'
}

export function backupReason(code: string | null): string | null {
  return code ? (messages[code] ?? 'پشتیبان‌گیری انجام نشد. از توسعه‌دهنده کمک بگیرید.') : null
}

export const backupStatus: Record<BackupRow['status'], string> = {
  pending: 'در صف شروع',
  processing: 'در حال تهیه',
  retry_wait: 'در انتظار تلاش بعدی',
  succeeded: 'آماده دریافت',
  failed: 'ناموفق',
  expired: 'پایان نگه‌داری',
  deleted: 'حذف‌شده',
}

export const cloudStatus: Record<BackupRow['s3_status'], string> = {
  skipped: 'ارسال نشده',
  pending: 'در صف ارسال',
  processing: 'در حال ارسال',
  sent: 'ارسال شد',
  failed: 'ارسال ناموفق',
  cancelled: 'ارسال متوقف شد',
  delete_pending: 'در انتظار پاک‌سازی',
  deleted: 'پاک‌شده خودکار',
}

export function backupStage(row: BackupRow): string {
  const stages: Record<string, string> = {
    waiting_for_writes: 'در انتظار پایان تغییر محصولات',
    dumping_database: 'تهیه نسخه پایگاه داده',
    packing_images: 'بسته‌بندی تصاویر',
    encrypting: 'رمزگذاری فایل',
    complete: 'پشتیبان آماده است',
  }
  return stages[row.stage] ?? backupStatus[row.status]
}

export function backupSize(bytes: number | null): string {
  if (bytes == null) return '—'
  const units = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toLocaleString('fa-IR', { maximumFractionDigits: 1 })} ${units[index]}`
}
