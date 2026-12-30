import { coSignerAnnualIncome, coSignerMonthlyObligations, effectiveCreditScore } from './coSigner'
import { itemizedOtherDebts } from './debts'
import { computeRentalPortfolioImpact } from './rental'
import { computeSelfEmployedQualifyingIncome } from './selfEmployed'
import type {
  LenderTierId,
  QualifyingIncomeBreakdown,
  UnderwritingInput,
} from './types'

export function employmentAnnualIncome(input: UnderwritingInput, tier: LenderTierId): number {
  const coBorrower = Math.max(0, input.borrower.coBorrowerGrossAnnualIncome)
  const coSigner = coSignerAnnualIncome(input)
  if (input.borrower.employmentStatus !== 'self_employed') {
    return Math.max(0, input.borrower.primaryGrossAnnualIncome) + coBorrower + coSigner
  }

  const selfEmployed = computeSelfEmployedQualifyingIncome(input.selfEmployed)
  const primary = tier === 'A' ? selfEmployed.aTierVerifiedIncome : selfEmployed.bTierQualifyingIncome
  return primary + coBorrower + coSigner
}

export function qualifyingIncomeBreakdown(input: UnderwritingInput): QualifyingIncomeBreakdown {
  const rental = computeRentalPortfolioImpact(input.rentalProperties, input.rentalIncomeMethod)
  const selfEmployed =
    input.borrower.employmentStatus === 'self_employed'
      ? computeSelfEmployedQualifyingIncome(input.selfEmployed)
      : null
  const aTierAnnualIncome = employmentAnnualIncome(input, 'A')
  const bTierAnnualIncome = employmentAnnualIncome(input, 'B')

  return {
    employmentStatus: input.borrower.employmentStatus,
    salariedPrimaryIncome: Math.max(0, input.borrower.primaryGrossAnnualIncome),
    coBorrowerIncome: Math.max(0, input.borrower.coBorrowerGrossAnnualIncome),
    coSignerIncome: coSignerAnnualIncome(input),
    coSignerMonthlyObligations: coSignerMonthlyObligations(input),
    effectiveCreditScore: effectiveCreditScore(input),
    primaryCreditScore: input.borrower.creditScore,
    selfEmployed,
    rentalMonthlyIncomeAdd: rental.monthlyIncomeAdd,
    rentalMonthlyDebtAdd: rental.monthlyDebtAdd,
    aTierAnnualIncome,
    bTierAnnualIncome,
    aTierMonthlyIncome: aTierAnnualIncome / 12 + rental.monthlyIncomeAdd,
    bTierMonthlyIncome: bTierAnnualIncome / 12 + rental.monthlyIncomeAdd,
  }
}

export function tierMonthlyIncome(input: UnderwritingInput, tier: LenderTierId): number {
  const breakdown = qualifyingIncomeBreakdown(input)
  return tier === 'A' ? breakdown.aTierMonthlyIncome : breakdown.bTierMonthlyIncome
}

export function tierMonthlyDebts(input: UnderwritingInput): number {
  const rental = computeRentalPortfolioImpact(input.rentalProperties, input.rentalIncomeMethod)
  const otherDebts = itemizedOtherDebts(input) ?? Math.max(0, input.borrower.monthlyOtherDebts)
  return otherDebts + rental.monthlyDebtAdd + coSignerMonthlyObligations(input)
}
