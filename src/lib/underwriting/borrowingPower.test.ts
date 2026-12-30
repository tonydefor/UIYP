import { describe, expect, it } from 'vitest'
import { borrowingPowerByTier, borrowingPowerForTier } from './borrowingPower'
import { monthlyMortgagePayment, principalFromMonthlyPayment } from './mortgageMath'
import { SAMPLE_PRESETS } from './presets'
import { qualifyingAnnualRate } from './rates'
import type { UnderwritingInput } from './types'

const toronto = SAMPLE_PRESETS[0].input
const heloc = SAMPLE_PRESETS[1].input
const altB = SAMPLE_PRESETS[2].input
const loc = SAMPLE_PRESETS[3].input

describe('Inverse Canadian semi-annual payment math', () => {
  it('recovers principal at the OSFI floor and at contract-plus-two', () => {
    const floorPayment = monthlyMortgagePayment(500_000, qualifyingAnnualRate(0.03), 25)
    const bufferedPayment = monthlyMortgagePayment(500_000, qualifyingAnnualRate(0.04), 25)
    expect(principalFromMonthlyPayment(floorPayment, 0.0525, 25)).toBeCloseTo(500_000, 6)
    expect(principalFromMonthlyPayment(bufferedPayment, 0.06, 25)).toBeCloseTo(500_000, 6)
  })

  it('returns zero principal when the payment or amortization is not positive', () => {
    expect(principalFromMonthlyPayment(0, 0.0525, 25)).toBe(0)
    expect(principalFromMonthlyPayment(2_000, 0.0525, 0)).toBe(0)
  })
})

describe('A/B/C max borrowing power', () => {
  it('caps the Toronto purchase by A-tier GDS and by B/C LTV', () => {
    const [aTier, bTier, cTier] = borrowingPowerByTier(toronto)
    expect(aTier.maxPurchasePrice).toBeGreaterThan(850_000)
    expect(aTier.maxBorrowingAmount).toBeCloseTo((aTier.maxPurchasePrice ?? 0) - 85_000, 2)
    expect(aTier.bindingConstraint).toBe('gds')
    expect(bTier.maxPurchasePrice).toBe(425_000)
    expect(bTier.maxBorrowingAmount).toBe(340_000)
    expect(bTier.bindingConstraint).toBe('ltv')
    expect(cTier.maxPurchasePrice).toBe(340_000)
    expect(cTier.maxBorrowingAmount).toBe(255_000)
    expect(cTier.bindingConstraint).toBe('ltv')
  })

  it('marks Alt-B A-tier ineligible on credit and caps C-tier refinance at 75% LTV', () => {
    const aTier = borrowingPowerForTier(altB, 'A')
    const bTier = borrowingPowerForTier(altB, 'B')
    const cTier = borrowingPowerForTier(altB, 'C')
    expect(aTier.eligible).toBe(false)
    expect(aTier.bindingConstraint).toBe('credit_score')
    expect(bTier.eligible).toBe(true)
    expect(bTier.maxBorrowingAmount).toBeGreaterThan(540_000)
    expect(cTier.maxBorrowingAmount).toBe(540_000)
    expect(cTier.bindingConstraint).toBe('ltv')
  })

  it('caps HELOC room by stress-tested ratios for A/B and by 75% equity for C', () => {
    const [aTier, bTier, cTier] = borrowingPowerByTier(heloc)
    expect(aTier.maxBorrowingAmount).toBeLessThan(150_000)
    expect(aTier.bindingConstraint).toBe('gds')
    expect(bTier.maxBorrowingAmount).toBeGreaterThan(150_000)
    expect(cTier.maxBorrowingAmount).toBe(280_000)
    expect(cTier.bindingConstraint).toBe('ltv')
  })

  it('uses the 3% rule for unsecured LOC and marks C-tier not applicable', () => {
    const [aTier, bTier, cTier] = borrowingPowerByTier(loc)
    expect(aTier.maxBorrowingAmount).toBe(22_000)
    expect(aTier.bindingConstraint).toBe('tds')
    expect(bTier.maxBorrowingAmount).toBe(35_000)
    expect(cTier.applicable).toBe(false)
    expect(cTier.bindingConstraint).toBe('not_applicable')
  })

  it('caps a secured line by combined equity and the stress-tested payment', () => {
    const secured: UnderwritingInput = {
      ...heloc,
      product: {
        product: 'line_of_credit',
        security: 'secured',
        requestedLimit: 80_000,
        contractAnnualRate: 0.0749,
        existingMortgageBalance: 620_000,
        existingMortgageContractRate: 0.0499,
        existingMortgageAmortizationYears: 25,
      },
    }
    const cTier = borrowingPowerForTier(secured, 'C')
    expect(cTier.maxBorrowingAmount).toBe(280_000)
    expect(cTier.bindingConstraint).toBe('ltv')
    expect(borrowingPowerForTier(secured, 'A').maxBorrowingAmount).toBeGreaterThan(0)
  })
})
