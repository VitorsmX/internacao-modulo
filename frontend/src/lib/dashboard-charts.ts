const dayMs = 86400000

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function localToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function chartPeriod(start: string, end: string, today: string):
  | { start: string; end: string; error?: never }
  | { error: "reversed" | "too-long"; start?: never; end?: never } {
  const from = start || shiftDate(end || today, -29)
  const to = end || (start ? shiftDate(start, 29) : today)
  const days = (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / dayMs + 1
  if (days < 1) return { error: "reversed" }
  if (days > 366) return { error: "too-long" }
  return { start: from, end: to }
}

export function fillChartDays(start: string, end: string, values: Array<{ data: string; total: number }>) {
  const byDate = new Map(values.map(({ data, total }) => [data, total]))
  const result: Array<{ data: string; total: number }> = []
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    result.push({ data: date, total: byDate.get(date) ?? 0 })
  }
  return result
}
