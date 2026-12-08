import { useState } from 'react'
import { addDays, addMonths, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { WEEK_OPTS } from './calendarUtils'

/** The small month in the left panel, as in Google Calendar. */
export function MiniMonth({
  selected,
  today,
  onPick,
  busyDays,
}: {
  selected: Date
  today: Date
  onPick: (d: Date) => void
  /** yyyy-MM-dd keys of days with client meetings */
  busyDays?: Set<string>
}) {
  const [month, setMonth] = useState(() => startOfMonth(selected))
  // Follow the main calendar when it moves to another month
  const [lastSelected, setLastSelected] = useState(selected)
  if (!isSameDay(lastSelected, selected)) {
    setLastSelected(selected)
    if (!isSameMonth(month, selected)) setMonth(startOfMonth(selected))
  }

  const start = startOfWeek(month, WEEK_OPTS)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))

  return (
    <div className="select-none">
      <div className="mb-1 flex items-center justify-between px-1">
        <p className="text-sm font-medium">{format(month, 'MMMM yyyy')}</p>
        <div className="flex">
          <button type="button" aria-label="Previous month" className="rounded-full p-1 hover:bg-muted" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" aria-label="Next month" className="rounded-full p-1 hover:bg-muted" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="py-1">
            {d}
          </span>
        ))}
        {days.map((d) => {
          const isToday = isSameDay(d, today)
          const isSel = isSameDay(d, selected)
          const busy = busyDays?.has(format(d, 'yyyy-MM-dd'))
          return (
            <button
              key={d.toISOString()}
              type="button"
              onClick={() => onPick(d)}
              aria-label={format(d, 'd MMMM yyyy')}
              aria-current={isToday ? 'date' : undefined}
              className={cn(
                'relative mx-auto my-0.5 flex size-7 items-center justify-center rounded-full text-xs tabular-nums transition-colors',
                !isSameMonth(d, month) && 'text-muted-foreground/60',
                isSameMonth(d, month) && 'text-foreground',
                isToday && 'bg-primary font-semibold text-primary-foreground',
                !isToday && isSel && 'bg-brand-100 font-semibold text-brand-900',
                !isToday && !isSel && 'hover:bg-muted',
              )}
            >
              {format(d, 'd')}
              {busy && !isToday && <span className="absolute bottom-0.5 size-1 rounded-full bg-brand-600" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
