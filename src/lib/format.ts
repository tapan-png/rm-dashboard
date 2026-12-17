import { differenceInCalendarDays, differenceInMinutes, format, parseISO } from 'date-fns'

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

/** "Riya Kapoor" -> "RK" */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

/** "9820012345" -> "+91 98200 12345" */
export function formatMobile(mobile: string) {
  return `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}`
}

/** "2023-04-12" -> "12 Apr 2023" */
export function formatDate(iso: string) {
  return format(parseISO(iso), 'd MMM yyyy')
}

/** 1234567 -> "12,34,567" (Indian grouping, no symbol) */
export function formatNumber(n: number) {
  return inr.format(Math.round(n))
}

/** 1234567 -> "₹12,34,567"; negatives use a real minus sign */
export function formatINR(n: number) {
  const s = '₹' + inr.format(Math.round(Math.abs(n)))
  return n < 0 && Math.round(n) !== 0 ? '−' + s : s
}

/**
 * Compact rupees, matching the Billions app: ₹12.5 L, ₹1.25 Cr, ₹85,000.
 * Lakhs keep 2 decimals under ₹10 L and 1 above; crores keep 2.
 */
export function formatCompactINR(n: number) {
  const neg = n < 0
  const v = Math.round(Math.abs(n))
  let s: string
  if (v >= 1e7) s = '₹' + +(v / 1e7).toFixed(2) + ' Cr'
  else if (v >= 1e5) s = '₹' + +(v / 1e5).toFixed(v >= 1e6 ? 1 : 2) + ' L'
  else s = '₹' + inr.format(v)
  return (neg && v !== 0 ? '−' : '') + s
}

/** 12.5 -> "12.5%"; trims trailing zeros */
export function formatPct(n: number, digits = 1) {
  return `${+n.toFixed(digits)}%`
}

/** Signed change for gains and losses: "+₹1.2 L" / "−₹40,000" */
export function formatSignedCompactINR(n: number) {
  if (Math.round(n) === 0) return formatCompactINR(0)
  return (n > 0 ? '+' : '') + formatCompactINR(n)
}

/** 30 months -> "2 years 6 months" */
export function formatYearsMonths(months: number) {
  const y = Math.floor(months / 12)
  const m = months % 12
  return [y ? `${y} ${y === 1 ? 'year' : 'years'}` : '', m ? `${m} ${m === 1 ? 'month' : 'months'}` : '']
    .filter(Boolean)
    .join(' ') || '0 months'
}

/** 1 -> "1st", 22 -> "22nd", 13 -> "13th" */
export function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0])
}

/** "Just now", "25 min ago", "3 h ago", "Yesterday", "4 days ago", then the date */
export function formatAgo(at: Date, now: Date) {
  const mins = differenceInMinutes(now, at)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 12 * 60) return `${Math.floor(mins / 60)} h ago`
  const days = differenceInCalendarDays(now, at)
  if (days === 0) return `Today, ${format(at, 'h:mm a')}`
  if (days === 1) return 'Yesterday'
  return days <= 6 ? `${days} days ago` : format(at, 'd MMM')
}
