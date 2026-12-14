import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { UserRound, X } from 'lucide-react'
import { myCustomers } from '@/api/customers'
import { cn } from '@/lib/utils'

export interface Recipient {
  name: string
  email: string
  clientId?: string
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i

/** Name from an address: "anil.mehta@x.com" -> "anil.mehta" */
const nameFromEmail = (email: string) => email.split('@')[0]

/**
 * Recipients as chips. Type a name to pick one of the RM's clients (with their
 * email), or type any address and press Enter, comma or Tab.
 */
export function RecipientInput({ label, value, onChange, autoFocus, error: outerError }: { label: string; value: Recipient[]; onChange: (v: Recipient[]) => void; autoFocus?: boolean; error?: string }) {
  const id = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [focused, setFocused] = useState(false)
  const [hi, setHi] = useState(0)

  const clients = useMemo(() => myCustomers().filter((c) => c.email), [])
  const q = text.trim().toLowerCase()
  const suggestions = q
    ? clients.filter((c) => !value.some((r) => r.email.toLowerCase() === c.email.toLowerCase()) && (c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q))).slice(0, 6)
    : []

  const add = (r: Recipient) => {
    if (!value.some((x) => x.email.toLowerCase() === r.email.toLowerCase())) onChange([...value, r])
    setText('')
    setError('')
    setHi(0)
  }

  /** Commit what's typed as an address; returns false when it isn't one */
  const commit = (): boolean => {
    const raw = text.trim().replace(/[,;]+$/, '')
    if (!raw) return true
    if (!EMAIL.test(raw)) {
      setError(`“${raw}” isn’t a valid email address.`)
      return false
    }
    const c = clients.find((x) => x.email.toLowerCase() === raw.toLowerCase())
    add(c ? { name: c.name, email: c.email, clientId: c.id } : { name: nameFromEmail(raw), email: raw })
    return true
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestions.length) {
      e.preventDefault()
      setHi((h) => (h + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp' && suggestions.length) {
      e.preventDefault()
      setHi((h) => (h - 1 + suggestions.length) % suggestions.length)
    } else if (e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === 'Tab' && text.trim())) {
      if (e.key === 'Tab' && !suggestions.length && !EMAIL.test(text.trim())) return
      e.preventDefault()
      const s = suggestions[hi]
      if (s && !EMAIL.test(text.trim())) add({ name: s.name, email: s.email, clientId: s.id })
      else commit()
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1))
    } else if (e.key === 'Escape' && text) {
      e.stopPropagation()
      setText('')
    }
  }

  const shownError = error || outerError
  return (
    <div className="relative">
      <div
        className={cn('flex min-h-9 flex-wrap items-center gap-1 border-b py-1 focus-within:border-ring', shownError && 'border-destructive')}
        onClick={() => document.getElementById(id)?.focus()}
      >
        <label htmlFor={id} className="w-10 shrink-0 text-sm text-muted-foreground">
          {label}
        </label>
        {value.map((r) => (
          <span
            key={r.email}
            className={cn('inline-flex max-w-full items-center gap-1 rounded-full border py-0.5 pr-1 pl-2 text-xs', r.clientId ? 'border-brand-200 bg-brand-50 text-brand-900' : 'bg-muted')}
            title={r.email}
          >
            {r.clientId && <UserRound className="size-3 shrink-0" aria-label="Client" />}
            <span className="truncate">{r.clientId || r.name !== nameFromEmail(r.email) ? r.name : r.email}</span>
            <button type="button" className="rounded-full p-0.5 hover:bg-foreground/10" aria-label={`Remove ${r.name}`} onClick={() => onChange(value.filter((x) => x !== r))}>
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError('')
            setHi(0)
          }}
          onKeyDown={onKey}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            commit()
          }}
          aria-invalid={!!shownError}
          aria-describedby={shownError ? `${id}-err` : undefined}
          aria-autocomplete="list"
          aria-expanded={focused && suggestions.length > 0}
          placeholder={value.length ? '' : 'Name of a client, or an email address'}
          className="min-w-40 flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-muted-foreground"
          autoComplete="off"
        />
      </div>
      {shownError && (
        <p id={`${id}-err`} className="mt-1 text-xs text-destructive">
          {shownError}
        </p>
      )}
      {focused && suggestions.length > 0 && (
        <ul role="listbox" className="absolute top-full right-0 left-10 z-50 mt-1 overflow-hidden rounded-lg border bg-popover shadow-md">
          {suggestions.map((c, i) => (
            <li
              key={c.id}
              role="option"
              aria-selected={i === hi}
              className={cn('flex cursor-pointer items-center gap-2 px-3 py-2 text-sm', i === hi && 'bg-accent')}
              onMouseEnter={() => setHi(i)}
              onMouseDown={(e) => {
                e.preventDefault()
                add({ name: c.name, email: c.email, clientId: c.id })
              }}
            >
              <span className="font-medium">{c.name}</span>
              <span className="truncate text-xs text-muted-foreground">{c.email}</span>
              <span className="ml-auto text-xs text-muted-foreground">{c.city}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
