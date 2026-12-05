import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { faDigits } from '../format'
import { DateObject, today, toDateObject, toText } from '../jalali'

interface DateFieldProps {
  id: string
  /** A Jalali date in Latin digits, `YYYY/MM/DD`. */
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

const weekdays = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']

/** Native modal semantics, labelled day buttons, RTL arrows, and Jalali arithmetic. */
export function DateField({ id, value, onChange, disabled = false }: DateFieldProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(value)
  const [month, setMonth] = useState(value)
  const [open, setOpen] = useState(false)
  const view = toDateObject(month).setDay(1)
  const limit = toText(today())
  const days = Array.from({ length: view.month.length }, (_, index) =>
    toDateObject(toText(view)).setDay(index + 1),
  )
  const cells: (DateObject | null)[] = [...Array<null>(view.weekDay.index).fill(null), ...days]
  while (cells.length % 7) cells.push(null)

  useEffect(() => {
    if (open) dialog.current?.querySelector<HTMLButtonElement>(`[data-date="${draft}"]`)?.focus()
  }, [draft, open])

  function show() {
    if (disabled || open) return
    setDraft(value)
    setMonth(value)
    setOpen(true)
    dialog.current?.showModal()
  }

  function close() {
    dialog.current?.close()
    setOpen(false)
    input.current?.focus()
  }

  function shiftMonth(amount: number) {
    const next = new DateObject(view).add(amount, 'month')
    if (toText(next) > limit || next.year < 1) return
    setMonth(toText(next))
    setDraft(toText(next))
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, date: DateObject) {
    const offsets: Record<string, number> = {
      ArrowRight: -1,
      ArrowLeft: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    }
    const change = offsets[event.key]
    if (change == null) return
    event.preventDefault()
    const next = new DateObject(date).add(change, 'day')
    if (toText(next) > limit || next.year < 1) return
    setDraft(toText(next))
    setMonth(toText(next))
  }

  return (
    <>
      <input
        id={id}
        ref={input}
        value={faDigits(value)}
        readOnly
        role="combobox"
        inputMode="none"
        disabled={disabled}
        className="field-input cursor-pointer"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-dialog`}
        onClick={show}
        onKeyDown={(event) => {
          if (['Enter', ' ', 'ArrowDown'].includes(event.key)) {
            event.preventDefault()
            show()
          }
        }}
      />
      <dialog
        ref={dialog}
        id={`${id}-dialog`}
        aria-labelledby={`${id}-title`}
        onCancel={() => {
          setOpen(false)
        }}
        onClose={() => setOpen(false)}
        className="m-auto max-h-[90dvh] w-[calc(100%-0.5rem)] max-w-sm overflow-y-auto rounded-2xl border border-slate-300 bg-surface-light p-0 text-charcoal shadow-xl backdrop:bg-charcoal-deep/70 dark:border-text-dark/25 dark:bg-charcoal dark:text-text-dark"
      >
        <h2 id={`${id}-title`} className="px-3 pt-4 text-lg font-bold">
          انتخاب تاریخ
        </h2>
        <div className="flex items-center justify-between gap-1 px-2 py-2">
          <button
            type="button"
            className="focus-ring min-h-11 rounded px-2 text-sm"
            onClick={() => shiftMonth(-1)}
          >
            ماه قبل
          </button>
          <p aria-live="polite" className="text-sm font-bold">
            {view.month.name} {faDigits(String(view.year))}
          </p>
          <button
            type="button"
            className="focus-ring min-h-11 rounded px-2 text-sm"
            disabled={toText(new DateObject(view).add(1, 'month')) > limit}
            onClick={() => shiftMonth(1)}
          >
            ماه بعد
          </button>
        </div>
        <table
          role="grid"
          className="w-full table-fixed border-collapse text-center text-sm"
          aria-label={`${view.month.name} ${faDigits(String(view.year))}`}
        >
          <thead>
            <tr>
              {weekdays.map((day) => (
                <th key={day} scope="col" className="h-8 text-xs font-medium">
                  <abbr title={day} className="no-underline">
                    {day.slice(0, 1)}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: cells.length / 7 }, (_, row) => (
              <tr key={row}>
                {cells.slice(row * 7, row * 7 + 7).map((date, column) => (
                  <td key={column} className="p-0">
                    {date ? (
                      <button
                        type="button"
                        data-date={toText(date)}
                        tabIndex={toText(date) === draft ? 0 : -1}
                        disabled={toText(date) > limit}
                        aria-label={faDigits(toText(date))}
                        aria-pressed={toText(date) === draft}
                        aria-current={toText(date) === limit ? 'date' : undefined}
                        onKeyDown={(event) => navigate(event, date)}
                        onClick={() => setDraft(toText(date))}
                        className={`focus-ring min-h-11 w-full rounded-lg disabled:opacity-40 ${toText(date) === draft ? 'bg-accent font-bold text-on-accent' : 'hover:bg-charcoal/10 dark:hover:bg-text-dark/10'}`}
                      >
                        {faDigits(String(date.day))}
                      </button>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-3 py-2 text-sm" aria-live="polite">
          تاریخ انتخاب‌شده: <bdi>{faDigits(draft)}</bdi>
        </p>
        <div className="flex gap-2 border-t border-slate-200 p-3 dark:border-text-dark/20">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              onChange(draft)
              close()
            }}
          >
            تأیید
          </button>
          <button type="button" className="secondary-button" onClick={close}>
            انصراف
          </button>
        </div>
      </dialog>
    </>
  )
}
