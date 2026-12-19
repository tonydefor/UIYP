import type { CoSignerProfile, ProductRequest, UnderwritingInput } from './types'

export function disabledCoSigner(overrides: Partial<CoSignerProfile> = {}): CoSignerProfile {
  return {
    enabled: false,
    annualIncome: 0,
    creditScore: 700,
    monthlyHousingCost: 0,
    monthlyDebtObligations: 0,
    ...overrides,
  }
}

export function coSignerAnnualIncome(input: UnderwritingInput): number {
  if (!input.borrower.coSigner.enabled) {
    return 0
  }
  return Math.max(0, input.borrower.coSigner.annualIncome)
}

export function coSignerMonthlyObligations(input: UnderwritingInput): number {
  if (!input.borrower.coSigner.enabled) {
    return 0
  }
  return (
    Math.max(0, input.borrower.coSigner.monthlyHousingCost) +
    Math.max(0, input.borrower.coSigner.monthlyDebtObligations)
  )
}

export function effectiveCreditScore(input: UnderwritingInput): number {
  if (!input.borrower.coSigner.enabled) {
    return input.borrower.creditScore
  }
  return Math.max(input.borrower.creditScore, input.borrower.coSigner.creditScore)
}

export function creditScoreReason(input: UnderwritingInput): string | null {
  if (!input.borrower.coSigner.enabled) {
    return null
  }
  const effective = Math.round(effectiveCreditScore(input))
  const primary = Math.round(input.borrower.creditScore)
  const coSigner = Math.round(input.borrower.coSigner.creditScore)
  if (coSigner > primary) {
    return `Effective ${effective} via co-signer (primary ${primary})`
  }
  return `Effective ${effective} (primary ${primary}, co-signer ${coSigner})`
}

export function mortgagePrimaryCreditCaveat(input: UnderwritingInput): boolean {
  const product: ProductRequest = input.product
  const securedMortgageFile = product.product === 'mortgage' || product.product === 'heloc'
  return (
    securedMortgageFile &&
    input.borrower.coSigner.enabled &&
    input.borrower.coSigner.creditScore >= 680 &&
    input.borrower.creditScore < 650
  )
}

export function mortgagePrimaryCreditCaveatNote(input: UnderwritingInput): string {
  return `Co-signer credit (${Math.round(input.borrower.coSigner.creditScore)}) strengthens the file, but many Canadian A-tier mortgage lenders still require a minimum primary borrower score.`
}
