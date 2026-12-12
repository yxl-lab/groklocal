// Calendar arithmetic keeps wall-clock times stable when the UTC offset changes.
export function nextOccurrence({ frequency, start }, now = Date.now()) {
  if (
    !['once', 'daily', 'weekdays', 'weekly'].includes(frequency) ||
    typeof start !== 'string' ||
    !/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d$/.test(start)
  ) {
    throw new Error('INVALID')
  }
  const [year, month, day, hour, minute] = start.split(/[-T:]/).map(Number)
  const first = new Date(year, month - 1, day, hour, minute)
  // Reject normalized dates such as February 30 or 25:30.
  if (
    first.getFullYear() !== year ||
    first.getMonth() !== month - 1 ||
    first.getDate() !== day ||
    first.getHours() !== hour ||
    first.getMinutes() !== minute
  ) {
    throw new Error('INVALID')
  }
  if (frequency === 'once') return +first > now ? +first : null
  const base = new Date(Math.max(+first, now))
  for (let offset = 0; offset <= 7; offset++) {
    const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, hour, minute)
    if (next <= now) continue
    if (frequency === 'weekdays' && [0, 6].includes(next.getDay())) continue
    if (frequency === 'weekly' && first.getDay() !== next.getDay()) continue
    return +next
  }
  throw new Error('INVALID')
}
