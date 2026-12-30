import { CONDO_FEE_INCLUSION_RATE, LOC_UNSECURED_PAYMENT_RATE } from './constants'

export function grossAnnualIncome(primary: number, coBorrower: number): number {
  return Math.max(0, primary) + Math.max(0, coBorrower)
}

export function grossMonthlyIncome(primary: number, coBorrower: number): number {
  return grossAnnualIncome(primary, coBorrower) / 12
}

export function includedCondoFees(monthlyCondoFees: number): number {
  return Math.max(0, monthlyCondoFees) * CONDO_FEE_INCLUSION_RATE
}

export function monthlyHousingCosts(params: {
  qualifyingMortgagePayment: number
  qualifyingHelocPayment: number
  monthlyPropertyTax: number
  monthlyHeating: number
  monthlyCondoFees: number
  monthlyOccupancyCost?: number
}): number {
  const occupancy = params.monthlyOccupancyCost ?? 0
  return (
    params.qualifyingMortgagePayment +
    params.qualifyingHelocPayment +
    params.monthlyPropertyTax +
    params.monthlyHeating +
    includedCondoFees(params.monthlyCondoFees) +
    occupancy
  )
}

export function gdsPercent(monthlyHousing: number, monthlyIncome: number): number {
  if (monthlyIncome <= 0) {
    return Number.POSITIVE_INFINITY
  }
  return (monthlyHousing / monthlyIncome) * 100
}

export function tdsPercent(
  monthlyHousing: number,
  monthlyOtherDebts: number,
  monthlyIncome: number,
): number {
  if (monthlyIncome <= 0) {
    return Number.POSITIVE_INFINITY
  }
  return ((monthlyHousing + monthlyOtherDebts) / monthlyIncome) * 100
}

/** Standard Canadian qualifying payment for unsecured revolving credit: 3% of the limit. */
export function unsecuredLocMonthlyPayment(requestedLimit: number): number {
  return Math.max(0, requestedLimit) * LOC_UNSECURED_PAYMENT_RATE
}
