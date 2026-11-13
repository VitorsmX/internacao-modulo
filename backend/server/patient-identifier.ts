function isValidCpf(value: string): boolean {
  if (/^(\d)\1{10}$/.test(value)) return false

  for (let length = 9; length <= 10; length += 1) {
    const sum = [...value.slice(0, length)].reduce(
      (total, digit, index) => total + Number(digit) * (length + 1 - index),

      0,
    )

    const remainder = (sum * 10) % 11

    const checkDigit = remainder === 10 ? 0 : remainder

    if (checkDigit !== Number(value[length])) return false
  }

  return true
}

function isValidCns(value: string): boolean {
  if (value.startsWith("1") || value.startsWith("2")) {
    const prefix = value.slice(0, 11)

    const sum = [...prefix].reduce(
      (total, digit, index) => total + Number(digit) * (15 - index),

      0,
    )

    let checkDigit = 11 - (sum % 11)

    if (checkDigit === 11) checkDigit = 0

    if (checkDigit === 10) {
      checkDigit = 11 - ((sum + 2) % 11)

      return value === `${prefix}001${checkDigit}`
    }

    return value === `${prefix}000${checkDigit}`
  }

  if (!/^[5789]/.test(value)) return false

  const sum = [...value].reduce(
    (total, digit, index) => total + Number(digit) * (15 - index),

    0,
  )

  return sum % 11 === 0
}

export function normalizePatientIdentifier(input: string): string | null {
  const value = input.trim()

  const cpfFormat = /^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/

  const cnsFormat = /^\d+(?: +\d+)*$/

  if (cpfFormat.test(value)) {
    const digits = value.replace(/[.-]/g, "")

    return isValidCpf(digits) ? digits : null
  }

  if (cnsFormat.test(value)) {
    const digits = value.replace(/ /g, "")

    return digits.length === 15 && isValidCns(digits) ? digits : null
  }

  return null
}
