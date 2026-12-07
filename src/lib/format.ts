import { format, parseISO } from 'date-fns'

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
