/**
 * Quick-add: "Call Meera tomorrow" → a task titled "Call Meera" due tomorrow.
 * Understands today, tomorrow and weekday names (with an optional "on", "by"
 * or "next") at the start or end of the text. Anything else is due today.
 */
import { addDays, format } from 'date-fns'

/** Accepted spellings of each weekday, Sunday first (as Date.getDay counts) */
const DAYS = [
  ['sun', 'sunday'],
  ['mon', 'monday'],
  ['tue', 'tues', 'tuesday'],
  ['wed', 'weds', 'wednesday'],
  ['thu', 'thur', 'thurs', 'thursday'],
  ['fri', 'friday'],
  ['sat', 'saturday'],
]

function dayFrom(word: string, now: Date): Date | null {
  const w = word.toLowerCase()
  if (w === 'today') return now
  if (w === 'tomorrow' || w === 'tmrw' || w === 'tmr') return addDays(now, 1)
  const i = DAYS.findIndex((names) => names.includes(w))
  if (i < 0) return null
  // The next such day; "fri" on a Friday means next Friday
  const ahead = (i - now.getDay() + 7) % 7 || 7
  return addDays(now, ahead)
}

export function parseQuickTask(text: string, now: Date): { title: string; due: string } {
  const words = text.trim().split(/\s+/)
  let date: Date | null = null
  // Trailing date: "... tomorrow", "... on fri", "... by next monday"
  if (words.length > 1) {
    const d = dayFrom(words[words.length - 1], now)
    if (d) {
      date = d
      words.pop()
      if (words.length > 1 && /^next$/i.test(words[words.length - 1])) words.pop()
      if (words.length > 1 && /^(on|by|due)$/i.test(words[words.length - 1])) words.pop()
    }
  }
  // Leading date: "tomorrow: call ..."
  if (!date && words.length > 1) {
    const d = dayFrom(words[0].replace(/[:,]$/, ''), now)
    if (d) {
      date = d
      words.shift()
    }
  }
  return { title: words.join(' '), due: format(date ?? now, 'yyyy-MM-dd') }
}

export const TITLE_MIN = 3
export const TITLE_MAX = 120

/** Why a task title can't be saved, or null */
export function titleError(title: string): string | null {
  const t = title.trim()
  if (!t) return 'Say what needs doing.'
  if (t.length < TITLE_MIN) return `Use at least ${TITLE_MIN} characters.`
  if (t.length > TITLE_MAX) return `Keep it to ${TITLE_MAX} characters (${t.length} now).`
  return null
}

