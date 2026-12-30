import { describe, expect, it } from 'vitest'
import {
  gdsPercent,
  includedCondoFees,
  monthlyHousingCosts,
  tdsPercent,
  unsecuredLocMonthlyPayment,
} from './ratios'

describe('GDS and TDS', () => {
  it('includes 50% of monthly condo fees in housing costs', () => {
    expect(includedCondoFees(650)).toBe(325)
    expect(
      monthlyHousingCosts({
        qualifyingMortgagePayment: 3_000,
        qualifyingHelocPayment: 0,
        monthlyPropertyTax: 400,
        monthlyHeating: 120,
        monthlyCondoFees: 650,
      }),
    ).toBe(3_845)
  })

  it('computes GDS from housing costs and gross monthly income', () => {
    expect(gdsPercent(3_900, 10_000)).toBeCloseTo(39, 8)
  })

  it('computes TDS from housing costs plus other debts', () => {
    expect(tdsPercent(3_900, 500, 10_000)).toBeCloseTo(44, 8)
  })

  it('returns infinity when income is zero', () => {
    expect(gdsPercent(1_000, 0)).toBe(Number.POSITIVE_INFINITY)
    expect(tdsPercent(1_000, 200, 0)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('Unsecured line of credit payment rule', () => {
  it('uses 3% of the requested limit as the monthly qualifying payment', () => {
    expect(unsecuredLocMonthlyPayment(25_000)).toBe(750)
    expect(unsecuredLocMonthlyPayment(10_000)).toBe(300)
  })
})
