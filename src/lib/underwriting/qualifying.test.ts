import { describe, expect, it } from 'vitest'
import { borrowingPowerByTier } from './borrowingPower'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import { applyWhatIf, EMPTY_WHAT_IF, tierUnlockLevers } from './whatIf'

const rentalPreset = SAMPLE_PRESETS.find((preset) => preset.id === 'self-employed-rental')!.input

describe('Self-employed and rental consistency', () => {
  it('keeps A-tier on verified NOA income and lets B-tier use stated income', () => {
    const report = buildUnderwritingReport(rentalPreset)
    expect(report.incomeBreakdown.selfEmployed?.decliningIncome).toBe(true)
    expect(report.incomeBreakdown.aTierAnnualIncome).toBe(107_000)
    expect(report.incomeBreakdown.bTierAnnualIncome).toBe(145_000)
    expect(report.ratios.grossAnnualIncome).toBe(107_000)
    expect(report.bTierRatios.grossAnnualIncome).toBe(145_000)
    expect(report.bTierRatios.gdsPercent).toBeLessThan(report.ratios.gdsPercent)
    expect(report.bTierRatios.tdsPercent).toBeLessThan(report.ratios.tdsPercent)
  })

  it('changes GDS, TDS, and rental impact when switching from 50% add-back to 80% offset', () => {
    const addBack = buildUnderwritingReport(rentalPreset)
    const offset = buildUnderwritingReport({ ...rentalPreset, rentalIncomeMethod: 'rental_offset_80' })

    expect(addBack.rentalPortfolio.monthlyIncomeAdd).toBe(1_200)
    expect(addBack.rentalPortfolio.monthlyDebtAdd).toBe(2_020)
    expect(offset.rentalPortfolio.monthlyIncomeAdd).toBe(0)
    expect(offset.rentalPortfolio.monthlyDebtAdd).toBe(100)
    expect(offset.ratios.grossMonthlyIncome).toBeLessThan(addBack.ratios.grossMonthlyIncome)
    expect(offset.ratios.monthlyQualifyingDebtPayments).toBeLessThan(addBack.ratios.monthlyQualifyingDebtPayments)
    expect(offset.ratios.tdsPercent).not.toBe(addBack.ratios.tdsPercent)
  })

  it('lets B-tier borrowing power exceed A-tier when stated income is higher', () => {
    const [aTier, bTier] = borrowingPowerByTier(rentalPreset)
    expect(bTier.maxBorrowingAmount).toBeGreaterThan(aTier.maxBorrowingAmount)
    expect(aTier.maxBorrowingAmount).toBeGreaterThan(0)
  })

  it('updates borrowing power when the rental method changes', () => {
    const addBack = borrowingPowerByTier(rentalPreset)[1]
    const offset = borrowingPowerByTier({ ...rentalPreset, rentalIncomeMethod: 'rental_offset_80' })[1]
    expect(offset.maxBorrowingAmount).not.toBe(addBack.maxBorrowingAmount)
  })

  it('applies what-if income increases to NOA year 2 and stated income without mutating the base file', () => {
    const snapshot = structuredClone(rentalPreset)
    const adjusted = applyWhatIf(rentalPreset, { ...EMPTY_WHAT_IF, annualIncomeIncrease: 10_000 })
    expect(rentalPreset).toEqual(snapshot)
    expect(adjusted.selfEmployed.noaYear2Net).toBe(105_000)
    expect(adjusted.selfEmployed.bTierStatedIncome).toBe(155_000)
    expect(adjusted.rentalProperties).not.toBe(rentalPreset.rentalProperties)
    expect(buildUnderwritingReport(adjusted).incomeBreakdown.bTierAnnualIncome).toBe(155_000)
  })

  it('keeps unlock levers consistent with the adjusted report for the rental preset', () => {
    const report = buildUnderwritingReport(rentalPreset)
    expect(report.tiers[0].fit).toBe('unlikely')
    expect(report.tiers[1].fit).toBe('strong_fit')

    const levers = tierUnlockLevers(rentalPreset)
    const income = levers.find((lever) => lever.kind === 'annual_income_increase' && lever.amount > 0)
    expect(income?.targetTier).toBe('A')
    expect(income?.clearsTargetAlone).toBe(true)
    const unlocked = applyWhatIf(rentalPreset, { ...EMPTY_WHAT_IF, annualIncomeIncrease: income!.amount })
    expect(buildUnderwritingReport(unlocked).tiers[0].fit).toBe('strong_fit')

    const slightlyLess = applyWhatIf(rentalPreset, {
      ...EMPTY_WHAT_IF,
      annualIncomeIncrease: Math.max(0, income!.amount - 1),
    })
    expect(buildUnderwritingReport(slightlyLess).tiers[0].fit).not.toBe('strong_fit')
  })
})
