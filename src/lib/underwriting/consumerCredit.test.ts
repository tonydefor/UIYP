import { describe, expect, it } from 'vitest'
import { borrowingPowerForTier } from './borrowingPower'
import { disabledCoSigner, effectiveCreditScore } from './coSigner'
import {
  consumerQualifyingPayment,
  paymentToIncomePercent,
  studentInSchoolInterestOnlyPayment,
  studentLocQualifyingPayment,
  studentProgramCap,
  vehicleLoanAmount,
  vehicleLtvPercent,
} from './consumerCredit'
import { monthlyInstallmentPayment, principalFromMonthlyInstallment } from './installmentMath'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import { applyWhatIf, EMPTY_WHAT_IF, tierUnlockLevers } from './whatIf'
import type { UnderwritingInput, VehicleLoanRequest } from './types'

const personalLoan = SAMPLE_PRESETS.find((preset) => preset.id === 'unsecured-loan')!.input
const studentLoc = SAMPLE_PRESETS.find((preset) => preset.id === 'student-loc')!.input
const vehicleLoan = SAMPLE_PRESETS.find((preset) => preset.id === 'vehicle-loan')!.input

describe('Installment payment math', () => {
  it('uses monthly compounding and inverts the payment exactly', () => {
    const payment = monthlyInstallmentPayment(25_000, 0.0999, 60)
    const monthlyRate = 0.0999 / 12
    const expected = (25_000 * monthlyRate) / (1 - (1 + monthlyRate) ** -60)
    expect(payment).toBeCloseTo(expected, 8)
    expect(principalFromMonthlyInstallment(payment, 0.0999, 60)).toBeCloseTo(25_000, 6)
    expect(monthlyInstallmentPayment(12_000, 0, 12)).toBe(1_000)
  })
})

describe('Unsecured personal loan', () => {
  it('flows the installment payment into TDS and scores A/B/C caps', () => {
    const report = buildUnderwritingReport(personalLoan)
    const payment = monthlyInstallmentPayment(25_000, 0.0999, 60)
    expect(report.ratios.qualifyingMonthlyPayment).toBeCloseTo(payment, 2)
    expect(report.ratios.monthlyQualifyingDebtPayments).toBeCloseTo(280 + payment, 2)
    expect(report.tiers[0].criteria.some((item) => item.id === 'loan_cap')).toBe(true)
    expect(report.closingCosts.applicable).toBe(false)

    const overCap = buildUnderwritingReport({
      ...personalLoan,
      product: { ...personalLoan.product, product: 'unsecured_loan', loanAmount: 80_000, termMonths: 60, contractRate: 0.0999 },
    })
    expect(overCap.tiers[0].fit).toBe('unlikely')
    expect(overCap.tiers[0].criteria.find((item) => item.id === 'loan_cap')?.status).toBe('fail')
  })

  it('caps max borrowing at the tighter of TDS principal and the tier loan cap', () => {
    const power = borrowingPowerForTier(personalLoan, 'A')
    expect(power.maxBorrowingAmount).toBeLessThanOrEqual(75_000)
    expect(['tds', 'loan_cap', 'credit_score']).toContain(power.bindingConstraint)

    const lowCredit = borrowingPowerForTier(
      { ...personalLoan, borrower: { ...personalLoan.borrower, creditScore: 640 } },
      'A',
    )
    expect(lowCredit.eligible).toBe(false)
    expect(lowCredit.bindingConstraint).toBe('credit_score')
  })
})

describe('Student line of credit', () => {
  it('separates in-school interest-only cash flow from the 3% TDS payment', () => {
    expect(studentInSchoolInterestOnlyPayment(150_000, 0.0695)).toBe(868.75)
    expect(studentLocQualifyingPayment(150_000)).toBe(4_500)
    expect(studentProgramCap('undergraduate')).toBe(60_000)
    expect(studentProgramCap('graduate')).toBe(100_000)
    expect(studentProgramCap('professional')).toBe(250_000)

    const report = buildUnderwritingReport(studentLoc)
    expect(report.consumerCredit?.inSchoolInterestOnlyPayment).toBe(868.75)
    expect(report.ratios.qualifyingMonthlyPayment).toBe(4_500)
    expect(report.incomeBreakdown.coSignerIncome).toBe(146_000)
    expect(report.tiers[0].fit).toBe('strong_fit')
    expect(report.tiers[2].fit).toBe('not_applicable')
    expect(report.closingCosts.applicable).toBe(false)
  })

  it('uses co-signer income and credit, and flags a low-income undergraduate without a co-signer', () => {
    const standalone: UnderwritingInput = {
      ...studentLoc,
      borrower: { ...studentLoc.borrower, coSigner: disabledCoSigner() },
      product: {
        product: 'student_loc',
        requestedLimit: 40_000,
        programType: 'undergraduate',
        contractRate: 0.0695,
      },
    }
    expect(effectiveCreditScore(standalone)).toBe(690)
    expect(buildUnderwritingReport(standalone).incomeBreakdown.aTierAnnualIncome).toBe(12_000)
    expect(buildUnderwritingReport(standalone).tiers[0].criteria.find((item) => item.id === 'co_signer')?.status).toBe(
      'fail',
    )

    const coSigned = buildUnderwritingReport({
      ...standalone,
      borrower: {
        ...standalone.borrower,
        coSigner: disabledCoSigner({ enabled: true, annualIncome: 145_000, creditScore: 762 }),
      },
    })
    expect(coSigned.incomeBreakdown.aTierAnnualIncome).toBe(157_000)
    expect(coSigned.consumerCredit?.effectiveCreditScore).toBe(762)
    expect(borrowingPowerForTier(studentLoc, 'A').maxBorrowingAmount).toBeLessThanOrEqual(250_000)
    expect(borrowingPowerForTier(studentLoc, 'C').applicable).toBe(false)
  })
})

describe('Vehicle loan', () => {
  it('computes loan amount, LTV, PTI, and age scoring', () => {
    const product = vehicleLoan.product as VehicleLoanRequest
    expect(vehicleLoanAmount(product)).toBe(25_000)
    expect(vehicleLtvPercent(product)).toBeCloseTo(89.2857, 3)

    const report = buildUnderwritingReport(vehicleLoan)
    const payment = monthlyInstallmentPayment(25_000, 0.0749, 60)
    expect(report.consumerCredit?.ptiPercent).toBeCloseTo(paymentToIncomePercent(payment, 68_000 / 12), 4)
    expect(report.tiers[0].criteria.find((item) => item.id === 'pti')?.status).toBe('pass')
    expect(report.closingCosts.applicable).toBe(false)

    const oldVehicle = buildUnderwritingReport({
      ...vehicleLoan,
      product: { ...product, vehicleAgeYears: 11 },
    })
    expect(oldVehicle.tiers[0].criteria.find((item) => item.id === 'vehicle_age')?.status).toBe('fail')
    expect(borrowingPowerForTier({ ...vehicleLoan, product: { ...product, vehicleAgeYears: 11 } }, 'A').bindingConstraint).toBe(
      'vehicle_age',
    )
  })

  it('returns max loan and max vehicle price, and unlocks with extra down payment', () => {
    const power = borrowingPowerForTier(vehicleLoan, 'A')
    expect(power.maxPurchasePrice).toBeCloseTo(power.maxBorrowingAmount + 3_000, 2)
    expect(['tds', 'pti', 'ltv', 'credit_score', 'vehicle_age']).toContain(power.bindingConstraint)

    const stretched: UnderwritingInput = {
      ...vehicleLoan,
      borrower: { ...vehicleLoan.borrower, monthlyOtherDebts: 1_400 },
    }
    const levers = tierUnlockLevers(stretched)
    expect(levers.length).toBeGreaterThan(0)
    const adjusted = applyWhatIf(vehicleLoan, { ...EMPTY_WHAT_IF, extraDownPayment: 2_000 })
    expect(adjusted.product.product === 'vehicle_loan' && adjusted.product.downPaymentOrTradeIn).toBe(5_000)
    expect(buildUnderwritingReport(adjusted).consumerCredit?.loanAmount).toBe(23_000)
  })
})

describe('Consumer qualifying payment helper', () => {
  it('uses the 3% rule for student LOC and the installment payment otherwise', () => {
    expect(consumerQualifyingPayment(studentLoc.product)).toBe(4_500)
    expect(consumerQualifyingPayment(personalLoan.product)).toBeCloseTo(
      monthlyInstallmentPayment(25_000, 0.0999, 60),
      2,
    )
  })
})
