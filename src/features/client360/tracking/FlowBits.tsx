import { useEffect, useRef, useState, type ReactNode } from 'react'
import { addYears, format } from 'date-fns'
import { CheckCircle2, CircleSlash, Loader2, Lock, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCompactINR } from '@/lib/format'
import { cn } from '@/lib/utils'
import { lowerLabel, TYPE_LABEL } from './assetTypes'
import type { FoundAccount } from './discover'
import type { LinkedTypeId } from './store'

/** Step counter and title at the top of each flow step */
export function StepHead({ step, total, title, children }: { step?: number; total?: number; title: string; children?: ReactNode }) {
  return (
    <div className="space-y-1">
      {step !== undefined && total !== undefined && total > 1 && (
        <p className="text-xs font-medium text-muted-foreground">
          Step {step} of {total}
        </p>
      )}
      <h3 className="text-base font-medium">{title}</h3>
      {children && <div className="text-sm text-muted-foreground">{children}</div>}
    </div>
  )
}

export function StepActions({ onBack, children }: { onBack?: () => void; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t pt-4">
      {onBack ? (
        <Button type="button" variant="ghost" onClick={onBack}>
          Back
        </Button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}

export function AaFooter() {
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <ShieldCheck className="size-3.5 shrink-0" />
      Powered by RBI-regulated Account Aggregator <span className="font-medium text-brand-700">Finvu</span>
    </p>
  )
}

/* ---------- OTP ---------- */

function OtpBoxes({ value, onChange, onEnter, invalid, describedBy }: { value: string; onChange: (v: string) => void; onEnter: () => void; invalid: boolean; describedBy?: string }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => {
    refs.current[0]?.focus()
  }, [])
  const set = (i: number, d: string) => {
    const chars = value.padEnd(6, ' ').split('')
    chars[i] = d || ' '
    onChange(chars.join('').trimEnd().replace(/ /g, ''))
  }
  return (
    <div className="flex gap-2" role="group" aria-label="6-digit code">
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          value={value[i] ?? ''}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={cn(
            'size-11 rounded-lg border bg-background text-center text-lg font-medium tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
            invalid && 'border-destructive',
          )}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '')
            if (d.length > 1) {
              // Typed past this box, or pasted the whole code
              onChange((value.slice(0, i) + d).slice(0, 6))
              refs.current[Math.min(5, i + d.length)]?.focus()
              return
            }
            set(i, d)
            if (d && i < 5) refs.current[i + 1]?.focus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              onEnter()
            }
            if (e.key === 'Backspace' && !value[i] && i > 0) {
              e.preventDefault()
              set(i - 1, '')
              refs.current[i - 1]?.focus()
            }
            if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus()
            if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus()
          }}
          onPaste={(e) => {
            const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
            if (d) {
              e.preventDefault()
              onChange(d)
              refs.current[Math.min(5, d.length)]?.focus()
            }
          }}
        />
      ))}
    </div>
  )
}

/** Code entry, resend timer and verifying, shared by every OTP screen */
export function useOtp(onVerified: () => void, autoSend = true) {
  const [sent, setSent] = useState(autoSend)
  const [sending, setSending] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [left, setLeft] = useState(autoSend ? 30 : 0)
  const [verifying, setVerifying] = useState(false)
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [left])
  const send = () => {
    setSending(true)
    setTimeout(() => {
      setSending(false)
      setSent(true)
      setCode('')
      setError('')
      setLeft(30)
    }, 600)
  }
  const verify = () => {
    if (code.length !== 6) {
      setError('Enter all 6 digits of the code.')
      return
    }
    setVerifying(true)
    setTimeout(() => {
      setVerifying(false)
      onVerified()
    }, 700)
  }
  const change = (v: string) => {
    setCode(v)
    if (error) setError('')
  }
  return { sent, sending, code, error, left, verifying, send, verify, change }
}
type Otp = ReturnType<typeof useOtp>

/** "Ask Priya for the code", the six boxes, the error and the resend timer */
export function OtpEntry({ otp, mobile, clientFirst, id = 'otp' }: { otp: Otp; mobile: string; clientFirst: string; id?: string }) {
  return (
    <div className="space-y-3">
      <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
        Ask {clientFirst} for the code sent to <span className="font-medium tabular-nums">{mobile}</span>.
      </p>
      <OtpBoxes value={otp.code} onChange={otp.change} onEnter={otp.verify} invalid={!!otp.error} describedBy={otp.error ? `${id}-error` : undefined} />
      {otp.error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {otp.error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Any 6-digit code works in this demo.</p>
      )}
      <p className="text-xs text-muted-foreground">
        {otp.left > 0 ? (
          <>Didn’t get it? Resend in 0:{String(otp.left).padStart(2, '0')}</>
        ) : (
          <button type="button" className="font-medium text-brand-700 underline-offset-2 hover:underline" onClick={otp.send} disabled={otp.sending}>
            {otp.sending ? 'Sending…' : 'Resend OTP'}
          </button>
        )}
      </p>
    </div>
  )
}

/**
 * The OTP the client receives, which the RM enters as they read it out. The
 * code is sent as the step opens, as in the app. Any 6-digit code works in the demo.
 */
export function OtpStep({
  step,
  total,
  title,
  what,
  mobile,
  clientFirst,
  verifyLabel = 'Verify',
  onBack,
  onVerified,
  footer,
  extra,
}: {
  step?: number
  total?: number
  title: string
  /** Who sent it and what it's for */
  what: ReactNode
  /** Masked mobile */
  mobile: string
  clientFirst: string
  verifyLabel?: string
  onBack?: () => void
  onVerified: () => void
  footer?: ReactNode
  /** Other actions next to Verify, such as Skip */
  extra?: ReactNode
}) {
  const otp = useOtp(onVerified)
  return (
    <div className="space-y-4">
      <StepHead step={step} total={total} title={title}>
        {what}
      </StepHead>
      <OtpEntry otp={otp} mobile={mobile} clientFirst={clientFirst} />
      {footer}
      <StepActions onBack={onBack}>
        {extra}
        <Button type="button" onClick={otp.verify} disabled={otp.verifying}>
          {otp.verifying && <Loader2 className="animate-spin" />}
          {verifyLabel}
        </Button>
      </StepActions>
    </div>
  )
}

/* ---------- MF Central ---------- */

/** The three things the client does on MF Central, as the app lists them */
export const MF_STEPS = ['Enter OTP on MF Central', 'Select ‘All AMCs’ and Generate QR', 'Select ‘Download QR’']

/** The MF Central website, framed, with which of its three steps this is */
export function McFrame({ step, children }: { step: number; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-brand-700">
          <span className="size-4 rounded-sm bg-brand-700" aria-hidden />
          MF Central
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Lock className="size-3" />
          mfcentral.com
        </span>
      </div>
      <p className="border-b px-3 py-1.5 text-xs text-muted-foreground">
        <span className="font-medium tracking-wide">
          STEP {step} OF {MF_STEPS.length}
        </span>{' '}
        · {MF_STEPS[step - 1]}
      </p>
      <div className="space-y-3 px-3 py-4">{children}</div>
    </div>
  )
}

/** The consolidated account statement QR that MF Central generates. Drawn, not real. */
export function CasQr({ size = 136 }: { size?: number }) {
  const [cells] = useState(() => {
    let seed = 7
    const rnd = () => {
      seed = (seed * 9301 + 49297) % 233280
      return seed / 233280
    }
    const out: [number, number][] = []
    for (let y = 0; y < 25; y++)
      for (let x = 0; x < 25; x++) {
        if ((x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16)) continue
        if (rnd() > 0.52) out.push([x, y])
      }
    return out
  })
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <path d={`M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z`} fillRule="evenodd" />
      <rect x={x + 2} y={y + 2} width={3} height={3} />
    </g>
  )
  return (
    <svg width={size} height={size} viewBox="-1 -1 27 27" className="fill-foreground" role="img" aria-label="CAS QR code" shapeRendering="crispEdges">
      <rect x={-1} y={-1} width={27} height={27} className="fill-background" />
      {cells.map(([x, y]) => (
        <rect key={`${x}.${y}`} x={x} y={y} width={1} height={1} />
      ))}
      {finder(0, 0)}
      {finder(18, 0)}
      {finder(0, 18)}
    </svg>
  )
}

/* ---------- Account Aggregator: finding and picking accounts ---------- */

/** Finvu looking for accounts on the client's mobile. Moves on by itself. */
export function FindingStep({ title, detail, onDone }: { title: string; detail: ReactNode; onDone: () => void }) {
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })
  useEffect(() => {
    const t = setTimeout(() => doneRef.current(), 1300)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center" aria-live="polite">
      <Loader2 className="size-8 animate-spin text-brand-700" />
      <h3 className="text-base font-medium">{title}</h3>
      <p className="text-sm text-muted-foreground">{detail}</p>
      <AaFooter />
    </div>
  )
}

export interface PickItem {
  key: string
  name: string
  detail: string
}
export interface PickGroup {
  key: string
  typeId: LinkedTypeId
  institution: string
  /** Not yet linked with Finvu, so the institution sends its own OTP after approval */
  needsOtp: boolean
  items: PickItem[]
}

/** Accounts Finvu found, grouped by institution, each with a tick */
export function AccountGroups({ groups, isOn, onToggle }: { groups: PickGroup[]; isOn: (key: string) => boolean; onToggle: (key: string) => void }) {
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.key} className="overflow-hidden rounded-lg border">
          <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
            <span className="min-w-0 truncate text-sm font-semibold">{g.institution}</span>
            <span className={cn('shrink-0 rounded px-1.5 py-px text-xs', g.needsOtp ? 'bg-caution-100 text-caution-800' : 'bg-muted text-muted-foreground')}>{g.needsOtp ? 'Needs OTP' : 'Linked'}</span>
          </div>
          <ul className="divide-y">
            {g.items.map((it) => (
              <li key={it.key}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-muted/40">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{it.name}</span>
                    {it.detail && <span className="block text-xs text-muted-foreground">{it.detail}</span>}
                  </span>
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={isOn(it.key)} onChange={() => onToggle(it.key)} aria-label={`Track ${it.name}, ${g.institution}`} />
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/* ---------- Account Aggregator consent ---------- */

const AA_DATA: Partial<Record<LinkedTypeId, string>> = {
  mf: 'Mutual fund folios: units and transactions',
  stocks: 'Demat holdings: stocks, ETFs, gold bonds and REITs',
  bank: 'Bank accounts and FDs: balances and transactions',
  nps: 'NPS: holdings and contributions',
  insurance: 'Insurance policies: cover and premiums',
}

/** The consent the client approves on Finvu, as the app shows it */
export function ConsentCard({ types, renew }: { types: LinkedTypeId[]; renew?: boolean }) {
  const aa = types.filter((t) => AA_DATA[t])
  const [until] = useState(() => format(addYears(new Date(), 1), 'd MMM yyyy'))
  const rows: [string, ReactNode][] = [
    [
      'Data shared',
      <ul key="d" className="space-y-0.5">
        {aa.map((t) => (
          <li key={t}>{AA_DATA[t]}</li>
        ))}
      </ul>,
    ],
    [renew ? 'Renewed till' : 'Valid till', until],
    ['Updates', 'Daily'],
    ['Purpose', 'Wealth tracking on Billions'],
  ]
  return (
    <div className="rounded-lg border">
      <p className="flex items-center gap-1.5 border-b bg-muted/40 px-3 py-2 text-xs font-medium">
        <Lock className="size-3.5" />
        Consent details
      </p>
      <dl className="divide-y text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[7rem_1fr] gap-3 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/* ---------- Discovery ---------- */

export interface DiscoveryJob {
  id: string
  /** Who we're fetching from */
  source: string
  typeId: LinkedTypeId
  found: FoundAccount[]
}

/** Fetching from each institution in turn, with what each one returned */
export function Discovery({ jobs, onDone }: { jobs: DiscoveryJob[]; onDone: () => void }) {
  const [done, setDone] = useState(0)
  const finished = done >= jobs.length
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  })
  useEffect(() => {
    if (finished) {
      const t = setTimeout(() => doneRef.current(), 500)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setDone((d) => d + 1), 700 + (done % 2) * 250)
    return () => clearTimeout(t)
  }, [done, finished])
  return (
    <div className="space-y-4">
      <StepHead title={finished ? 'All fetched' : 'Fetching their accounts'}>This takes a few seconds. Values come in as each one answers.</StepHead>
      <ul className="divide-y rounded-lg border text-sm" aria-live="polite">
        {jobs.map((j, i) => {
          const count = j.found.length
          const value = j.found.reduce((s, f) => s + f.holdings.reduce((x, h) => x + h.value, 0), 0)
          const state = i < done ? (count ? 'found' : 'none') : i === done ? 'busy' : 'wait'
          return (
            <li key={j.id} className="flex items-center gap-3 px-3 py-2.5">
              {state === 'found' ? (
                <CheckCircle2 className="size-4 shrink-0 text-positive-700" />
              ) : state === 'none' ? (
                <CircleSlash className="size-4 shrink-0 text-muted-foreground" />
              ) : state === 'busy' ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-brand-700" />
              ) : (
                <span className="size-4 shrink-0 rounded-full border" />
              )}
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate', state === 'wait' && 'text-muted-foreground')}>{j.source}</span>
                <span className="block text-xs text-muted-foreground">{TYPE_LABEL[j.typeId]}</span>
              </span>
              <span className="shrink-0 text-right text-xs">
                {state === 'found' ? (
                  <>
                    <span className="block">
                      {count} {j.typeId === 'insurance' ? (count === 1 ? 'policy' : 'policies') : count === 1 ? 'account' : 'accounts'}
                    </span>
                    {value > 0 && <span className="block font-medium tabular-nums">{formatCompactINR(value)}</span>}
                  </>
                ) : state === 'none' ? (
                  <span className="text-muted-foreground">None found</span>
                ) : state === 'busy' ? (
                  <span className="text-muted-foreground">Fetching…</span>
                ) : null}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ---------- Result ---------- */

/** Accounts found, value per asset type, and what wasn't found */
export function ResultSummary({ jobs, clientFirst, renewed = [], notes = [] }: { jobs: DiscoveryJob[]; clientFirst: string; renewed?: LinkedTypeId[]; notes?: string[] }) {
  const byType = new Map<LinkedTypeId, FoundAccount[]>()
  jobs.forEach((j) => byType.set(j.typeId, [...(byType.get(j.typeId) ?? []), ...j.found]))
  const found = [...byType.entries()].filter(([, f]) => f.length)
  const missing = jobs.filter((j) => !j.found.length)
  const accounts = found.reduce((s, [, f]) => s + f.length, 0)
  const total = found.reduce((s, [, f]) => s + f.reduce((x, a) => x + a.holdings.reduce((y, h) => y + h.value, 0), 0), 0)
  const [until] = useState(() => format(addYears(new Date(), 1), 'd MMM yyyy'))
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-positive-700" />
        <div>
          <h3 className="text-base font-medium">{accounts ? `${accounts} ${accounts === 1 ? 'account' : 'accounts'} linked` : renewed.length ? 'Consent renewed' : 'Nothing new found'}</h3>
          <p className="text-sm text-muted-foreground">
            {accounts ? (
              <>
                <span className="font-semibold text-foreground tabular-nums">{formatCompactINR(total)}</span> added to {clientFirst}’s net worth. They update every day from now on.
              </>
            ) : renewed.length ? (
              `Their values update again from today, once a day.`
            ) : (
              `Nothing was added to ${clientFirst}’s net worth.`
            )}
          </p>
        </div>
      </div>
      {found.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-1.5 text-left font-medium">Asset type</th>
              <th className="py-1.5 text-left font-medium">Found</th>
              <th className="py-1.5 text-right font-medium">Value</th>
            </tr>
          </thead>
          <tbody>
            {found.map(([t, f]) => {
              const v = f.reduce((x, a) => x + a.holdings.reduce((y, h) => y + h.value, 0), 0)
              const cover = f.reduce((x, a) => x + (a.cover ?? 0), 0)
              return (
                <tr key={t} className="border-b border-dashed last:border-0">
                  <td className="py-2">{TYPE_LABEL[t]}</td>
                  <td className="py-2 text-xs text-muted-foreground">
                    {[...new Set(f.map((a) => a.institution))].join(', ')} · {f.length} {t === 'insurance' ? (f.length === 1 ? 'policy' : 'policies') : f.length === 1 ? 'account' : 'accounts'}
                  </td>
                  <td className="py-2 text-right font-medium tabular-nums">{t === 'insurance' ? <span className="text-xs font-normal whitespace-nowrap text-muted-foreground">{formatCompactINR(cover)} cover</span> : formatCompactINR(v)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {notes.map((n) => (
        <p key={n} className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
          {n}
        </p>
      ))}
      {renewed.length > 0 && <p className="rounded-lg bg-positive-100 px-3 py-2 text-sm text-positive-900">Consent renewed for {renewed.map((t) => lowerLabel(t)).join(' and ')} till {until}.</p>}
      {missing.length > 0 && (
        <div className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <p className="font-medium">Not found</p>
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {missing.map((j) => (
              <li key={j.id}>
                {TYPE_LABEL[j.typeId]} at {j.source}: nothing on this mobile and PAN. {j.typeId === 'nps' ? 'Their PRAN may be registered with another mobile.' : j.typeId === 'insurance' ? 'Add a policy by its number instead.' : 'They may hold it under another number.'}
              </li>
            ))}
          </ul>
        </div>
      )}
      {found.some(([t]) => t === 'insurance') && <p className="text-xs text-muted-foreground">Insurance cover isn’t counted in net worth.</p>}
    </div>
  )
}
