/** Display formatting. The API speaks integers and Latin-digit Jalali dates; the UI shows Persian. */

const number = new Intl.NumberFormat('fa-IR')
// fa-IR uses the Persian calendar, so timestamps are shown as Jalali dates.
const dateTime = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
export const EMPTY = '—'

export function faDigits(text: string): string {
  return text.replace(/\d/g, (digit) => PERSIAN_DIGITS.charAt(Number(digit)))
}

/** A price as grouped Persian digits, or «—» when it has not been entered (D140). */
export function faPrice(amount: number | null | undefined): string {
  return amount == null ? EMPTY : number.format(amount)
}

export function toman(amount: number | null | undefined): string {
  return amount == null ? EMPTY : `${number.format(amount)} تومان`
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
