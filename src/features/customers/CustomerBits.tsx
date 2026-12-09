import { Link } from 'react-router-dom'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { formatPct, initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import { STAGE_LABEL, type Client } from '@/types/client'
import { SOURCE_SHORT, type HoldingSource } from '@/types/portfolio'
import { FLAG_LABEL, FLAG_TONE, type FlagId } from './insights'

export const FLAG_STYLE: Record<'risk' | 'warn' | 'good' | 'info', string> = {
  risk: 'bg-negative-100 text-negative-800',
  warn: 'bg-caution-100 text-caution-1000',
  good: 'bg-positive-100 text-positive-900',
  info: 'bg-brand-100 text-brand-800',
}

export function FlagChip({ flag, className }: { flag: FlagId; className?: string }) {
  return (
    <Badge variant="secondary" className={cn('font-normal', FLAG_STYLE[FLAG_TONE[flag]], className)}>
      {FLAG_LABEL[flag]}
    </Badge>
  )
}

const STAGE_STYLE: Record<Client['stage'], string> = {
  client: 'bg-positive-100 text-positive-900',
  app: 'bg-brand-100 text-brand-800',
  lead: 'bg-muted text-muted-foreground',
}

export function StageBadge({ stage, className }: { stage: Client['stage']; className?: string }) {
  return (
    <Badge variant="secondary" className={cn('font-normal', STAGE_STYLE[stage], className)}>
      {STAGE_LABEL[stage]}
    </Badge>
  )
}

const SOURCE_STYLE: Record<HoldingSource, string> = {
  billions: 'bg-brand-100 text-brand-800',
  aa: 'bg-muted text-foreground',
  mfc: 'bg-muted text-foreground',
  manual: 'bg-caution-100 text-caution-1000',
}

/** Where a holding came from: Billions, AA (with the institution), MF Central or added by hand */
export function SourceTag({ source, detail }: { source: HoldingSource; detail?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded px-1.5 py-px text-xs font-medium whitespace-nowrap', SOURCE_STYLE[source])}>
      {SOURCE_SHORT[source]}
      {detail ? ` · ${detail}` : ''}
    </span>
  )
}

/** A gain or loss with its sign and colour, so colour isn't the only signal */
export function Change({ value, suffix = '%', digits = 1, className }: { value: number | null | undefined; suffix?: string; digits?: number; className?: string }) {
  if (value === null || value === undefined || Number.isNaN(value)) return <span className={cn('text-muted-foreground', className)}>–</span>
  const zero = +value.toFixed(digits) === 0
  return (
    <span className={cn('tabular-nums', !zero && (value > 0 ? 'text-positive-800' : 'text-negative-800'), className)}>
      {zero ? '' : value > 0 ? '+' : '−'}
      {suffix === '%' ? formatPct(Math.abs(value), digits) : `${Math.abs(value).toFixed(digits)}${suffix}`}
    </span>
  )
}

export function CustomerAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <Avatar className={cn('size-8', className)}>
      <AvatarFallback className="bg-brand-100 text-xs font-medium text-brand-800">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}

/** A customer's name linking to their 360 view */
export function CustomerLink({ client, className }: { client: Pick<Client, 'id' | 'name'>; className?: string }) {
  return (
    <Link to={`/customers/clients/${client.id}`} className={cn('font-medium hover:underline', className)}>
      {client.name}
    </Link>
  )
}
