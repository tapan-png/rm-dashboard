import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Copy, Printer, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { TONE_CLASSES, type CalculatorMeta } from '@/features/tools/calculators/registry'

export interface CalcSummary {
  inputs: [string, string][]
  results: [string, string][]
}

export const DISCLAIMER =
  'Estimates to help plan, not investment, tax or insurance advice. Returns aren’t guaranteed and tax rules can change.'

/**
 * Layout for every calculator: inputs on the left, live results on the right,
 * and Copy / Print / Reset so the RM can share the numbers during a call.
 */
export function CalculatorShell({
  meta,
  inputs,
  results,
  summary,
  onReset,
  extraActions,
  wideInputs = false,
}: {
  meta: CalculatorMeta
  inputs: ReactNode
  results: ReactNode
  summary: CalcSummary
  onReset: () => void
  extraActions?: ReactNode
  /** Give inputs more room (capital gains has a table of sales) */
  wideInputs?: boolean
}) {
  const { profile } = useAuth()
  const Icon = meta.icon
  const signature = `Shared by ${profile.name}, Billions (${profile.arn})`

  const copySummary = async () => {
    const lines = [
      `${meta.title} calculator`,
      '',
      ...summary.inputs.map(([k, v]) => `${k}: ${v}`),
      '',
      ...summary.results.map(([k, v]) => `${k}: ${v}`),
      '',
      DISCLAIMER,
      signature,
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      toast.success('Summary copied. Paste it into WhatsApp or email.')
    } catch {
      toast.error('Couldn’t copy. Your browser blocked the clipboard.')
    }
  }

  return (
    <div className="mx-auto max-w-7xl" data-print-area>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Button variant="ghost" size="icon" asChild className="mt-0.5 shrink-0" data-print-hide>
            <Link to="/tools/calculators" aria-label="All calculators">
              <ArrowLeft />
            </Link>
          </Button>
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', TONE_CLASSES[meta.tone])}>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{meta.title}</h1>
            <p className="text-sm text-muted-foreground">{meta.description}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2" data-print-hide>
          {extraActions}
          <Button variant="outline" onClick={copySummary}>
            <Copy />
            Copy summary
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer />
            Print or PDF
          </Button>
          <Button variant="ghost" onClick={onReset}>
            <RotateCcw />
            Reset
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'grid items-start gap-6',
          wideInputs ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]' : 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]',
        )}
      >
        <Card className="py-5" data-print-hide>
          <CardContent className="space-y-5 px-5">{inputs}</CardContent>
        </Card>

        <div className="space-y-4 lg:sticky lg:top-20">
          {/* On paper, list the inputs above the results instead of showing the form */}
          <div className="hidden rounded-lg border p-4 print:block">
            <p className="mb-2 text-sm font-medium">Inputs</p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
              {summary.inputs.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          {results}
          <p className="text-xs text-muted-foreground">
            {DISCLAIMER} <span className="hidden print:inline">{signature}.</span>
          </p>
        </div>
      </div>
    </div>
  )
}
