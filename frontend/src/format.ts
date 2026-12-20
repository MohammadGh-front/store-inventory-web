/** Display formatting for text prices and Latin-digit Jalali dates. */

const number = new Intl.NumberFormat('fa-IR')
// fa-IR uses the Persian calendar, so timestamps are shown as Jalali dates.
const dateTime = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
export const EMPTY = '—'

export function faDigits(text: string): string {
  return text.replace(/\d/g, (digit) => PERSIAN_DIGITS.charAt(Number(digit)))
}

/** Group numeric prices in Persian; preserve other text and use «—» for missing prices. */
export function faPrice(amount: string | number | null | undefined): string {
  if (amount == null) return EMPTY
  if (typeof amount === 'number') return number.format(amount)
  const numeric = amount
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[,٬\s\u200c\u200d]/g, '')
  if (!/^\d+$/.test(numeric)) return amount
  return faDigits(numeric.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '٬'))
}

/** A Jalali date from the API (`1405/09/09`) in Persian digits. */
export function faDate(date: string | null | undefined): string {
  return date ? faDigits(date) : EMPTY
}

export function faDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}

/** Keep only the digits of what was typed, as Latin digits; Persian and Arabic digits count. */
export function onlyDigits(text: string): string {
  return text
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/\D/g, '')
}
