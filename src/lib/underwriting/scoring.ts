import {
  C_TIER_LTV_WARN,
  C_TIER_RATIO_WARN,
  INSURED_PURCHASE_MAX_LTV,
  INSURED_PURCHASE_PRICE_CAP,
  REFINANCE_MAX_LTV,
  UNINSURED_MAX_LTV,
} from './constants'
import { publicCanadianBenchmarkProvider } from './providers'
import type { LenderCriteriaProvider, TierPolicyThresholds } from './providers'
import { formatCad, formatPercent } from './format'
import type {
  CriterionResult,
  CriterionStatus,
  EmploymentStatus,
  FitStatus,
  LenderTierId,
  LenderTierResult,
  ProductRequest,
} from './types'

export type ScoringContext = {
  product: ProductRequest
  employmentStatus: EmploymentStatus
  creditScore: number
  creditReason?: string | null
  mortgagePrimaryCreditCaveat?: boolean
  mortgagePrimaryCreditCaveatNote?: string
  gdsPercent: number
  tdsPercent: number
  ltvPercent: number | null
  combinedLtvPercent: number | null
  minimumDownPaymentMet: boolean | null
  purchasePrice: number
  requestedRevolving: number
  availableHelocRoom: number | null
  monthlyOtherDebts: number
  monthlyHousingCosts: number
  grossMonthlyIncome: number
  propertyValue: number
  downPayment: number
  bTierGdsPercent?: number
  bTierTdsPercent?: number
  bTierMonthlyOtherDebts?: number
  bTierGrossMonthlyIncome?: number
  selfEmployedDocumented?: boolean
  creditFileReasons?: string[]
  amortizationYears?: number
  insuredAmortizationAllowed?: boolean
}

function bTierContext(context: ScoringContext): ScoringContext {
  return {
    ...context,
    gdsPercent: context.bTierGdsPercent ?? context.gdsPercent,
    tdsPercent: context.bTierTdsPercent ?? context.tdsPercent,
    monthlyOtherDebts: context.bTierMonthlyOtherDebts ?? context.monthlyOtherDebts,
    grossMonthlyIncome: context.bTierGrossMonthlyIncome ?? context.grossMonthlyIncome,
  }
}

const TIER_NAMES: Record<LenderTierId, string> = {
  A: 'A-Tier · Prime / Big 6 & prime monolines',
  B: 'B-Tier · Alt-A / Alternative',
  C: 'C-Tier · Private / Equity',
}

function criterion(
  id: string,
  label: string,
  status: CriterionStatus,
  actual: string,
  threshold: string,
  detail: string,
): CriterionResult {
  return { id, label, status, actual, threshold, detail }
}

function creditCriterion(
  score: number,
  passAt: number,
  warnAt: number,
  tierLabel: string,
  reason?: string | null,
  caveatNote?: string,
): CriterionResult {
  let status: CriterionStatus = 'fail'
  if (score >= passAt) {
    status = 'pass'
  } else if (score >= warnAt) {
    status = 'warn'
  }
  if (caveatNote && status === 'pass') {
    status = 'warn'
  }

  const base =
    status === 'pass'
      ? `Credit score meets the ${tierLabel} benchmark.`
      : status === 'warn'
        ? `Credit score is in the ${tierLabel} caution band.`
        : `Credit score is below the ${tierLabel} caution band.`

  return criterion(
    'credit',
    'Credit score',
    status,
    reason ?? String(Math.round(score)),
    `${tierLabel} pass ≥ ${passAt}; warn ${warnAt}–${passAt - 1}`,
    caveatNote ?? (reason ? `${reason}. ${base}` : base),
  )
}

function ratioCriterion(
  id: 'gds' | 'tds',
  label: string,
  actual: number,
  max: number,
): CriterionResult {
  const status: CriterionStatus = Number.isFinite(actual) && actual <= max ? 'pass' : 'fail'
  return criterion(
    id,
    label,
    status,
    formatPercent(actual),
    `≤ ${max.toFixed(0)}%`,
    status === 'pass'
      ? `${label} is within the ${max}% benchmark.`
      : `${label} exceeds the ${max}% benchmark.`,
  )
}

function ltvCapCriterion(
  id: string,
  label: string,
  actual: number | null,
  max: number,
): CriterionResult {
  if (actual === null) {
    return criterion(id, label, 'not_applicable', '—', `≤ ${max}%`, 'Loan-to-value does not apply.')
  }
  const status: CriterionStatus = actual <= max ? 'pass' : 'fail'
  return criterion(
    id,
    label,
    status,
    formatPercent(actual),
    `≤ ${max}%`,
    status === 'pass' ? `${label} is within the ${max}% cap.` : `${label} exceeds the ${max}% cap.`,
  )
}

function scoreFromCriteria(criteria: CriterionResult[]): number {
  const applicable = criteria.filter((item) => item.status !== 'not_applicable')
  if (applicable.length === 0) {
    return 0
  }
  const points = applicable.reduce((sum, item) => {
    if (item.status === 'pass') {
      return sum + 1
    }
    if (item.status === 'warn') {
      return sum + 0.5
    }
    return sum
  }, 0)
  return Math.round((points / applicable.length) * 100)
}

function fitFromCriteria(criteria: CriterionResult[]): FitStatus {
  const applicable = criteria.filter((item) => item.status !== 'not_applicable')
  if (applicable.length === 0) {
    return 'not_applicable'
  }
  if (applicable.some((item) => item.status === 'fail')) {
    return 'unlikely'
  }
  if (applicable.some((item) => item.status === 'warn')) {
    return 'borderline'
  }
  return 'strong_fit'
}

function aTierLtvMax(context: ScoringContext): { max: number; label: string } {
  const { product, ltvPercent } = context
  if (product.product === 'mortgage' && product.purpose === 'purchase') {
    const insuredPath = (ltvPercent ?? 0) > UNINSURED_MAX_LTV * 100
    if (insuredPath) {
      return { max: INSURED_PURCHASE_MAX_LTV * 100, label: 'Insured purchase LTV' }
    }
    return { max: UNINSURED_MAX_LTV * 100, label: 'Uninsured purchase LTV' }
  }
  if (product.product === 'mortgage') {
    return { max: REFINANCE_MAX_LTV * 100, label: 'Refinance LTV' }
  }
  if (product.product === 'heloc') {
    return { max: 65, label: 'HELOC standalone LTV' }
  }
  return { max: UNINSURED_MAX_LTV * 100, label: 'Secured LTV' }
}

function extraDownPaymentForLtv(propertyValue: number, loanAmount: number, targetLtv: number): number {
  const maxLoan = propertyValue * targetLtv
  return Math.max(0, loanAmount - maxLoan)
}

function monthlyDebtReliefForTds(
  tdsMax: number,
  monthlyHousing: number,
  monthlyDebts: number,
  monthlyIncome: number,
): number {
  if (monthlyIncome <= 0) {
    return monthlyDebts
  }
  const maxDebts = (tdsMax / 100) * monthlyIncome - monthlyHousing
  return Math.max(0, monthlyDebts - Math.max(0, maxDebts))
}

function policyFor(
  context: ScoringContext,
  tier: 'A' | 'B' | 'C',
  provider: LenderCriteriaProvider,
): TierPolicyThresholds {
  return provider.getTierPolicy(context.product.product, tier)
}

function aTierNotes(context: ScoringContext, criteria: CriterionResult[], policy: TierPolicyThresholds): string[] {
  const notes: string[] = [
    'A-tier figures are illustrative prime-lender benchmarks, not a commitment to lend.',
  ]

  if (context.employmentStatus === 'self_employed') {
    notes.push('Self-employed A-tier files are scored on verified NOA income, using the declining-income rule or the 2-year average, rather than stated income.')
  }

  const tds = criteria.find((item) => item.id === 'tds')
  if (tds?.status === 'fail') {
    const relief = monthlyDebtReliefForTds(
      policy.maxTdsPct,
      context.monthlyHousingCosts,
      context.monthlyOtherDebts,
      context.grossMonthlyIncome,
    )
    if (relief > 0) {
      notes.push(`Reducing other monthly debt by about ${formatCad(relief)} would bring TDS to the ${policy.maxTdsPct}% A-tier benchmark, assuming housing costs stay the same.`)
    }
  }

  if (context.product.product === 'mortgage' && context.product.purpose === 'purchase') {
    const ltv = context.ltvPercent ?? 0
    if (ltv > 80) {
      const extra = extraDownPaymentForLtv(context.propertyValue, context.propertyValue - context.downPayment, 0.8)
      notes.push(`An extra ${formatCad(extra)} down payment would bring this purchase to 80% LTV and avoid mortgage default insurance.`)
    }
  }

  if (context.product.product === 'heloc' && context.availableHelocRoom !== null) {
    const shortfall = context.requestedRevolving - context.availableHelocRoom
    if (shortfall > 0) {
      notes.push(`Requested HELOC exceeds illustrative available room by ${formatCad(shortfall)}.`)
    }
  }

  return notes
}

function bTierNotes(context: ScoringContext, criteria: CriterionResult[], policy: TierPolicyThresholds): string[] {
  const notes: string[] = [
    'B-tier / Alt-A pricing usually carries a higher rate and lender or broker fees than prime A-tier.',
  ]

  if (context.employmentStatus === 'self_employed') {
    notes.push('B-tier benchmarks accommodate self-employed stated or bank-statement income when it is higher than verified NOA income.')
  }

  const tds = criteria.find((item) => item.id === 'tds')
  if (tds?.status === 'fail') {
    const relief = monthlyDebtReliefForTds(
      policy.maxTdsPct,
      context.monthlyHousingCosts,
      context.monthlyOtherDebts,
      context.grossMonthlyIncome,
    )
    if (relief > 0) {
      notes.push(`Reducing other monthly debt by about ${formatCad(relief)} would bring TDS to the ${policy.maxTdsPct}% B-tier benchmark.`)
    }
  }

  const bLtvMax = policy.maxLtvPct ?? 80
  const ltv = context.combinedLtvPercent ?? context.ltvPercent
  if (ltv !== null && ltv > bLtvMax && context.propertyValue > 0) {
    const loan = context.product.product === 'mortgage'
      ? context.product.purpose === 'purchase'
        ? context.propertyValue - context.downPayment
        : context.product.requestedAmount
      : (context.combinedLtvPercent ?? 0) / 100 * context.propertyValue
    const extra = extraDownPaymentForLtv(context.propertyValue, loan, 0.8)
    if (extra > 0) {
      notes.push(`About ${formatCad(extra)} more equity or down payment would bring LTV to the ${bLtvMax}% B-tier cap.`)
    }
  }

  return notes
}

function cTierNotes(context: ScoringContext): string[] {
  if (context.product.product === 'line_of_credit' && context.product.security === 'unsecured') {
    return [
      'C-tier private lenders are equity-secured. An unsecured line of credit is marked not applicable for this tier.',
    ]
  }

  return [
    'C-tier private / equity lending is typically short-term, higher-rate, and fee-heavy, and is driven mainly by available equity.',
    'Use C-tier only as a last-resort illustrative comparison, not as a recommended product path.',
  ]
}

function scoreATier(context: ScoringContext, provider: LenderCriteriaProvider): LenderTierResult {
  const policy = policyFor(context, 'A', provider)
  const criteria: CriterionResult[] = [
    creditCriterion(
      context.creditScore,
      policy.minCreditScore,
      policy.warnCreditScore,
      'A-tier',
      context.creditReason,
      context.mortgagePrimaryCreditCaveat ? context.mortgagePrimaryCreditCaveatNote : undefined,
    ),
    ratioCriterion('gds', 'GDS', context.gdsPercent, policy.maxGdsPct ?? 39),
    ratioCriterion('tds', 'TDS', context.tdsPercent, policy.maxTdsPct),
  ]

  const creditFileReasons = context.creditFileReasons ?? []
  if (creditFileReasons.length > 0) {
    criteria.push(
      criterion(
        'credit_file',
        'Credit file',
        'fail',
        creditFileReasons.join(' '),
        'No open collection, R7–R9 rating, past-due amount, or 90-day late in the last 24 months',
        creditFileReasons.join(' '),
      ),
    )
  }

  if (context.product.product === 'heloc') {
    criteria.push(ltvCapCriterion('ltv', 'HELOC standalone LTV', context.ltvPercent, 65))
    criteria.push(ltvCapCriterion('combined_ltv', 'Combined mortgage + HELOC LTV', context.combinedLtvPercent, 80))
    if (context.availableHelocRoom !== null) {
      const status: CriterionStatus = context.requestedRevolving <= context.availableHelocRoom + 1e-6 ? 'pass' : 'fail'
      criteria.push(
        criterion(
          'heloc_room',
          'Available HELOC room',
          status,
          formatCad(context.requestedRevolving),
          `≤ ${formatCad(context.availableHelocRoom)}`,
          status === 'pass'
            ? 'Requested limit is within illustrative 65% / 80% HELOC room.'
            : 'Requested limit exceeds illustrative available HELOC room.',
        ),
      )
    }
  } else if (context.product.product === 'line_of_credit' && context.product.security === 'unsecured') {
    criteria.push(
      criterion('ltv', 'LTV', 'not_applicable', '—', 'Unsecured', 'Unsecured credit is not scored on property LTV.'),
    )
  } else if (context.product.product === 'line_of_credit') {
    criteria.push(ltvCapCriterion('combined_ltv', 'Combined secured LTV', context.combinedLtvPercent, 80))
  } else if (context.product.product === 'mortgage') {
    const ltvRule = aTierLtvMax(context)
    criteria.push(ltvCapCriterion('ltv', ltvRule.label, context.ltvPercent, ltvRule.max))

    if (context.product.purpose === 'purchase') {
      const met = context.minimumDownPaymentMet === true
      criteria.push(
        criterion(
          'min_down',
          'Minimum down payment',
          met ? 'pass' : 'fail',
          formatCad(context.downPayment),
          'Canadian minimum down payment schedule',
          met
            ? 'Down payment meets the illustrative Canadian minimum.'
            : 'Down payment is below the illustrative Canadian minimum.',
        ),
      )

      if ((context.ltvPercent ?? 0) > 80) {
        const insurablePrice = context.purchasePrice < INSURED_PURCHASE_PRICE_CAP
        criteria.push(
          criterion(
            'insurable_price',
            'Insured purchase price cap',
            insurablePrice ? 'pass' : 'fail',
            formatCad(context.purchasePrice),
            `< ${formatCad(INSURED_PURCHASE_PRICE_CAP)}`,
            insurablePrice
              ? 'Purchase price is within the insured-mortgage price cap used here.'
              : 'Purchases of $1,500,000 or more require at least 20% down and are uninsured.',
          ),
        )
        if ((context.amortizationYears ?? 25) > 25) {
          const allowed = context.insuredAmortizationAllowed === true
          criteria.push(
            criterion(
              'insured_amortization',
              'Insured amortization',
              allowed ? 'pass' : 'fail',
              `${context.amortizationYears}-year amortization`,
              '30-year insured only for a first-time buyer or new build',
              allowed
                ? 'A 30-year insured amortization is allowed for a first-time buyer or a new build.'
                : 'A 30-year insured mortgage needs a first-time buyer or a new build. Uninsured 30-year loans stay available with at least 20% down.',
            ),
          )
        }
      }
    }
  }

  if (context.employmentStatus === 'self_employed') {
    const documented = context.selfEmployedDocumented === true
    criteria.push(
      criterion(
        'employment',
        'Income verification',
        documented ? 'pass' : 'warn',
        documented ? 'Self-employed · NOA documented' : 'Self-employed',
        'A-tier expects verified NOA income',
        documented
          ? 'A-tier is scored on verified NOA income using the declining-income or 2-year average rule.'
          : 'Self-employed A-tier files need two years of NOA income before verified income can be scored.',
      ),
    )
  } else {
    criteria.push(
      criterion(
        'employment',
        'Income verification',
        'pass',
        'Salaried',
        'Standard employment income',
        'Salaried income matches the standard A-tier documentation path.',
      ),
    )
  }

  return {
    tier: 'A',
    name: TIER_NAMES.A,
    fit: fitFromCriteria(criteria),
    score: scoreFromCriteria(criteria),
    criteria,
    notes: aTierNotes(context, criteria, policy),
  }
}

function scoreBTier(context: ScoringContext, provider: LenderCriteriaProvider): LenderTierResult {
  const policy = policyFor(context, 'B', provider)
  const criteria: CriterionResult[] = [
    creditCriterion(context.creditScore, policy.minCreditScore, policy.warnCreditScore, 'B-tier', context.creditReason),
    ratioCriterion('gds', 'GDS', context.gdsPercent, policy.maxGdsPct ?? 50),
    ratioCriterion('tds', 'TDS', context.tdsPercent, policy.maxTdsPct),
  ]

  if (context.product.product === 'line_of_credit' && context.product.security === 'unsecured') {
    criteria.push(
      criterion('ltv', 'LTV', 'not_applicable', '—', 'Unsecured', 'Unsecured credit is not scored on property LTV.'),
    )
  } else {
    const ltv = context.product.product === 'mortgage' ? context.ltvPercent : context.combinedLtvPercent
    criteria.push(ltvCapCriterion('ltv', 'LTV', ltv, policy.maxLtvPct ?? 80))
  }

  criteria.push(
    criterion(
      'employment',
      'Income verification',
      'pass',
      context.employmentStatus === 'self_employed' ? 'Self-employed' : 'Salaried',
      'B-tier allows alternative income verification',
      context.employmentStatus === 'self_employed'
        ? 'B-tier benchmarks accommodate stated or bank-statement income, with a higher rate and fee tradeoff.'
        : 'Salaried income is acceptable for B-tier benchmarks.',
    ),
  )

  return {
    tier: 'B',
    name: TIER_NAMES.B,
    fit: fitFromCriteria(criteria),
    score: scoreFromCriteria(criteria),
    criteria,
    notes: bTierNotes(context, criteria, policy),
  }
}

function flexibleCreditCriterion(score: number, warnAt: number, reason?: string | null): CriterionResult {
  const status: CriterionStatus = score >= warnAt ? 'pass' : 'warn'
  return criterion(
    'credit',
    'Credit score',
    status,
    reason ?? String(Math.round(score)),
    `Flexible; caution below ${warnAt}`,
    status === 'pass'
      ? reason ?? 'C-tier private lenders are equity-driven and more flexible on credit.'
      : reason ?? 'Credit is weak even for flexible private benchmarks.',
  )
}

function flexibleRatioCriterion(
  id: 'gds' | 'tds',
  label: string,
  actual: number,
  failAbove: number,
): CriterionResult {
  let status: CriterionStatus = 'pass'
  if (!Number.isFinite(actual) || actual > failAbove) {
    status = 'fail'
  } else if (actual > C_TIER_RATIO_WARN) {
    status = 'warn'
  }

  return criterion(
    id,
    label,
    status,
    formatPercent(actual),
    `Flexible; warn above ${C_TIER_RATIO_WARN}%, fail above ${failAbove}%`,
    status === 'pass'
      ? `${label} is within a flexible private-lender range.`
      : `${label} is stretched even for equity-driven private benchmarks.`,
  )
}

function cTierLtvCriterion(ltv: number | null, passAt: number): CriterionResult {
  const warnAt = passAt === 75 ? C_TIER_LTV_WARN : passAt + 5
  if (ltv === null) {
    return criterion('ltv', 'LTV', 'not_applicable', '—', `≤ ${passAt}% (warn to ${warnAt}%)`, 'LTV does not apply.')
  }

  let status: CriterionStatus = 'fail'
  if (ltv <= passAt) {
    status = 'pass'
  } else if (ltv <= warnAt) {
    status = 'warn'
  }

  return criterion(
    'ltv',
    'LTV',
    status,
    formatPercent(ltv),
    `≤ ${passAt}% pass; ${(passAt + 0.01).toFixed(2)}–${warnAt}% warn`,
    status === 'pass'
      ? `LTV is within the ${passAt}% private-lender equity benchmark.`
      : status === 'warn'
        ? `LTV is in the ${(passAt + 0.01).toFixed(2)}–${warnAt}% private-lender caution band.`
        : `LTV exceeds the ${warnAt}% private-lender caution ceiling used here.`,
  )
}

function scoreCTier(context: ScoringContext, provider: LenderCriteriaProvider): LenderTierResult {
  const policy = policyFor(context, 'C', provider)
  if (context.product.product === 'line_of_credit' && context.product.security === 'unsecured') {
    const criteria: CriterionResult[] = [
      criterion(
        'product',
        'Product eligibility',
        'not_applicable',
        'Unsecured line of credit',
        'C-tier is equity-secured',
        'Private C-tier lenders typically require real-estate security.',
      ),
    ]
    return {
      tier: 'C',
      name: TIER_NAMES.C,
      fit: 'not_applicable',
      score: 0,
      criteria,
      notes: cTierNotes(context),
    }
  }

  const ltv = context.product.product === 'mortgage' ? context.ltvPercent : context.combinedLtvPercent
  const criteria: CriterionResult[] = [
    flexibleCreditCriterion(context.creditScore, policy.warnCreditScore, context.creditReason),
    flexibleRatioCriterion('gds', 'GDS', context.gdsPercent, policy.maxTdsPct),
    flexibleRatioCriterion('tds', 'TDS', context.tdsPercent, policy.maxTdsPct),
    cTierLtvCriterion(ltv, policy.maxLtvPct ?? 75),
  ]

  return {
    tier: 'C',
    name: TIER_NAMES.C,
    fit: fitFromCriteria(criteria),
    score: scoreFromCriteria(criteria),
    criteria,
    notes: cTierNotes(context),
  }
}

export function scoreLenderTiers(
  context: ScoringContext,
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
): LenderTierResult[] {
  const alternative = bTierContext(context)
  return [scoreATier(context, provider), scoreBTier(alternative, provider), scoreCTier(alternative, provider)]
}
