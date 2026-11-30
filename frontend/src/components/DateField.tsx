import 'react-multi-date-picker/styles/backgrounds/bg-dark.css'
import 'react-multi-date-picker/styles/layouts/mobile.css'
import { DateObject, DatePicker, persian, persianFa, today, toDateObject, toText } from '../jalali'

interface DateFieldProps {
  id: string
  /** A Jalali date in Latin digits, `YYYY/MM/DD`. */
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

/** Jalali date picker that opens as a touch-friendly overlay (D34, D87). */
export function DateField({ id, value, onChange, disabled = false }: DateFieldProps) {
  // The form has no theme switch, so reading the theme once per render is enough.
  const dark = document.documentElement.classList.contains('dark')
  return (
    <DatePicker
      id={id}
      value={toDateObject(value)}
      onChange={(date) => {
        if (date instanceof DateObject) onChange(toText(date))
      }}
      calendar={persian}
      locale={persianFa}
      format="YYYY/MM/DD"
      maxDate={today()} // no future dates (D145)
      // The date is picked from the calendar, never typed, so it cannot be malformed.
      editable={false}
      disabled={disabled}
      className={dark ? 'rmdp-mobile bg-dark' : 'rmdp-mobile'}
      mobileLabels={{ OK: 'تأیید', CANCEL: 'انصراف' }}
      inputClass="field-input"
      containerClassName="block w-full"
    />
  )
}
