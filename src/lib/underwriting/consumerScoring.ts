import {
  STUDENT_LOC_LOW_INCOME_ANNUAL,
  VEHICLE_A_MAX_AGE,
  VEHICLE_B_MAX_AGE,
  VEHICLE_C_MAX_AGE,
} from './constants'
import { publicCanadianBenchmarkProvider } from './providers'
import type { LenderCriteriaProvider } from './providers'
import { formatCad, formatPercent } from './format'
import type {
  CriterionResult,
  CriterionStatus,
  FitStatus,
  LenderTierId,
  LenderTierResult,
  ProductRequest,
} from './types'

export type ConsumerScoringContext = {
  product: ProductRequest
  effectiveCreditScore: number
  coSignerEnabled: boolean
  creditReason: string | null
  tdsPercent: number
  bTierTdsPercent: number
  ptiPercent: number | null
  bTierPtiPercent: number | null
  loanAmount: number
  vehicleLtvPercent: number | null
  vehicleAgeYears: number | null
  standaloneAnnualIncome: number
  programCap: number | null
  creditFileReasons?: string[]
}

const TIER_NAMES: Record<LenderTierId, string> = {
  A: 'A-Tier · Prime banks and credit unions',
  B: 'B-Tier · Near-prime and alternative lenders',
  C: 'C-Tier · Subprime installment lenders',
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
): CriterionResult {
  let status: CriterionStatus = 'fail'
  if (score >= passAt) {
    status = 'pass'
  } else if (score >= warnAt) {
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
    reason ? `${reason}. ${base}` : base,
  )
}

function tdsCriterion(actual: number, max: number): CriterionResult {
  const status: CriterionStatus = Number.isFinite(actual) && actual <= max ? 'pass' : 'fail'
  return criterion(
    'tds',
    'TDS',
    status,
    formatPercent(actual),
    `≤ ${max}%`,
    status === 'pass' ? `TDS is within the ${max}% benchmark.` : `TDS exceeds the ${max}% benchmark.`,
  )
}

function capCriterion(amount: number, cap: number, label: string): CriterionResult {
  const status: CriterionStatus = amount <= cap ? 'pass' : 'fail'
  return criterion(
    'loan_cap',
    label,
    status,
    formatCad(amount),
    `≤ ${formatCad(cap)}`,
    status === 'pass' ? `${label} is within the illustrative cap.` : `${label} exceeds the illustrative cap.`,
  )
}

function ptiCriterion(actual: number | null, max: number): CriterionResult {
  if (actual === null || !Number.isFinite(actual)) {
    return criterion('pti', 'Payment-to-income', 'fail', '—', `≤ ${max}%`, 'Payment-to-income needs gross monthly income.')
  }
  const status: CriterionStatus = actual <= max ? 'pass' : 'fail'
  return criterion(
    'pti',
    'Payment-to-income',
    status,
    formatPercent(actual),
    `≤ ${max}%`,
    status === 'pass' ? 'Vehicle payment-to-income is within the benchmark.' : 'Vehicle payment-to-income exceeds the benchmark.',
  )
}

function ltvCriterion(actual: number | null, max: number): CriterionResult {
  if (actual === null) {
    return criterion('ltv', 'Vehicle LTV', 'fail', '—', `≤ ${max}%`, 'Vehicle price must be greater than zero.')
  }
  const status: CriterionStatus = actual <= max ? 'pass' : 'fail'
  return criterion(
    'ltv',
    'Vehicle LTV',
    status,
    formatPercent(actual),
    `≤ ${max}%`,
    status === 'pass' ? 'Vehicle LTV is within the benchmark.' : 'Vehicle LTV exceeds the benchmark.',
  )
}

function ageCriterion(age: number | null, max: number): CriterionResult {
  const years = age ?? 0
  const status: CriterionStatus = years <= max ? 'pass' : 'fail'
  return criterion(
    'vehicle_age',
    'Vehicle age',
    status,
    `${years} years`,
    `≤ ${max} years`,
    status === 'pass' ? 'Vehicle age is within the benchmark.' : 'Vehicle age exceeds the benchmark.',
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

function result(tier: LenderTierId, criteria: CriterionResult[], notes: string[]): LenderTierResult {
  return {
    tier,
    name: TIER_NAMES[tier],
    fit: fitFromCriteria(criteria),
    score: scoreFromCriteria(criteria),
    criteria,
    notes,
  }
}

function studentCoSignerCriterion(context: ConsumerScoringContext, tier: 'A' | 'B'): CriterionResult {
  const product = context.product
  if (product.product !== 'student_loc') {
    return criterion('co_signer', 'Co-signer', 'not_applicable', '—', 'Student LOC', 'Co-signer rules apply to student lines of credit.')
  }
  const needsCoSigner =
    product.programType === 'undergraduate' &&
    !context.coSignerEnabled &&
    context.standaloneAnnualIncome < STUDENT_LOC_LOW_INCOME_ANNUAL
  if (needsCoSigner) {
    return criterion(
      'co_signer',
      'Co-signer',
      tier === 'A' ? 'fail' : 'warn',
      'No co-signer',
      'Undergraduate files with low standalone income need a co-signer',
      'Standalone qualifying income is below the illustrative undergraduate co-signer threshold.',
    )
  }
  return criterion(
    'co_signer',
    'Co-signer',
    'pass',
    context.coSignerEnabled ? 'Co-signed' : 'Standalone',
    'Illustrative co-signed student LOC benchmark',
    context.coSignerEnabled
      ? 'Co-signer income and credit are included in this illustrative student LOC benchmark.'
      : 'Standalone income and credit meet the illustrative student LOC benchmark.',
  )
}

function scoreUnsecuredLoan(
  context: ConsumerScoringContext,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): LenderTierResult {
  const policy = provider.getTierPolicy('unsecured_loan', tier)
  if (tier === 'A') {
    const criteria = [
      creditCriterion(context.effectiveCreditScore, policy.minCreditScore, policy.warnCreditScore, 'A-tier', context.creditReason),
      tdsCriterion(context.tdsPercent, policy.maxTdsPct),
      capCriterion(context.loanAmount, policy.maxLoanCap ?? 75_000, 'Loan amount'),
    ]
    return result(tier, criteria, [
      `A-tier unsecured personal loans use an illustrative $${(policy.maxLoanCap ?? 75_000).toLocaleString('en-CA')} cap and a ${policy.maxTdsPct}% TDS benchmark.`,
    ])
  }
  if (tier === 'B') {
    const criteria = [
      creditCriterion(context.effectiveCreditScore, policy.minCreditScore, policy.warnCreditScore, 'B-tier', context.creditReason),
      tdsCriterion(context.bTierTdsPercent, policy.maxTdsPct),
      capCriterion(context.loanAmount, policy.maxLoanCap ?? 50_000, 'Loan amount'),
    ]
    return result(tier, criteria, [
      'B-tier near-prime installment lenders usually charge a higher rate than prime banks, with an illustrative $50,000 cap.',
    ])
  }
  const creditStatus: CriterionStatus = context.effectiveCreditScore >= policy.minCreditScore ? 'pass' : 'warn'
  const criteria = [
    criterion(
      'credit',
      'Credit score',
      creditStatus,
      context.creditReason ?? String(Math.round(context.effectiveCreditScore)),
      `Pass ≥ ${policy.minCreditScore}; warn below ${policy.minCreditScore}`,
      creditStatus === 'pass'
        ? 'Credit score meets the subprime installment benchmark.'
        : `Credit score is below the ${policy.minCreditScore} subprime caution mark.`,
    ),
    tdsCriterion(context.bTierTdsPercent, policy.maxTdsPct),
    capCriterion(context.loanAmount, policy.maxLoanCap ?? 20_000, 'Loan amount'),
  ]
  return result(tier, criteria, [
    'C-tier subprime installment loans carry a higher APR and cost of borrowing, with an illustrative $20,000 cap.',
  ])
}

function scoreStudentLoc(
  context: ConsumerScoringContext,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): LenderTierResult {
  const product = context.product
  if (product.product !== 'student_loc') {
    return result(tier, [], ['Student line of credit scoring requires a student LOC request.'])
  }
  if (tier === 'C') {
    return {
      tier: 'C',
      name: 'C-Tier · Private / equity',
      fit: 'not_applicable',
      score: 0,
      criteria: [
        criterion(
          'product',
          'Product eligibility',
          'not_applicable',
          'Student line of credit',
          'C-tier does not offer unsecured student lines',
          'Private equity C-lenders do not offer unsecured student lines of credit. Government student aid such as OSAP or CSLP is separate.',
        ),
      ],
      notes: [
        'C-tier is not applicable. Private equity lenders do not offer unsecured student lines of credit, and government student aid is a separate program.',
      ],
    }
  }

  const creditScore = context.effectiveCreditScore
  const policy = provider.getTierPolicy('student_loc', tier)
  const criteria =
    tier === 'A'
      ? [
          creditCriterion(creditScore, policy.minCreditScore, policy.warnCreditScore, 'A-tier', context.creditReason),
          tdsCriterion(context.tdsPercent, policy.maxTdsPct),
          capCriterion(context.loanAmount, context.programCap ?? 0, 'Program limit'),
          studentCoSignerCriterion(context, 'A'),
        ]
      : [
          creditCriterion(creditScore, policy.minCreditScore, policy.warnCreditScore, 'B-tier', context.creditReason),
          tdsCriterion(context.bTierTdsPercent, policy.maxTdsPct),
          capCriterion(context.loanAmount, context.programCap ?? 0, 'Program limit'),
          studentCoSignerCriterion(context, 'B'),
        ]

  const notes = [
    'Student LOC TDS uses the 3% of limit qualifying payment. The in-school interest-only payment is informational cash flow.',
  ]
  if (context.coSignerEnabled) {
    notes.push('Co-signer income, liabilities, and the higher of borrower or co-signer credit are included.')
  }
  if (product.programType === 'professional' && tier === 'A') {
    notes.push('Professional programs such as medicine, dentistry, law, and MBA use the $250,000 illustrative cap. Some lenders apply program-specific TDS treatment.')
  }
  return result(tier, criteria, notes)
}

function scoreVehicle(
  context: ConsumerScoringContext,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): LenderTierResult {
  const policy = provider.getTierPolicy('vehicle_loan', tier)
  if (tier === 'A') {
    const criteria = [
      creditCriterion(context.effectiveCreditScore, policy.minCreditScore, policy.warnCreditScore, 'A-tier', context.creditReason),
      tdsCriterion(context.tdsPercent, policy.maxTdsPct),
      ptiCriterion(context.ptiPercent, policy.maxPtiPct ?? 15),
      ltvCriterion(context.vehicleLtvPercent, policy.maxLtvPct ?? 110),
      ageCriterion(context.vehicleAgeYears, VEHICLE_A_MAX_AGE),
    ]
    return result(tier, criteria, ['A-tier auto financing uses prime bank or captive OEM benchmarks.'])
  }
  if (tier === 'B') {
    const criteria = [
      creditCriterion(context.effectiveCreditScore, policy.minCreditScore, policy.warnCreditScore, 'B-tier', context.creditReason),
      tdsCriterion(context.bTierTdsPercent, policy.maxTdsPct),
      ptiCriterion(context.bTierPtiPercent, policy.maxPtiPct ?? 20),
      ltvCriterion(context.vehicleLtvPercent, policy.maxLtvPct ?? 125),
      ageCriterion(context.vehicleAgeYears, VEHICLE_B_MAX_AGE),
    ]
    return result(tier, criteria, ['B-tier near-prime auto lenders allow higher PTI, LTV, and vehicle age than prime captives.'])
  }
  const creditStatus: CriterionStatus = context.effectiveCreditScore >= policy.warnCreditScore ? 'pass' : 'warn'
  const criteria = [
    criterion(
      'credit',
      'Credit score',
      creditStatus,
      context.creditReason ?? String(Math.round(context.effectiveCreditScore)),
      `Flexible; caution below ${policy.warnCreditScore}`,
      creditStatus === 'pass'
        ? 'Credit is acceptable for flexible subprime auto benchmarks.'
        : `Credit is below the ${policy.warnCreditScore} subprime auto caution mark.`,
    ),
    tdsCriterion(context.bTierTdsPercent, policy.maxTdsPct),
    ptiCriterion(context.bTierPtiPercent, policy.maxPtiPct ?? 25),
    ltvCriterion(context.vehicleLtvPercent, policy.maxLtvPct ?? 130),
    ageCriterion(context.vehicleAgeYears, VEHICLE_C_MAX_AGE),
  ]
  return result(tier, criteria, [
    'C-tier subprime auto financing usually carries a higher APR and expects a larger down payment.',
  ])
}

function withCreditFileGuard(tier: LenderTierResult, reasons: string[] | undefined): LenderTierResult {
  if (tier.tier !== 'A' || !reasons || reasons.length === 0) {
    return tier
  }
  const criteria = [
    ...tier.criteria,
    criterion(
      'credit_file',
      'Credit file',
      'fail',
      reasons.join(' '),
      'No open collection, R7–R9 rating, past-due amount, or 90-day late in the last 24 months',
      reasons.join(' '),
    ),
  ]
  return { ...tier, criteria, fit: fitFromCriteria(criteria), score: scoreFromCriteria(criteria) }
}

export function scoreConsumerTiers(
  context: ConsumerScoringContext,
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
): LenderTierResult[] {
  const scored =
    context.product.product === 'unsecured_loan'
      ? [
          scoreUnsecuredLoan(context, 'A', provider),
          scoreUnsecuredLoan(context, 'B', provider),
          scoreUnsecuredLoan(context, 'C', provider),
        ]
      : context.product.product === 'student_loc'
        ? [
            scoreStudentLoc(context, 'A', provider),
            scoreStudentLoc(context, 'B', provider),
            scoreStudentLoc(context, 'C', provider),
          ]
        : [
            scoreVehicle(context, 'A', provider),
            scoreVehicle(context, 'B', provider),
            scoreVehicle(context, 'C', provider),
          ]
  return scored.map((tier) => withCreditFileGuard(tier, context.creditFileReasons))
}
