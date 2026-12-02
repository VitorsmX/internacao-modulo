const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export function formatMoney(value: string | null | undefined) {
  if (value == null) return '—'
  const [units, cents = ''] = value.replace(/^-/, '').split('.')
  return (value.startsWith('-') ? '−' : '') + 'R$ ' + integer.format(BigInt(units)) + ',' + cents.padEnd(2, '0')
}

export function parseMoney(input: string): string | null | undefined {
  const value = input.trim()
  if (!value) return null
  let normalized = value
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(value)) normalized = value.replace(/\./g, '')
  normalized = normalized.replace(',', '.')
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(normalized)) return undefined
  const [units, cents = ''] = normalized.split('.')
  return units.replace(/^0+(?=\d)/, '') + '.' + cents.padEnd(2, '0')
}

export function formatCount(value: number) {
  return integer.format(value)
}
export function formatDecimal(value: number) {
  return decimal.format(value)
}
export function formatPercent(value: number) {
  return percent.format(value)
}
export function displayDate(value: string | null | undefined) {
  return value ? value.slice(0, 10).split('-').reverse().join('/') : '—'
}
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Ocorreu um erro. Tente novamente.'
}
export function saveCsv(content: string, fileName: string) {
  const href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = href
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
