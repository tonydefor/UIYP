export function formatCad(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '—'
  }
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatCadExact(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '—'
  }
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function formatPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  return `${value.toFixed(digits)}%`
}

export function formatRate(decimalRate: number): string {
  return formatPercent(decimalRate * 100, 2)
}

export function formatScore(score: number): string {
  return String(Math.round(score))
}
