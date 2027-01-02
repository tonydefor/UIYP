import { formatCad, formatCadExact } from './underwriting/format'
import type { FitStatus, LenderTierId, ProductKind, TierUnlockLever, UnderwritingReport } from './underwriting/types'

export const APP_SUBTITLE = 'See what you could likely borrow in Canada.'

export const APP_DISCLAIMER =
  'Illustrative estimate based on public Canadian lending guidelines — not a formal lender pre-approval.'

export const BORROWER_RESULT_NOTE =
  'Illustrative estimate based on public Canadian guidelines, not a formal lender approval.'

export const VERDICT_LIKELY = 'You likely fit major bank guidelines'
export const VERDICT_ALTERNATIVE = 'You may fit alternative lender guidelines'
export const VERDICT_PRIVATE = 'You may fit private lender guidelines'
export const VERDICT_NOT_YET = 'Not a fit yet'

export type CreditBandId = 'needs_work' | 'fair' | 'good' | 'great'

export type CreditBand = {
  id: CreditBandId
  label: string
  note: string
}

export const TIER_PLAIN: Record<LenderTierId, { name: string; note: string; pill: string }> = {
  A: {
    name: 'Major Banks & Credit Unions',
    note: 'Best rates, strictest rules',
    pill: 'A-Tier',
  },
  B: {
    name: 'Alternative Lenders',
    note: 'More flexible on credit or income',
    pill: 'B-Tier',
  },
  C: {
    name: 'Private Lenders',
    note: 'Short-term option when equity is strong',
    pill: 'C-Tier',
  },
}

export const PRODUCT_CARDS: { kind: ProductKind; title: string; subtitle: string }[] = [
  { kind: 'mortgage', title: 'Mortgage', subtitle: 'Buying or refinancing a home' },
  { kind: 'heloc', title: 'HELOC', subtitle: 'Borrowing against home equity' },
  { kind: 'line_of_credit', title: 'Line of credit', subtitle: 'A flexible credit line you can reuse' },
  { kind: 'unsecured_loan', title: 'Personal loan', subtitle: 'Borrowing a set amount' },
  { kind: 'student_loc', title: 'Student line of credit', subtitle: 'Credit for school costs' },
  { kind: 'vehicle_loan', title: 'Vehicle loan', subtitle: 'Financing a car or truck' },
]

export const BORROWER_PRODUCT_CARDS: { kind: ProductKind; title: string; subtitle: string }[] = [
  { kind: 'mortgage', title: 'Home Mortgage', subtitle: 'Buying or refinancing a home' },
  { kind: 'heloc', title: 'Home Equity Line', subtitle: 'Borrowing against a home you own' },
  { kind: 'line_of_credit', title: 'Credit Line', subtitle: 'A flexible line you can reuse' },
  { kind: 'unsecured_loan', title: 'Personal Loan', subtitle: 'Borrowing a set amount' },
  { kind: 'student_loc', title: 'Student Line', subtitle: 'Credit for school costs' },
  { kind: 'vehicle_loan', title: 'Car Loan', subtitle: 'Financing a car or truck' },
]

const TIER_AUDIENCE: Record<LenderTierId, string> = {
  A: 'major banks',
  B: 'alternative lenders',
  C: 'private lenders',
}

export function creditBand(score: number): CreditBand {
  if (score >= 740) {
    return { id: 'great', label: 'Great', note: 'A strong score for the best rates.' }
  }
  if (score >= 680) {
    return { id: 'good', label: 'Good', note: 'In the range many banks will consider.' }
  }
  if (score >= 620) {
    return { id: 'fair', label: 'Fair', note: 'Some lenders will look. Major banks are pickier here.' }
  }
  return { id: 'needs_work', label: 'Needs work', note: 'Most banks will want a higher score.' }
}

export type BorrowerCreditLabel = 'Building' | 'Fair' | 'Good' | 'Strong' | 'Excellent'

export function borrowerCreditLabel(score: number): BorrowerCreditLabel {
  if (score >= 780) return 'Excellent'
  if (score >= 740) return 'Strong'
  if (score >= 680) return 'Good'
  if (score >= 620) return 'Fair'
  return 'Building'
}

export function housingShareNote(bankLimit: number): string {
  return `How much of your pre-tax income goes to housing. Most banks look for under ${bankLimit}%.`
}

export function debtShareNote(bankLimit: number): string {
  return `Housing plus all other monthly loan and card payments. Most banks look for under ${bankLimit}%.`
}

export function shareStatus(value: number, bankLimit: number): string {
  if (!Number.isFinite(value)) {
    return 'Add income so this can be calculated'
  }
  if (value <= bankLimit) {
    return 'Within the usual bank range'
  }
  if (value <= bankLimit + 6) {
    return 'A bit high for most banks'
  }
  return 'Above what most banks allow'
}

export type VerdictCopy = {
  headline: string
  support: string
  bestMatch: string
  reasons: string[]
}

function tierFit(report: UnderwritingReport, tier: LenderTierId): FitStatus {
  return report.tiers.find((item) => item.tier === tier)?.fit ?? 'not_applicable'
}

export function verdictHeadlineFromFits(a: FitStatus, b: FitStatus, c: FitStatus): string {
  if (a === 'strong_fit') {
    return VERDICT_LIKELY
  }
  if (a === 'borderline' || b === 'strong_fit' || b === 'borderline') {
    return VERDICT_ALTERNATIVE
  }
  if (c === 'strong_fit' || c === 'borderline') {
    return VERDICT_PRIVATE
  }
  return VERDICT_NOT_YET
}

export function verdictCopy(report: UnderwritingReport): VerdictCopy {
  const a = tierFit(report, 'A')
  const b = tierFit(report, 'B')
  const c = tierFit(report, 'C')
  const headline = verdictHeadlineFromFits(a, b, c)
  const bestMatch =
    a === 'strong_fit'
      ? TIER_PLAIN.A.name
      : b === 'strong_fit' || b === 'borderline'
        ? TIER_PLAIN.B.name
        : c === 'strong_fit' || c === 'borderline'
          ? TIER_PLAIN.C.name
          : 'No close match yet'

  const reasons =
    a === 'strong_fit'
      ? []
      : (report.tiers.find((item) => item.tier === 'A')?.criteria ?? [])
          .filter((item) => item.status === 'fail' || item.status === 'warn')
          .map((item) => item.detail)

  return {
    headline,
    support: APP_DISCLAIMER,
    bestMatch,
    reasons,
  }
}

export function heroLevers(report: UnderwritingReport, levers: readonly TierUnlockLever[]): TierUnlockLever[] {
  const positive = levers.filter((lever) => lever.amount > 0)
  const aFit = report.tiers.find((tier) => tier.tier === 'A')?.fit
  if (aFit === 'strong_fit') {
    return positive.filter((lever) => lever.targetTier === 'A').slice(0, 3)
  }
  for (const tier of ['A', 'B', 'C'] as const) {
    const matched = positive.filter((lever) => lever.targetTier === tier)
    if (matched.length > 0) {
      return matched.slice(0, 3)
    }
  }
  return []
}

export function plainLeverPhrase(lever: TierUnlockLever): string {
  const who = TIER_AUDIENCE[lever.targetTier]
  if (lever.kind === 'monthly_debt_paydown') {
    return `Pay down ${formatCadExact(lever.amount)}/mo in debt to qualify with ${who}`
  }
  if (lever.kind === 'extra_down_payment') {
    return `Put ${formatCad(lever.amount)} more down to qualify with ${who}`
  }
  if (lever.kind === 'annual_income_increase') {
    return `Show ${formatCad(lever.amount)} more yearly income to qualify with ${who}`
  }
  return `Raise your credit score by ${Math.round(lever.amount)} points to qualify with ${who}`
}

export function requestedBorrowerAmount(report: UnderwritingReport): number {
  const product = report.input.product
  if (product.product === 'mortgage') {
    return product.purpose === 'purchase'
      ? Math.max(0, report.input.property.propertyValue - product.downPayment)
      : Math.max(0, product.requestedAmount)
  }
  if (product.product === 'heloc' || product.product === 'line_of_credit' || product.product === 'student_loc') {
    return Math.max(0, product.requestedLimit)
  }
  if (product.product === 'unsecured_loan') {
    return Math.max(0, product.loanAmount)
  }
  return Math.max(0, product.vehiclePrice - product.downPaymentOrTradeIn)
}

export function borrowerPurchasePower(report: UnderwritingReport): number {
  const fits = {
    A: report.tiers.find((tier) => tier.tier === 'A')?.fit ?? 'not_applicable',
    B: report.tiers.find((tier) => tier.tier === 'B')?.fit ?? 'not_applicable',
    C: report.tiers.find((tier) => tier.tier === 'C')?.fit ?? 'not_applicable',
  }
  const preferred =
    fits.A === 'strong_fit' || fits.A === 'borderline'
      ? 'A'
      : fits.B === 'strong_fit' || fits.B === 'borderline'
        ? 'B'
        : fits.C === 'strong_fit' || fits.C === 'borderline'
          ? 'C'
          : 'A'
  const matched = report.borrowingPower.find((item) => item.tier === preferred && item.applicable)
  if (matched && matched.maxBorrowingAmount > 0) {
    return matched.maxBorrowingAmount
  }
  const fallback = report.borrowingPower.find((item) => item.applicable && item.maxBorrowingAmount > 0)
  return fallback?.maxBorrowingAmount ?? requestedBorrowerAmount(report)
}

export function borrowerFitLevel(report: UnderwritingReport): string {
  const headline = verdictCopy(report).headline
  if (headline === VERDICT_LIKELY) {
    return 'Major Bank'
  }
  if (headline === VERDICT_ALTERNATIVE) {
    return 'Alternative'
  }
  if (headline === VERDICT_PRIVATE) {
    return 'Private'
  }
  return 'Needs work'
}

export type BorrowerHeadlineCard = {
  id: 'amount' | 'payment' | 'cash' | 'fit'
  label: string
  value: string
}

export function borrowerHeadlineCards(report: UnderwritingReport): BorrowerHeadlineCard[] {
  const product = report.input.product
  const mortgage = product.product === 'mortgage'
  const realEstate = mortgage || product.product === 'heloc'
  const cash = report.closingCosts.applicable
    ? formatCad(report.closingCosts.totalCashToClose)
    : mortgage && product.purpose === 'purchase'
      ? formatCad(product.downPayment)
      : formatCad(0)

  const noFit = verdictCopy(report).headline === VERDICT_NOT_YET
  return [
    {
      id: 'amount',
      label: noFit ? 'Income alone could support' : mortgage ? 'Loan amount' : 'Estimated amount',
      value: formatCad(noFit ? borrowerPurchasePower(report) : requestedBorrowerAmount(report)),
    },
    {
      id: 'payment',
      label: 'Estimated monthly payment',
      value: `${formatCadExact(report.stressTest.contractMonthlyPayment)}/mo`,
    },
    realEstate
      ? { id: 'cash', label: mortgage ? 'Cash needed' : 'Cash needed', value: cash }
      : { id: 'fit', label: 'Fit level', value: borrowerFitLevel(report) },
  ]
}

export function borrowerNextStepTip(report: UnderwritingReport, levers: readonly TierUnlockLever[]): string {
  const headline = verdictCopy(report).headline
  const shown = heroLevers(report, levers)
  if (headline === VERDICT_LIKELY) {
    return 'Your numbers look in range for this estimate. Gather the documents below when you are ready to talk with a lender.'
  }
  if (shown[0]) {
    return `${plainLeverPhrase(shown[0])}. A change like this can open more options.`
  }
  if (headline === VERDICT_ALTERNATIVE || headline === VERDICT_PRIVATE) {
    return 'A larger down payment, lower monthly debts, or a stronger credit score can open more options.'
  }
  return 'Try a smaller loan, a larger down payment, or paying down monthly debts, then check again.'
}

export function fitPlainLabel(fit: FitStatus): string {
  if (fit === 'strong_fit') return 'Looks good'
  if (fit === 'borderline') return 'Watch this'
  if (fit === 'unlikely') return 'Likely blocked'
  return 'Not used here'
}

const CRITERION_TITLES: Record<string, string> = {
  GDS: 'Housing share of income',
  TDS: 'Total debt share of income',
  LTV: 'Loan size vs. home value',
  'Insured purchase LTV': 'Loan size on an insured purchase',
  'Uninsured purchase LTV': 'Loan size with 20% or more down',
  'Refinance LTV': 'Loan size on a refinance',
  'HELOC standalone LTV': 'Line size vs. home value',
  'Secured LTV': 'Loan size vs. home value',
  'Combined mortgage + HELOC LTV': 'Mortgage plus line vs. home value',
  'Combined secured LTV': 'All home loans vs. home value',
  'Minimum down payment': 'Down payment',
  'Insured purchase price cap': 'Price limit for insured mortgages',
  'Income verification': 'How your income is proven',
  'Credit score': 'Credit score',
  'Payment-to-income': 'Payment compared with income',
  'Vehicle LTV': 'Loan size vs. vehicle price',
  'Vehicle age': 'Age of the vehicle',
  'Loan amount': 'Loan size',
  'Program limit': 'School program limit',
}

export function plainCriterionTitle(label: string): string {
  return CRITERION_TITLES[label] ?? label
}

export function criterionPlainLabel(status: string): string {
  if (status === 'pass') return 'Looks good'
  if (status === 'warn') return 'Watch this'
  if (status === 'fail') return 'Likely blocked'
  return 'Not used here'
}
