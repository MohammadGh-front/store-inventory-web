import type { StaffAccess } from './auth-context'
import { faDigits } from './format'

export function staffNotice(access: StaffAccess | undefined, compact = false): string {
  if (!access) return compact ? 'بررسی دسترسی…' : 'در حال بررسی دسترسی تغییر محصولات…'
  if (access.locked)
    return compact ? 'تغییرات قفل شده' : 'تغییر محصولات برای کارکنان توسط مدیر قفل شده است.'
  if (access.remaining === 0)
    return compact
      ? 'سقف امروز تکمیل شده'
      : 'سقف تغییرات روزانه شما تکمیل شده است. پس از ریست مدیر یا شروع روز بعد دوباره تلاش کنید.'
  if (access.remaining == null) return compact ? 'تغییرات نامحدود' : 'تغییرات روزانه: نامحدود'
  return `${compact ? 'مانده امروز' : 'تغییرات باقی‌مانده امروز'}: ${faDigits(String(access.remaining))}`
}
