import { useState } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { saveRiskProfile } from '@/api/customers'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { Client } from '@/types/client'
import type { RiskLevel, RiskRecord } from '@/types/profile'
import { levelOf, RISK_LEVELS, RISK_QUESTIONS, scoreOf } from './risk'

/** Five segments, Conservative to Aggressive, with the level filled */
export function RiskScale({ level }: { level: RiskLevel }) {
  return (
    <div>
      <div className="flex gap-1" aria-hidden>
        {([1, 2, 3, 4, 5] as RiskLevel[]).map((l) => (
          <span key={l} className={cn('h-2 flex-1 rounded-sm', l <= level ? 'bg-brand-700' : 'bg-muted')} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>Conservative</span>
        <span>Aggressive</span>
      </div>
    </div>
  )
}

/**
 * Retake the risk profile with the client (on a call, or with ops). One
 * question at a time, then the result with every answer editable.
 */
export function RiskFlow({ client, current, onClose }: { client: Client; current: RiskRecord; onClose: () => void }) {
  const [answers, setAnswers] = useState<(number | undefined)[]>(() => RISK_QUESTIONS.map(() => undefined))
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const done = step >= RISK_QUESTIONS.length
  const first = client.name.split(' ')[0]

  const pick = (i: number) => {
    const next = [...answers]
    next[step] = i
    setAnswers(next)
    // Go to the first unanswered question, or the result
    const gap = next.findIndex((a) => a === undefined)
    setStep(gap === -1 ? RISK_QUESTIONS.length : gap)
  }

  const level = done ? levelOf(scoreOf(answers as number[])) : null
  const save = async () => {
    setSaving(true)
    try {
      await saveRiskProfile(client.id, answers as number[])
      toast.success(`Risk profile updated to ${RISK_LEVELS[level!].label}. ${first} sees it in the app.`)
      onClose()
    } catch {
      toast.error('Couldn’t save the risk profile. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" onFocusOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{done ? 'Their risk profile' : 'Retake the risk profile'}</DialogTitle>
          <DialogDescription>
            {done ? 'Check the answers with them before saving.' : `Ask ${first} each question and pick what they say. Required as per SEBI guidelines.`}
          </DialogDescription>
        </DialogHeader>

        {!done ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon-sm" disabled={step === 0} onClick={() => setStep(step - 1)} aria-label="Previous question">
                <ArrowLeft />
              </Button>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${(step / RISK_QUESTIONS.length) * 100}%` }} />
              </div>
              <span className="text-xs text-muted-foreground tabular-nums">
                {step + 1} of {RISK_QUESTIONS.length}
              </span>
            </div>
            <p className="text-base font-medium">{RISK_QUESTIONS[step].question}</p>
            <div className="space-y-2" role="radiogroup" aria-label={RISK_QUESTIONS[step].question}>
              {RISK_QUESTIONS[step].options.map((o, i) => (
                <button
                  key={o.label}
                  type="button"
                  role="radio"
                  aria-checked={answers[step] === i}
                  onClick={() => pick(i)}
                  className={cn('w-full rounded-lg border p-3 text-left text-sm hover:bg-muted/50', answers[step] === i && 'border-brand-700 bg-brand-50')}
                >
                  <span className="font-medium">{o.label}</span>
                  {o.detail && <span className="block text-xs text-muted-foreground">{o.detail}</span>}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Their answer on file: {RISK_QUESTIONS[step].options[current.answers[step]]?.label ?? 'none'}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg bg-brand-50 p-4">
              <p className="text-xs text-brand-800">Risk profile</p>
              <p className="text-lg font-semibold">{RISK_LEVELS[level!].label}</p>
              <div className="my-2">
                <RiskScale level={level!} />
              </div>
              <p className="text-sm">{RISK_LEVELS[level!].meaning}</p>
            </div>
            {level !== current.level && (
              <p className="rounded-md bg-caution-100 px-3 py-2 text-xs text-caution-1000">
                Changes from {RISK_LEVELS[current.level].label}. After saving, {first} sees how to rebalance in the app, and suitability checks use the new profile.
              </p>
            )}
            <div>
              <h3 className="mb-1 text-sm font-medium">Their answers</h3>
              <ul className="divide-y text-sm">
                {RISK_QUESTIONS.map((q, i) => (
                  <li key={q.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-xs text-muted-foreground">{q.short}</span>
                      {q.options[answers[i]!].label}
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => setStep(i)}>
                      Edit
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={save} disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                Save risk profile
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
