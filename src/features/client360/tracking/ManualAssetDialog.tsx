/**
 * Assets that can't be linked, added by hand with the client on a call: the
 * same details the app asks for. No OTP; the value is the client's estimate.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatCompactINR, formatINR, formatNumber } from '@/lib/format'
import type { Client } from '@/types/client'
import { lowerLabel, manualType } from './assetTypes'
import { addManual, type ManualInput } from './discover'
import { Field, StepActions } from './FlowBits'
import type { ManualTypeId } from './store'

/** Today's gold rate for the estimate, ₹ a gram of 24K */
const GOLD_24K = 7850
const PURITY: Record<string, number> = { '24K': 1, '22K': 22 / 24, '18K': 18 / 24 }
/** For US holdings entered in dollars */
const USD_INR = 84.1

const KINDS: Partial<Record<ManualTypeId, string[]>> = {
  realestate: ['Home', 'Plot', 'Office', 'Shop'],
  gold: ['Jewellery', 'Coins', 'Bars'],
  other: ['Unlisted shares', 'ESOPs', 'Art and collectibles', 'Other'],
}

const digits = (v: string, max = 12) => v.replace(/\D/g, '').slice(0, max)

function Amount({ id, label, value, onChange, error, onBlur, optional, prefix = '₹' }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; onBlur?: () => void; optional?: boolean; prefix?: string }) {
  const n = Number(value)
  return (
    <Field id={id} label={optional ? `${label} (optional)` : label} error={error} hint={n > 0 && prefix === '₹' ? `${formatINR(n)} · ${formatCompactINR(n)}` : undefined}>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">{prefix}</span>
        <Input id={id} inputMode="numeric" value={value ? formatNumber(n) : ''} onChange={(e) => onChange(digits(e.target.value))} onBlur={onBlur} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} className="tabular-nums" />
      </div>
    </Field>
  )
}

export function ManualAssetDialog({ client, typeId, onClose }: { client: Client; typeId: ManualTypeId | null; onClose: () => void }) {
  return (
    <Dialog open={!!typeId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" onFocusOutside={(e) => e.preventDefault()}>
        {typeId && <Form key={typeId} client={client} typeId={typeId} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Form({ client, typeId, onClose }: { client: Client; typeId: ManualTypeId; onClose: () => void }) {
  const t = manualType(typeId)
  const first = client.name.split(' ')[0]
  const kinds = KINDS[typeId]
  const [kind, setKind] = useState(kinds?.[0] ?? '')
  const [name, setName] = useState('')
  const [place, setPlace] = useState('')
  const [value, setValue] = useState('')
  const [invested, setInvested] = useState('')
  const [year, setYear] = useState('')
  const [grams, setGrams] = useState('')
  const [purity, setPurity] = useState('22K')
  const [usd, setUsd] = useState('')
  const [coupon, setCoupon] = useState('')
  const [maturity, setMaturity] = useState('')
  const [last4, setLast4] = useState('')
  const [tried, setTried] = useState(false)

  const [thisYear] = useState(() => new Date().getFullYear())
  const gold = typeId === 'gold' ? Math.round(Number(grams) * GOLD_24K * PURITY[purity]) : 0
  const us = typeId === 'us' ? Math.round(Number(usd) * USD_INR) : 0
  const val = typeId === 'gold' ? gold : typeId === 'us' ? us : Number(value)
  const nameNeeded = typeId !== 'gold'
  const nameLabel = { realestate: 'Description', gold: '', ppf: 'Bank or post office', bonds: 'Bond or issuer', us: 'Stock or fund', other: 'Name' }[typeId]
  const namePh = { realestate: 'e.g. Flat in Salt Lake', gold: '', ppf: 'e.g. State Bank of India', bonds: 'e.g. Tejas Infra Finance 9.2% NCD 2029', us: 'e.g. Apple, or an S&P 500 ETF', other: 'e.g. Shares in a family company' }[typeId]

  const errors = {
    name: nameNeeded && name.trim().length < 2 ? `Enter the ${nameLabel.toLowerCase()}.` : '',
    value: typeId === 'gold' ? (!(Number(grams) > 0) ? 'Enter the weight in grams.' : '') : typeId === 'us' ? (!(Number(usd) > 0) ? 'Enter the value in dollars.' : '') : !(Number(value) > 0) ? 'Enter today’s value.' : '',
    year: year && (Number(year) < 1950 || Number(year) > thisYear) ? `Enter a year between 1950 and ${thisYear}.` : '',
    last4: last4 && last4.length !== 4 ? 'Enter the last 4 digits.' : '',
    coupon: coupon && !(Number(coupon) > 0 && Number(coupon) < 30) ? 'Enter a rate between 0 and 30%.' : '',
    invested: invested && !(Number(invested) > 0) ? 'Enter an amount above zero.' : '',
  }
  const show = (k: keyof typeof errors) => (tried ? errors[k] : '')
  const valid = Object.values(errors).every((e) => !e)

  const save = () => {
    setTried(true)
    if (!valid) return
    const since = year ? `${year}-04-01` : undefined
    const input: ManualInput = (() => {
      switch (typeId) {
        case 'realestate':
          return { name: name.trim() + (place.trim() ? `, ${place.trim()}` : ''), value: val, invested: invested ? Number(invested) : undefined, detail: kind, since }
        case 'gold':
          return { name: `Gold ${kind.toLowerCase()}, ${formatNumber(Number(grams))} g ${purity}`, value: val, detail: `At ${formatINR(Math.round(GOLD_24K * PURITY[purity]))} a gram today` }
        case 'ppf':
          return { name: `PPF · ${name.trim()}`, value: val, detail: last4 ? `Account ••${last4}` : undefined, since, maturity: year ? `${Number(year) + 15}-03-31` : undefined, ratePct: 7.1 }
        case 'bonds':
          return { name: name.trim(), value: val, invested: invested ? Number(invested) : undefined, ratePct: coupon ? Number(coupon) : undefined, maturity: maturity || undefined }
        case 'us':
          return { name: name.trim(), value: val, detail: `${place.trim() || 'Another platform'} · $${formatNumber(Number(usd))}` }
        case 'other':
          return { name: name.trim(), value: val, invested: invested ? Number(invested) : undefined, detail: kind, since }
      }
    })()
    addManual(client, typeId, input)
    toast.success(`Added ${input.name} (${formatCompactINR(val)}) to ${first}’s assets.`)
    onClose()
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Add {lowerLabel(typeId)}</DialogTitle>
        <DialogDescription>{t.covers}. The value is {first}’s own estimate; no OTP is needed.</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
        noValidate
      >
        {kinds && (
          <Field id="man-kind" label="Kind">
            <select id="man-kind" value={kind} onChange={(e) => setKind(e.target.value)} className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm">
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </Field>
        )}
        {nameNeeded && (
          <Field id="man-name" label={nameLabel} error={show('name')}>
            <Input id="man-name" value={name} placeholder={namePh} onChange={(e) => setName(e.target.value.slice(0, 80))} aria-invalid={!!show('name')} aria-describedby={show('name') ? 'man-name-error' : undefined} />
          </Field>
        )}
        {(typeId === 'realestate' || typeId === 'us') && (
          <Field id="man-place" label={typeId === 'realestate' ? 'City (optional)' : 'Platform (optional)'}>
            <Input id="man-place" value={place} placeholder={typeId === 'realestate' ? 'e.g. Kolkata' : 'e.g. an overseas broker or employer plan'} onChange={(e) => setPlace(e.target.value.slice(0, 40))} />
          </Field>
        )}
        {typeId === 'gold' && (
          <div className="grid grid-cols-2 gap-3">
            <Field id="man-grams" label="Weight in grams" error={show('value')}>
              <Input id="man-grams" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value.replace(/[^\d.]/g, '').slice(0, 7))} aria-invalid={!!show('value')} aria-describedby={show('value') ? 'man-grams-error' : undefined} className="tabular-nums" />
            </Field>
            <Field id="man-purity" label="Purity">
              <select id="man-purity" value={purity} onChange={(e) => setPurity(e.target.value)} className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm">
                {Object.keys(PURITY).map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <p className="col-span-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
              Worth about <span className="font-semibold tabular-nums">{formatCompactINR(gold)}</span> at {formatINR(Math.round(GOLD_24K * PURITY[purity]))} a gram today.
            </p>
          </div>
        )}
        {typeId === 'us' && (
          <Field id="man-usd" label="Value in US dollars" error={show('value')} hint={us > 0 ? `About ${formatCompactINR(us)} at ₹${USD_INR} a dollar` : undefined}>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">$</span>
              <Input id="man-usd" inputMode="numeric" value={usd ? formatNumber(Number(usd)) : ''} onChange={(e) => setUsd(digits(e.target.value, 9))} aria-invalid={!!show('value')} aria-describedby={show('value') ? 'man-usd-error' : undefined} className="tabular-nums" />
            </div>
          </Field>
        )}
        {typeId !== 'gold' && typeId !== 'us' && <Amount id="man-value" label={typeId === 'ppf' ? 'Balance today' : 'Value today'} value={value} onChange={setValue} error={show('value')} />}
        {(typeId === 'realestate' || typeId === 'bonds' || typeId === 'other') && <Amount id="man-invested" label={typeId === 'realestate' ? 'Bought for' : 'Invested'} value={invested} onChange={setInvested} error={show('invested')} optional />}
        {typeId === 'ppf' && (
          <Field id="man-last4" label="Account number, last 4 digits (optional)" error={show('last4')}>
            <Input id="man-last4" inputMode="numeric" value={last4} onChange={(e) => setLast4(digits(e.target.value, 4))} aria-invalid={!!show('last4')} aria-describedby={show('last4') ? 'man-last4-error' : undefined} className="w-28 tabular-nums" />
          </Field>
        )}
        {typeId === 'bonds' && (
          <div className="grid grid-cols-2 gap-3">
            <Field id="man-coupon" label="Coupon % (optional)" error={show('coupon')}>
              <Input id="man-coupon" inputMode="decimal" value={coupon} onChange={(e) => setCoupon(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} aria-invalid={!!show('coupon')} aria-describedby={show('coupon') ? 'man-coupon-error' : undefined} className="tabular-nums" />
            </Field>
            <Field id="man-maturity" label="Matures on (optional)">
              <Input id="man-maturity" type="date" value={maturity} onChange={(e) => setMaturity(e.target.value)} />
            </Field>
          </div>
        )}
        {(typeId === 'realestate' || typeId === 'ppf' || typeId === 'other') && (
          <Field id="man-year" label={typeId === 'ppf' ? 'Year opened (optional)' : 'Year bought (optional)'} error={show('year')} hint={typeId === 'ppf' ? 'PPF matures 15 years after it’s opened.' : undefined}>
            <Input id="man-year" inputMode="numeric" placeholder="e.g. 2018" value={year} onChange={(e) => setYear(digits(e.target.value, 4))} aria-invalid={!!show('year')} aria-describedby={show('year') ? 'man-year-error' : undefined} className="w-28 tabular-nums" />
          </Field>
        )}
        <StepActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Add to their assets</Button>
        </StepActions>
      </form>
    </>
  )
}
