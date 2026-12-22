import { formatCad, formatCadExact } from './underwriting/format'
import type { FitStatus, LenderTierId, ProductKind, TierUnlockLever, UnderwritingReport } from './underwriting/types'

export const APP_SUBTITLE =
  'See what you could likely borrow in Canada — based on public lender guidelines, not a formal bank approval.'

export const APP_DISCLAIMER =
  'This is a practice estimate from public Canadian lender guidelines. It is not a bank approval, a credit check, or advice from a lawyer, accountant, or mortgage broker. Nothing here connects to your bank.'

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
}

function tierFit(report: UnderwritingReport, tier: LenderTierId): FitStatus {
  return report.tiers.find((item) => item.tier === tier)?.fit ?? 'not_applicable'
}

export function verdictCopy(report: UnderwritingReport): VerdictCopy {
  const a = tierFit(report, 'A')
  const b = tierFit(report, 'B')
  const c = tierFit(report, 'C')

  if (a === 'strong_fit') {
    return {
      headline: 'You look like a strong fit for major banks',
      support: 'On these public guidelines, a bank or credit union is the first place to try.',
      bestMatch: TIER_PLAIN.A.name,
    }
  }
  if (a === 'borderline') {
    return {
      headline: 'Close — a few tweaks could unlock major banks',
      support: 'You are near the bank rules. The ideas below show the smallest changes that help.',
      bestMatch: b === 'strong_fit' ? TIER_PLAIN.B.name : TIER_PLAIN.A.name,
    }
  }
  if (b === 'strong_fit' || b === 'borderline') {
    return {
      headline: 'Better fit for alternative lenders right now',
      support: 'Major-bank rules are a stretch. Alternative lenders are built for more flexible credit or income.',
      bestMatch: TIER_PLAIN.B.name,
    }
  }
  if (c === 'strong_fit' || c === 'borderline') {
    return {
      headline: 'A private lender may be the practical option right now',
      support: 'This is usually a shorter-term loan that leans on home equity more than income.',
      bestMatch: TIER_PLAIN.C.name,
    }
  }
  return {
    headline: 'This looks difficult for the usual lender types',
    support: 'Try a smaller loan, less monthly debt, or a co-signer, then look again.',
    bestMatch: 'No close match yet',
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
