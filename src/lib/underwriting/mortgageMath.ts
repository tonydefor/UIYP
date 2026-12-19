import { canadianMonthlyRate } from './rates'

export function amortizationMonths(amortizationYears: number): number {
  return Math.round(amortizationYears * 12)
}

/** Standard amortizing monthly payment using Canadian semi-annual compounding. */
export function monthlyMortgagePayment(
  principal: number,
  annualRate: number,
  amortizationYears: number,
): number {
  if (principal <= 0 || amortizationYears <= 0) {
    return 0
  }

  const months = amortizationMonths(amortizationYears)
  const monthlyRate = canadianMonthlyRate(annualRate)

  if (monthlyRate === 0) {
    return principal / months
  }

  const growth = (1 + monthlyRate) ** months
  return (principal * monthlyRate * growth) / (growth - 1)
}

/** Inverse of the amortizing payment formula: principal supported by a monthly payment. */
export function principalFromMonthlyPayment(
  monthlyPayment: number,
  annualRate: number,
  amortizationYears: number,
): number {
  if (monthlyPayment <= 0 || amortizationYears <= 0) {
    return 0
  }

  const months = amortizationMonths(amortizationYears)
  const monthlyRate = canadianMonthlyRate(annualRate)

  if (monthlyRate === 0) {
    return monthlyPayment * months
  }

  const growth = (1 + monthlyRate) ** months
  return (monthlyPayment * (growth - 1)) / (monthlyRate * growth)
}

export function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100
}
