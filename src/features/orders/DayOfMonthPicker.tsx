import { useRef, useState, type KeyboardEvent } from 'react'
import { format } from 'date-fns'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ordinal } from '@/lib/format'
import { cn } from '@/lib/utils'
import { firstRunDate } from './runDates'

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1)
const COLS = 7

/**
 * A day of the month, 1–28 (every month has these days), picked from a small
 * calendar-style grid. Arrow keys move between days; Enter or Space picks one.
 */
export function DayOfMonthPicker({ value, onChange, label }: { value: number; onChange: (day: number) => void; label: string }) {
  const [open, setOpen] = useState(false)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const pick = (d: number) => {
    onChange(d)
    setOpen(false)
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, d: number) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS, Home: 1 - d, End: 28 - d }[e.key]
    if (step === undefined) return
    e.preventDefault()
    const next = Math.min(28, Math.max(1, d + step))
    refs.current[next - 1]?.focus()
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-44 justify-between font-normal" aria-label={`${label}: ${ordinal(value)} of each month`}>
            <span className="flex items-center gap-2">
              <CalendarDays className="text-muted-foreground" />
              {ordinal(value)} of each month
            </span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-auto p-2"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            refs.current[value - 1]?.focus()
          }}
        >
          <div role="group" aria-label={`${label}, day of the month`} className="grid grid-cols-7 gap-1">
            {DAYS.map((d) => {
              const on = d === value
              return (
                <button
                  key={d}
                  ref={(el) => {
                    refs.current[d - 1] = el
                  }}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${ordinal(d)} of each month`}
                  tabIndex={on ? 0 : -1}
                  onClick={() => pick(d)}
                  onKeyDown={(e) => onKey(e, d)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-md text-sm tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    on ? 'bg-primary font-medium text-primary-foreground' : 'hover:bg-muted',
                  )}
                >
                  {d}
                </button>
              )
            })}
          </div>
          <p className="px-1 pt-2 text-xs text-muted-foreground">29th–31st aren’t offered: not every month has them.</p>
        </PopoverContent>
      </Popover>
      <span className="text-xs text-muted-foreground tabular-nums">First on {format(firstRunDate(value), 'd MMM yyyy')}</span>
    </div>
  )
}
