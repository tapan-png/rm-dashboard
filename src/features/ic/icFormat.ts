/** 0 -> "Today", 1 -> "1 day", 6 -> "6 days" */
export const waitingLabel = (days: number) => (days === 0 ? 'Today' : `${days} ${days === 1 ? 'day' : 'days'}`)
