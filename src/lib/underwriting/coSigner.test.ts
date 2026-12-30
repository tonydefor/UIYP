import { describe, expect, it } from 'vitest'
import { borrowingPowerForTier } from './borrowingPower'
import { disabledCoSigner } from './coSigner'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import { applyWhatIf, EMPTY_WHAT_IF } from './whatIf'
import type { UnderwritingInput } from './types'

const presets = Object.fromEntries(SAMPLE_PRESETS.map((preset) => [preset.id, preset.input])) as Record<
  string,
  UnderwritingInput
>

function withoutCoSigner(input: UnderwritingInput): UnderwritingInput {
  return {
    ...input,
    borrower: { ...input.borrower, coSigner: disabledCoSigner() },
  }
}

function withCoSigner(
  input: UnderwritingInput,
  coSigner: Partial<UnderwritingInput['borrower']['coSigner']>,
): UnderwritingInput {
  return {
    ...input,
    borrower: {
      ...input.borrower,
      coSigner: disabledCoSigner({ enabled: true, ...coSigner }),
    },
  }
}

const productFiles: { id: string; input: UnderwritingInput }[] = [
  { id: 'mortgage', input: presets['toronto-ftb'] },
  { id: 'heloc', input: presets['self-employed-heloc'] },
  { id: 'line_of_credit', input: presets['unsecured-loc'] },
  { id: 'unsecured_loan', input: presets['unsecured-loan'] },
  { id: 'student_loc', input: presets['student-loc'] },
  { id: 'vehicle_loan', input: presets['vehicle-loan'] },
]

describe('Universal co-signer underwriting', () => {
  it('adds co-signer income and liabilities to every product and can worsen TDS', () => {
    for (const file of productFiles) {
      const standalone = withoutCoSigner(file.input)
      const base = buildUnderwritingReport(standalone)
      const helped = buildUnderwritingReport(
        withCoSigner(standalone, { annualIncome: 40_000, creditScore: 760 }),
      )
      const burdened = buildUnderwritingReport(
        withCoSigner(standalone, {
          annualIncome: 40_000,
          creditScore: 760,
          monthlyHousingCost: 2_400,
          monthlyDebtObligations: 900,
        }),
      )

      expect(helped.incomeBreakdown.coSignerIncome).toBe(40_000)
      expect(helped.incomeBreakdown.aTierAnnualIncome).toBe(base.incomeBreakdown.aTierAnnualIncome + 40_000)
      expect(helped.incomeBreakdown.bTierAnnualIncome).toBe(base.incomeBreakdown.bTierAnnualIncome + 40_000)
      expect(burdened.incomeBreakdown.coSignerMonthlyObligations).toBe(3_300)
      expect(burdened.ratios.monthlyQualifyingDebtPayments).toBeCloseTo(
        helped.ratios.monthlyQualifyingDebtPayments + 3_300,
        2,
      )
      expect(burdened.ratios.tdsPercent).toBeGreaterThan(helped.ratios.tdsPercent)
      expect(burdened.ratios.monthlyHousingCosts).toBe(helped.ratios.monthlyHousingCosts)

      if (file.input.product.product === 'mortgage' || file.input.product.product === 'heloc') {
        expect(helped.ratios.gdsPercent).toBeLessThan(base.ratios.gdsPercent)
      }
      if (file.input.product.product === 'vehicle_loan') {
        expect(helped.consumerCredit?.ptiPercent ?? 100).toBeLessThan(base.consumerCredit?.ptiPercent ?? 0)
      }

      const basePower = borrowingPowerForTier(standalone, 'B').maxBorrowingAmount
      const helpedPower = borrowingPowerForTier(
        withCoSigner(standalone, { annualIncome: 40_000, creditScore: 760 }),
        'B',
      ).maxBorrowingAmount
      const burdenedPower = borrowingPowerForTier(
        withCoSigner(standalone, {
          annualIncome: 40_000,
          creditScore: 760,
          monthlyHousingCost: 2_400,
          monthlyDebtObligations: 900,
        }),
        'B',
      ).maxBorrowingAmount
      expect(helpedPower).toBeGreaterThanOrEqual(basePower)
      expect(burdenedPower).toBeLessThanOrEqual(helpedPower)
    }
  })

  it('keeps an A-tier mortgage borderline when the primary score is below 650 and the co-signer is 680 or higher', () => {
    const altB = presets['alt-b-refi']
    const report = buildUnderwritingReport(
      withCoSigner(
        { ...altB, borrower: { ...altB.borrower, creditScore: 610 } },
        { annualIncome: 20_000, creditScore: 740 },
      ),
    )
    const credit = report.tiers[0].criteria.find((item) => item.id === 'credit')
    expect(report.incomeBreakdown.effectiveCreditScore).toBe(740)
    expect(credit?.status).toBe('warn')
    expect(credit?.detail).toContain('Co-signer credit (740) strengthens the file')
    expect(credit?.actual).toContain('Effective 740 via co-signer (primary 610)')
    expect(report.tiers[0].fit).not.toBe('strong_fit')
    expect(borrowingPowerForTier(
      withCoSigner(
        { ...altB, borrower: { ...altB.borrower, creditScore: 610 } },
        { annualIncome: 20_000, creditScore: 740 },
      ),
      'A',
    ).eligible).toBe(false)
  })

  it('applies the same A-tier primary-credit caveat to a HELOC file', () => {
    const heloc = presets['self-employed-heloc']
    const report = buildUnderwritingReport(
      withCoSigner(
        { ...heloc, borrower: { ...heloc.borrower, creditScore: 620 } },
        { annualIncome: 30_000, creditScore: 710 },
      ),
    )
    const credit = report.tiers[0].criteria.find((item) => item.id === 'credit')
    expect(credit?.status).toBe('warn')
    expect(credit?.detail).toContain('Co-signer credit (710) strengthens the file')
    expect(credit?.actual).toContain('Effective 710 via co-signer (primary 620)')
  })

  it('keeps the student LOC preset on the shared co-signer profile and does not mutate it in what-if', () => {
    const student = presets['student-loc']
    expect(student.borrower.coSigner.enabled).toBe(true)
    expect(student.borrower.coSigner.annualIncome).toBe(146_000)
    const report = buildUnderwritingReport(student)
    expect(report.incomeBreakdown.aTierAnnualIncome).toBe(158_000)
    expect(report.incomeBreakdown.coSignerMonthlyObligations).toBe(0)
    expect(report.tiers[0].fit).toBe('strong_fit')

    const snapshot = structuredClone(student)
    const adjusted = applyWhatIf(student, { ...EMPTY_WHAT_IF, annualIncomeIncrease: 5_000, creditScoreIncrease: 10 })
    expect(student).toEqual(snapshot)
    expect(adjusted.borrower.coSigner).toEqual(student.borrower.coSigner)
    expect(adjusted.borrower.coSigner).not.toBe(student.borrower.coSigner)
  })
})
