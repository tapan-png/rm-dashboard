const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 1234.5 -> "$1,234.50"; negatives use a real minus sign */
export const formatUsd = (n: number) => `${n < 0 ? '−' : ''}$${usd.format(Math.abs(n))}`
