import persianCalendar from 'react-date-object/calendars/persian'
import persianLocale from 'react-date-object/locales/persian_fa'
import DatePickerExport, { DateObject } from 'react-multi-date-picker'

/** Jalali dates on the client. The API writes them as `1405/09/09`, in Latin digits. */

/**
 * These packages are CommonJS. The production bundler hands their default export over
 * wrapped as `{ default: value }`, while the dev server and the tests hand over the value
 * itself. Rendering the wrapped form crashes React, so unwrap it either way.
 */
function unwrap<T>(imported: T): T {
  return (imported as { default?: T }).default ?? imported
}

export const persian = unwrap(persianCalendar)
export const persianFa = unwrap(persianLocale)
export const DatePicker = unwrap(DatePickerExport)
export { DateObject }

export function today(): DateObject {
  return new DateObject({ calendar: persian, locale: persianFa })
}

export function toText(date: DateObject): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.year}/${pad(date.month.number)}/${pad(date.day)}`
}

export function todayJalali(): string {
  return toText(today())
}

export function toDateObject(text: string): DateObject {
  const [year = 0, month = 1, day = 1] = text.split('/').map(Number)
  // Day 1 first, so changing the month can never overflow into the next one.
  return today().setDay(1).setYear(year).setMonth(month).setDay(day)
}
