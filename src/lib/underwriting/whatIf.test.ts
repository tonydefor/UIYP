import { describe, expect, it } from 'vitest'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import { applyWhatIf, EMPTY_WHAT_IF, tierUnlockLevers } from './whatIf'

const toronto = SAMPLE_PRESETS[0].input
const altB = SAMPLE_PRESETS[2].input
const loc = SAMPLE_PRESETS[3].input

describe('applyWhatIf', () => {
  it('does not mutate the base profile', () => {
    const snapshot = structuredClone(toronto)
    const adjusted = applyWhatIf(toronto, {
      monthlyDebtReduction: 100,
      extraDownPayment: 10_000,
      annualIncomeIncrease: 5_000,
      creditScoreIncrease: 20,
    })
    expect(toronto).toEqual(snapshot)
    expect(adjusted).not.toBe(toronto)
    expect(adjusted.borrower.monthlyOtherDebts).toBe(300)
    expect(adjusted.borrower.primaryGrossAnnualIncome).toBe(133_000)
    expect(adjusted.borrower.creditScore).toBe(760)
    expect(adjusted.product.product === 'mortgage' && adjusted.product.downPayment).toBe(95_000)
    expect(adjusted.selfEmployed).not.toBe(toronto.selfEmployed)
    expect(adjusted.rentalProperties).not.toBe(toronto.rentalProperties)
    expect(adjusted.closingCosts).not.toBe(toronto.closingCosts)
  })

  it('floors debts at zero and caps credit score at 900', () => {
    const adjusted = applyWhatIf(toronto, {
      monthlyDebtReduction: 10_000,
      extraDownPayment: 0,
      annualIncomeIncrease: 0,
      creditScoreIncrease: 400,
    })
    expect(adjusted.borrower.monthlyOtherDebts).toBe(0)
    expect(adjusted.borrower.creditScore).toBe(900)
  })
})

describe('Tier-unlock levers', () => {
  it('asks the Toronto first-time buyer for the exact extra down payment that clears B-tier LTV', () => {
    const levers = tierUnlockLevers(toronto)
    const down = levers.find((lever) => lever.kind === 'extra_down_payment')
    expect(down?.targetTier).toBe('B')
    expect(down?.amount).toBe(85_000)
    const unlocked = applyWhatIf(toronto, { ...EMPTY_WHAT_IF, extraDownPayment: 85_000 })
    expect(buildUnderwritingReport(unlocked).tiers[1].fit).toBe('strong_fit')
  })

  it('computes exact Alt-B credit, debt, and income levers for A-tier', () => {
    const levers = tierUnlockLevers(altB)
    expect(levers.find((lever) => lever.kind === 'credit_score_points')?.amount).toBe(70)
    expect(levers.find((lever) => lever.kind === 'monthly_debt_paydown')?.amount).toBe(554.2)
    expect(levers.find((lever) => lever.kind === 'annual_income_increase')?.amount).toBe(15_115)
  })

  it('computes the exact unsecured LOC debt paydown that clears A-tier TDS', () => {
    const levers = tierUnlockLevers(loc)
    const paydown = levers.find((lever) => lever.kind === 'monthly_debt_paydown')
    expect(paydown?.amount).toBe(90)
    expect(paydown?.clearsTargetAlone).toBe(true)
    const unlocked = applyWhatIf(loc, { ...EMPTY_WHAT_IF, monthlyDebtReduction: 90 })
    expect(buildUnderwritingReport(unlocked).tiers[0].fit).toBe('strong_fit')
  })
})
