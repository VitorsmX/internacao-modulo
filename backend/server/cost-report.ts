export type CostGroup = {
  custo_aih_total: string | null
  custos_aih_considerados: number
}

function cents(value: string) {
  const [integer, decimal = ''] = value.replace(/^-/, '').split('.')
  const amount = BigInt(integer) * 100n + BigInt(decimal.padEnd(2, '0'))
  return value.startsWith('-') ? -amount : amount
}

function decimal(amount: bigint) {
  const digits = (amount < 0n ? -amount : amount).toString().padStart(3, '0')
  return (amount < 0n ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2)
}

export function sumCosts(groups: CostGroup[]) {
  let total = 0n
  let considered = 0
  for (const group of groups) {
    if (group.custo_aih_total !== null) total += cents(group.custo_aih_total)
    considered += group.custos_aih_considerados
  }
  if (!considered) return { total: null, average: null, considered }
  const count = BigInt(considered)
  const roundedAverage = (total + (total < 0n ? -(count / 2n) : count / 2n)) / count
  return { total: decimal(total), average: decimal(roundedAverage), considered }
}

export function csvAmount(value: string | null) {
  return value?.replace('.', ',') ?? ''
}

export function maskDocument(value: string) {
  return '•••• ' + value.slice(-4)
}

export function serializeCsv(rows: (string | number | null | undefined)[][]) {
  return '\uFEFF' + rows.map((row) => row.map((value) => {
    let cell = value == null ? '' : String(value)
    // Spreadsheet programs treat some textual prefixes as formulas, even in a quoted cell.
    if (typeof value === 'string' && /^(?:[\t\r\n]|\s*[=+\-@])/u.test(cell)) cell = "'" + cell
    return /[;"\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell
  }).join(';')).join('\r\n')
}
