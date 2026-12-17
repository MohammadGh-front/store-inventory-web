import { api, errorDetail } from './api'

export interface SystemStatus {
  available: boolean
  reason?: string
  containers?: { service: string; state: string; health: string }[]
  cpu_percent?: number
  memory_total?: number
  memory_used?: number
  disk_total?: number
  disk_used?: number
  uptime_seconds?: number
  ssl_expires?: string | null
  current_commit?: string
  deploy_available?: boolean
  maintenance_blocked?: boolean
  maintenance_active?: boolean
}
export interface Version {
  commit: string
  title: string
}
export interface Versions {
  available: boolean
  current_commit: string
  items: Version[]
}
export interface OperationInput {
  action:
    | 'restart'
    | 'migrate'
    | 'deploy'
    | 'rollback'
    | 'restore'
    | 'confirm-stable'
    | 'resolve-failure'
    | 'delete-backup'
  service?: string
  version?: string
  backup_id?: string
  safety_id?: string
  source?: 'local' | 's3' | 'safety'
  object_key?: string
}
export interface Job {
  id: string
  status: string
  stage: string
  created_at: string
  request: OperationInput & { actor: string }
  previous_commit?: string
  target_commit?: string
  error_code?: string
  result?: { healthy?: boolean; local?: string; s3?: string; previous_commit?: string }
}
export interface SafetyBackup {
  id: string
  kind?: string
  created_at: string
  status: string
  stable: boolean
  resolved: boolean
  pruned?: boolean
  safety_filename?: string
  error_code?: string
}
export interface OffsiteBackup {
  object_key: string
  size: number
  modified_at: string
}
export interface Confirmation {
  confirmed: true
  current_password: string
}

export async function developerGet<T>(path: string): Promise<T> {
  return (await api.get<T>(`/developer/${path}`)).data
}
export async function startOperation(input: OperationInput, confirmation: Confirmation) {
  return (await api.post<Job>('/developer/operations', { ...input, ...confirmation })).data
}

const messages: Record<string, string> = {
  invalid_current_password: 'رمز عبور فعلی درست نیست.',
  account_locked: 'حساب موقتاً قفل شده است. پس از پایان زمان قفل دوباره تلاش کنید.',
  host_helper_unavailable: 'ارتباط با سرویس نگهداری برقرار نیست. نصب و وضعیت سرویس را بررسی کنید.',
  host_operation_rejected:
    'درخواست توسط سرویس نگهداری رد شد. وضعیت و تاریخچه عملیات را بررسی کنید.',
  maintenance_in_progress: 'عملیات نگهداری فعال است. پس از پایان آن دوباره تلاش کنید.',
  operator_reconciliation_required:
    'پایان عملیات قبلی نامشخص است؛ بررسی و رفع قفل توسط مالک سرور لازم است.',
  s3_unavailable: 'فضای S3 در دسترس نیست. اتصال و تنظیمات را بررسی کنید.',
  s3_not_configured: 'ابتدا تنظیمات S3 را ذخیره کنید.',
  disk_low: 'فضای کافی برای دریافت و بررسی پشتیبان وجود ندارد.',
  control_upgrade_required: 'این نسخه به ارتقای سرویس نگهداری توسط مالک سرور نیاز دارد.',
  database_restore_required: 'بازگشت این نسخه به بازیابی تأییدشدهٔ پایگاه داده نیاز دارد.',
  version_not_approved: 'نسخه دیگر در فهرست نسخه‌های تأییدشده نیست. فهرست را تازه‌سازی کنید.',
  version_already_current: 'همین نسخه اکنون منتشر شده است.',
  backup_busy: 'تهیه یا ارسال پشتیبان فعال است؛ پس از پایان دوباره تلاش کنید.',
  backup_not_available: 'این پشتیبان برای بازیابی در دسترس نیست.',
  restore_failed:
    'بازیابی ناموفق بود. سرویس برنامه متوقف مانده است؛ تاریخچه و پشتیبان ایمنی را بررسی کنید.',
  host_command_failed: 'عملیات سرور ناموفق بود؛ وضعیت سرویس‌ها و تاریخچه را بررسی کنید.',
  maintenance_completion_uncertain:
    'نتیجهٔ عملیات قطعی نیست؛ مالک سرور باید وضعیت واقعی را بررسی کند.',
  network_error: 'ارتباط با سرور برقرار نشد. اتصال را بررسی کنید.',
  not_found: 'این نشانی در دسترس نیست. نشست و دسترسی حساب را بررسی کنید.',
}
export function developerError(error: unknown): string {
  return developerReason(errorDetail(error).code)
}
export function developerReason(code?: string): string {
  return messages[code ?? ''] ?? 'عملیات انجام نشد. وضعیت و تاریخچه عملیات را بررسی کنید.'
}
export const operationLabels: Record<OperationInput['action'], string> = {
  restart: 'راه‌اندازی دوباره',
  migrate: 'اجرای مهاجرت‌ها',
  deploy: 'انتشار نسخه',
  rollback: 'بازگشت نسخه',
  restore: 'بازیابی پشتیبان',
  'confirm-stable': 'تأیید پایداری',
  'resolve-failure': 'تأیید رفع خرابی',
  'delete-backup': 'حذف پشتیبان',
}
export const jobLabels: Record<string, string> = {
  queued: 'در صف',
  running: 'در حال اجرا',
  succeeded: 'موفق',
  failed: 'ناموفق',
  partial: 'بخشی ناموفق',
}
