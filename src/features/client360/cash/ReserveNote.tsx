import { format, parseISO } from 'date-fns'
import { Lock } from 'lucide-react'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CashPosition } from '@/types/cash'

/**
 * Says how much of the client's cash is a Cash Reserve and why, so the RM
 * doesn't withdraw or invest it. Renders nothing without a reserve.
 */
export function ReserveNote({ cash, className }: { cash: CashPosition; className?: string }) {
  if (!cash.reserves.length) return null
  return (
    <div className={cn('flex items-start gap-3 rounded-lg border border-caution-200 bg-caution-100/60 px-3 py-2.5 text-sm', className)}>
      <Lock className="mt-0.5 size-4 shrink-0 text-caution-1000" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {cash.reserved > 0 ? `${formatCompactINR(cash.reserved)} of their cash is a Cash Reserve. Don’t withdraw or invest it.` : 'They want a Cash Reserve, but there’s no cash for it yet.'}
        </p>
        <ul className="text-xs text-caution-1000">
          {cash.reserves.map((r) => (
            <li key={r.goal.id}>
              {r.goal.name === 'Cash Reserve' ? '' : `${r.goal.name}: `}
              {r.goal.purpose || 'Kept liquid'} · {formatCompactINR(r.goal.target)}
              {r.short > 0 ? `, short by ${formatCompactINR(r.short)}` : ''} · review by {format(parseISO(r.goal.targetDate), 'd MMM yyyy')}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
