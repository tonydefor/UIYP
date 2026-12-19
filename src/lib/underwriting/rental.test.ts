import { describe, expect, it } from 'vitest'
import { computeRentalPortfolioImpact, computeRentalPropertyImpact, rentalCarryingCost } from './rental'
import type { RentalProperty } from './types'

const surplus: RentalProperty = {
  id: 'surplus',
  label: 'Surplus rental',
  propertyValue: 500_000,
  mortgageBalance: 200_000,
  grossMonthlyRent: 3_000,
  monthlyMortgagePayment: 1_200,
  monthlyPropertyTax: 250,
  monthlyHeating: 80,
  monthlyCondoFees: 200,
}

const shortfall: RentalProperty = {
  id: 'shortfall',
  label: 'Shortfall rental',
  propertyValue: 520_000,
  mortgageBalance: 310_000,
  grossMonthlyRent: 2_400,
  monthlyMortgagePayment: 1_650,
  monthlyPropertyTax: 280,
  monthlyHeating: 90,
  monthlyCondoFees: 0,
}

describe('Rental portfolio impact', () => {
  it('includes 50% of condo fees in monthly carrying cost', () => {
    expect(rentalCarryingCost(surplus)).toBe(1_200 + 250 + 80 + 100)
  })

  it('adds 50% of rent to income and 100% of carrying cost to TDS under the add-back method', () => {
    const impact = computeRentalPropertyImpact(shortfall, 'add_back_50')
    expect(impact.monthlyCarryingCost).toBe(2_020)
    expect(impact.monthlyIncomeAdd).toBe(1_200)
    expect(impact.monthlyDebtAdd).toBe(2_020)
    expect(impact.netMonthlyImpact).toBe(-820)
    expect(impact.equity).toBe(210_000)
    expect(impact.ltvPercent).toBeCloseTo(59.615, 3)
  })

  it('adds an 80% rental surplus to income when net cash flow is positive', () => {
    const impact = computeRentalPropertyImpact(surplus, 'rental_offset_80')
    expect(impact.monthlyIncomeAdd).toBe(3_000 * 0.8 - 1_630)
    expect(impact.monthlyDebtAdd).toBe(0)
    expect(impact.netMonthlyImpact).toBeGreaterThan(0)
  })

  it('adds an 80% rental shortfall to TDS debts when net cash flow is negative', () => {
    const impact = computeRentalPropertyImpact(shortfall, 'rental_offset_80')
    expect(impact.monthlyIncomeAdd).toBe(0)
    expect(impact.monthlyDebtAdd).toBe(100)
    expect(impact.netMonthlyImpact).toBe(-100)
  })

  it('sums surplus and shortfall properties across a multi-property portfolio', () => {
    const addBack = computeRentalPortfolioImpact([surplus, shortfall], 'add_back_50')
    const offset = computeRentalPortfolioImpact([surplus, shortfall], 'rental_offset_80')

    expect(addBack.properties).toHaveLength(2)
    expect(addBack.monthlyIncomeAdd).toBe(1_500 + 1_200)
    expect(addBack.monthlyDebtAdd).toBe(1_630 + 2_020)
    expect(addBack.totalEquity).toBe(300_000 + 210_000)
    expect(addBack.totalPropertyValue).toBe(1_020_000)
    expect(addBack.totalMortgageBalance).toBe(510_000)

    expect(offset.monthlyIncomeAdd).toBe(3_000 * 0.8 - 1_630)
    expect(offset.monthlyDebtAdd).toBe(100)
    expect(offset.properties[0].netMonthlyImpact).toBeGreaterThan(0)
    expect(offset.properties[1].netMonthlyImpact).toBeLessThan(0)
  })
})
