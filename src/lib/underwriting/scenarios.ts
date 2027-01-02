import { buildApprovalConditions, formatApprovalConditionsMarkdown } from './approvalConditions'
import { LOGO_DISCLAIMER } from './institutions'
import { formatCad, formatCadExact, formatPercent, formatRate } from './format'
import { formatPersonalDetailsLines } from './personalDetails'
import { qualifyingIncomeCopy } from './qualifyingIncomeCopy'
import { publicCanadianBenchmarkProvider } from './providers'
import type { LenderCriteriaProvider } from './providers'
import { buildUnderwritingReport } from './report'
import type {
  FitStatus,
  LenderTierId,
  ProductRequest,
  UnderwritingInput,
  UnderwritingReport,
} from './types'

export const SAVED_SCENARIOS_STORAGE_KEY = 'underwriter-in-your-pocket.saved-scenarios.v1'
export const MAX_SAVED_SCENARIOS = 4
export const BROKER_SUMMARY_DISCLAIMER =
  'Illustrative Canadian benchmark pre-qualification estimate only. Not a lender pre-approval, credit pull, or licensed mortgage-broker, legal, or tax advice.'

export type SavedScenario = {
  id: string
  name: string
  savedAt: string
  input: UnderwritingInput
}

export type CreateSavedScenarioOptions = {
  id?: string
  savedAt?: string
}

export type ScenarioStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

export type ScenarioTierSnapshot = {
  tier: LenderTierId
  fit: FitStatus
  score: number
  maxBorrowingAmount: number | null
  borrowingApplicable: boolean
}

export type ScenarioMetricSnapshot = {
  productLabel: string
  aTierAnnualIncome: number
  bTierAnnualIncome: number
  coSignerEnabled: boolean
  coSignerIncome: number
  contractRate: number
  qualifyingRate: number
  monthlyPayment: number
  gdsPercent: number
  tdsPercent: number
  ltvPercent: number | null
  ptiPercent: number | null
  cashToClose: number | null
  tiers: ScenarioTierSnapshot[]
}

export type ScenarioMetricDeltas = {
  aTierAnnualIncome: number
  bTierAnnualIncome: number
  contractRate: number
  qualifyingRate: number
  monthlyPayment: number
  gdsPercent: number
  tdsPercent: number
  ltvPercent: number | null
  ptiPercent: number | null
  cashToClose: number | null
  tierScores: Record<LenderTierId, number>
  maxBorrowing: Record<LenderTierId, number | null>
}

export type ScenarioComparisonEntry = {
  id: string
  name: string
  savedAt: string
  input: UnderwritingInput
  report: UnderwritingReport
  metrics: ScenarioMetricSnapshot
  isBaseline: boolean
  deltas: ScenarioMetricDeltas | null
}

export type ScenarioComparison = {
  baselineId: string | null
  entries: ScenarioComparisonEntry[]
}

const FIT_LABEL: Record<FitStatus, string> = {
  strong_fit: 'Strong fit',
  borderline: 'Borderline',
  unlikely: 'Unlikely',
  not_applicable: 'Not applicable',
}

export function cloneUnderwritingInput(input: UnderwritingInput): UnderwritingInput {
  return structuredClone(input)
}

export function productLabel(product: ProductRequest): string {
  if (product.product === 'mortgage') {
    return product.purpose === 'purchase' ? 'Mortgage · Purchase' : 'Mortgage · Refinance'
  }
  if (product.product === 'heloc') {
    return 'HELOC'
  }
  if (product.product === 'line_of_credit') {
    return product.security === 'secured' ? 'Secured line of credit' : 'Unsecured line of credit'
  }
  if (product.product === 'unsecured_loan') {
    return 'Unsecured personal loan'
  }
  if (product.product === 'student_loc') {
    return 'Student line of credit'
  }
  return 'Vehicle loan'
}

export function defaultScenarioName(input: UnderwritingInput, presetName?: string | null): string {
  const base = presetName?.trim() || productLabel(input.product)
  return input.borrower.coSigner.enabled ? `${base} + co-signer` : base
}

function nextScenarioId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `scenario-${Date.now()}`
}

export function createSavedScenario(
  name: string,
  input: UnderwritingInput,
  options: CreateSavedScenarioOptions = {},
): SavedScenario {
  const trimmed = name.trim()
  return {
    id: options.id ?? nextScenarioId(),
    name: trimmed || defaultScenarioName(input),
    savedAt: options.savedAt ?? new Date().toISOString(),
    input: cloneUnderwritingInput(input),
  }
}

function nullableDelta(current: number | null, baseline: number | null): number | null {
  if (current === null || baseline === null) {
    return null
  }
  return current - baseline
}

function cashToClose(report: UnderwritingReport): number | null {
  return report.closingCosts.applicable ? report.closingCosts.totalCashToClose : null
}

export function scenarioMetrics(report: UnderwritingReport): ScenarioMetricSnapshot {
  return {
    productLabel: productLabel(report.input.product),
    aTierAnnualIncome: report.incomeBreakdown.aTierAnnualIncome,
    bTierAnnualIncome: report.incomeBreakdown.bTierAnnualIncome,
    coSignerEnabled: report.input.borrower.coSigner.enabled,
    coSignerIncome: report.incomeBreakdown.coSignerIncome,
    contractRate: report.stressTest.contractAnnualRate,
    qualifyingRate: report.stressTest.qualifyingAnnualRate,
    monthlyPayment: report.stressTest.contractMonthlyPayment,
    gdsPercent: report.ratios.gdsPercent,
    tdsPercent: report.ratios.tdsPercent,
    ltvPercent: report.equity.combinedLtvPercent ?? report.equity.ltvPercent,
    ptiPercent: report.consumerCredit?.ptiPercent ?? null,
    cashToClose: cashToClose(report),
    tiers: (['A', 'B', 'C'] as const).map((tier) => {
      const scored = report.tiers.find((item) => item.tier === tier)
      const power = report.borrowingPower.find((item) => item.tier === tier)
      return {
        tier,
        fit: scored?.fit ?? 'not_applicable',
        score: scored?.score ?? 0,
        maxBorrowingAmount: power?.applicable ? power.maxBorrowingAmount : null,
        borrowingApplicable: power?.applicable ?? false,
      }
    }),
  }
}

function metricDeltas(current: ScenarioMetricSnapshot, baseline: ScenarioMetricSnapshot): ScenarioMetricDeltas {
  const tierScores = { A: 0, B: 0, C: 0 }
  const maxBorrowing: Record<LenderTierId, number | null> = { A: null, B: null, C: null }
  for (const tier of ['A', 'B', 'C'] as const) {
    const currentTier = current.tiers.find((item) => item.tier === tier)
    const baselineTier = baseline.tiers.find((item) => item.tier === tier)
    tierScores[tier] = (currentTier?.score ?? 0) - (baselineTier?.score ?? 0)
    maxBorrowing[tier] = nullableDelta(
      currentTier?.maxBorrowingAmount ?? null,
      baselineTier?.maxBorrowingAmount ?? null,
    )
  }

  return {
    aTierAnnualIncome: current.aTierAnnualIncome - baseline.aTierAnnualIncome,
    bTierAnnualIncome: current.bTierAnnualIncome - baseline.bTierAnnualIncome,
    contractRate: current.contractRate - baseline.contractRate,
    qualifyingRate: current.qualifyingRate - baseline.qualifyingRate,
    monthlyPayment: current.monthlyPayment - baseline.monthlyPayment,
    gdsPercent: current.gdsPercent - baseline.gdsPercent,
    tdsPercent: current.tdsPercent - baseline.tdsPercent,
    ltvPercent: nullableDelta(current.ltvPercent, baseline.ltvPercent),
    ptiPercent: nullableDelta(current.ptiPercent, baseline.ptiPercent),
    cashToClose: nullableDelta(current.cashToClose, baseline.cashToClose),
    tierScores,
    maxBorrowing,
  }
}

export function compareScenarios(
  scenarios: SavedScenario[],
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
): ScenarioComparison {
  const entries = scenarios.map((scenario, index) => {
    const input = cloneUnderwritingInput(scenario.input)
    const report = buildUnderwritingReport(input, provider)
    return {
      id: scenario.id,
      name: scenario.name,
      savedAt: scenario.savedAt,
      input,
      report,
      metrics: scenarioMetrics(report),
      isBaseline: index === 0,
      deltas: null as ScenarioMetricDeltas | null,
    }
  })

  const baseline = entries[0]
  if (!baseline) {
    return { baselineId: null, entries: [] }
  }

  return {
    baselineId: baseline.id,
    entries: entries.map((entry, index) =>
      index === 0 ? entry : { ...entry, deltas: metricDeltas(entry.metrics, baseline.metrics) },
    ),
  }
}

export function formatSignedCad(amount: number): string {
  if (!Number.isFinite(amount) || Math.abs(amount) < 0.5) {
    return formatCad(0)
  }
  const formatted = formatCad(Math.abs(amount))
  return amount > 0 ? `+${formatted}` : `-${formatted}`
}

export function formatSignedCadExact(amount: number): string {
  if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) {
    return formatCadExact(0)
  }
  const formatted = formatCadExact(Math.abs(amount))
  return amount > 0 ? `+${formatted}` : `-${formatted}`
}

export function formatSignedPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value) || Math.abs(value) < 0.5 * 10 ** -digits) {
    return formatPercent(0, digits)
  }
  const formatted = formatPercent(Math.abs(value), digits)
  return value > 0 ? `+${formatted}` : `-${formatted}`
}

export function formatSignedRate(decimalDelta: number): string {
  return formatSignedPercent(decimalDelta * 100, 2)
}

export function formatGeneratedAt(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return iso
  }
  return `${new Intl.DateTimeFormat('en-CA', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date)} UTC`
}

function moneyOrDash(amount: number | null): string {
  return amount === null ? '—' : formatCadExact(amount)
}

function percentOrDash(value: number | null): string {
  return value === null ? '—' : formatPercent(value)
}

function ltvOrPti(metrics: ScenarioMetricSnapshot): string {
  const parts: string[] = []
  if (metrics.ltvPercent !== null) {
    parts.push(`LTV ${formatPercent(metrics.ltvPercent)}`)
  }
  if (metrics.ptiPercent !== null) {
    parts.push(`PTI ${formatPercent(metrics.ptiPercent)}`)
  }
  return parts.length > 0 ? parts.join(' · ') : '—'
}

function employmentLabel(input: UnderwritingInput): string {
  return input.borrower.employmentStatus === 'self_employed' ? 'Self-employed' : 'Salaried'
}

export function formatBrokerSummaryText(
  name: string,
  input: UnderwritingInput,
  report: UnderwritingReport,
  generatedAt = new Date().toISOString(),
  checkedConditionIds: readonly string[] = [],
): string {
  const metrics = scenarioMetrics(report)
  const lines: string[] = [
    '# Ratio — Your Underwriter in Your Pocket — Pre-Qualification Summary',
    '',
    `Scenario: ${name.trim() || defaultScenarioName(input)}`,
    `Generated: ${formatGeneratedAt(generatedAt)}`,
    `Product: ${metrics.productLabel}`,
  ]

  const personalLines = formatPersonalDetailsLines(input.personal)
  if (personalLines.length > 0) {
    lines.push('', '## Personal details')
    for (const line of personalLines) {
      lines.push(`${line.label}: ${line.value}`)
    }
  }

  lines.push(
    '',
    '## Borrower profile',
    `Employment: ${employmentLabel(input)}`,
    `Primary credit score: ${Math.round(input.borrower.creditScore)}`,
    `Effective credit score: ${Math.round(report.incomeBreakdown.effectiveCreditScore)}`,
    `Monthly debt obligations: ${formatCadExact(input.borrower.monthlyOtherDebts)}`,
    ...(report.debtPayout.items.length > 0
      ? [
          `Debts being paid out: ${formatCadExact(report.debtPayout.totalPayoutBalance)}`,
          `Debt share before payout: ${formatPercent(report.debtPayout.before.tdsPercent)}`,
          `Debt share after payout: ${formatPercent(report.debtPayout.after.tdsPercent)}`,
        ]
      : []),
    ...(report.collateral.applicable
      ? [
          `Collateral value: ${formatCad(report.collateral.totalValue)}`,
          `Collateral liens still owing: ${formatCad(report.collateral.totalLiens)}`,
          `Collateral net equity: ${formatCad(report.collateral.netEquity)}`,
        ]
      : []),
    `Qualifying income used in the ratios: ${formatCad(report.ratios.grossMonthlyIncome * 12)}`,
    ...(qualifyingIncomeCopy(report).breakdown
      ? [`Income sources: ${qualifyingIncomeCopy(report).breakdown}`]
      : []),
    ...(qualifyingIncomeCopy(report).bTierNote ? [qualifyingIncomeCopy(report).bTierNote!] : []),
    `A-tier employment income: ${formatCad(report.incomeBreakdown.aTierAnnualIncome)}`,
    `B-tier employment income: ${formatCad(report.incomeBreakdown.bTierAnnualIncome)}`,
  )

  if (input.borrower.employmentStatus === 'salaried') {
    lines.push(`Salaried primary income: ${formatCad(input.borrower.primaryGrossAnnualIncome)}`)
  } else if (report.incomeBreakdown.selfEmployed) {
    const selfEmployed = report.incomeBreakdown.selfEmployed
    lines.push(`NOA year 1: ${formatCad(input.selfEmployed.noaYear1Net)}`)
    lines.push(`NOA year 2: ${formatCad(input.selfEmployed.noaYear2Net)}`)
    lines.push(`NOA base income: ${formatCad(selfEmployed.baseNoaIncome)}`)
    lines.push(`CCA add-back: ${formatCad(selfEmployed.ccaAddBack)}`)
    lines.push(`Business-use-of-home add-back: ${formatCad(selfEmployed.businessUseOfHomeAddBack)}`)
    lines.push(`15% sole-prop gross-up: ${formatCad(selfEmployed.solePropGrossUp)}`)
    lines.push(`B-tier stated income: ${formatCad(selfEmployed.bTierStatedIncome)}`)
  }

  lines.push(`Co-borrower income: ${formatCad(input.borrower.coBorrowerGrossAnnualIncome)}`)

  if (input.borrower.coSigner.enabled) {
    lines.push('Co-signer: enabled')
    lines.push(`Co-signer income: ${formatCad(input.borrower.coSigner.annualIncome)}`)
    lines.push(`Co-signer credit score: ${Math.round(input.borrower.coSigner.creditScore)}`)
    lines.push(`Co-signer monthly housing cost: ${formatCadExact(input.borrower.coSigner.monthlyHousingCost)}`)
    lines.push(`Co-signer monthly debt obligations: ${formatCadExact(input.borrower.coSigner.monthlyDebtObligations)}`)
  } else {
    lines.push('Co-signer: none')
  }

  if (input.rentalProperties.length > 0) {
    lines.push(
      `Rental portfolio: ${input.rentalProperties.length} propert${input.rentalProperties.length === 1 ? 'y' : 'ies'} · ${
        input.rentalIncomeMethod === 'add_back_50' ? '50% add-back' : '80% rental offset'
      }`,
    )
    lines.push(`Rental income add / month: ${formatCadExact(report.incomeBreakdown.rentalMonthlyIncomeAdd)}`)
    lines.push(`Rental TDS debt add / month: ${formatCadExact(report.incomeBreakdown.rentalMonthlyDebtAdd)}`)
    for (const property of report.rentalPortfolio.properties) {
      lines.push(
        `- ${property.label}: rent impact ${formatCadExact(property.monthlyIncomeAdd)} income / ${formatCadExact(property.monthlyDebtAdd)} TDS`,
      )
    }
  }

  lines.push(
    '',
    '## Product terms and ratios',
    `Example rate: ${formatRate(metrics.contractRate)}`,
    `Qualifying rate: ${formatRate(metrics.qualifyingRate)}`,
    `Loan amount: ${formatCad(report.equity.loanAmount)}`,
    `Monthly payment: ${formatCadExact(metrics.monthlyPayment)}`,
    `GDS: ${formatPercent(metrics.gdsPercent)}`,
    `TDS: ${formatPercent(metrics.tdsPercent)}`,
    `LTV / PTI: ${ltvOrPti(metrics)}`,
  )

  if (report.closingCosts.applicable) {
    lines.push(`Closing costs: ${formatCadExact(report.closingCosts.totalClosingCosts)}`)
    lines.push(`Cash to close: ${formatCadExact(report.closingCosts.totalCashToClose)}`)
  } else {
    lines.push(`Closing costs: ${report.closingCosts.note}`)
  }

  lines.push('', '## A / B / C lender tier assessment')
  for (const tier of report.tiers) {
    const power = report.borrowingPower.find((item) => item.tier === tier.tier)
    lines.push(`${tier.tier}-tier: ${FIT_LABEL[tier.fit]} · score ${tier.score}`)
    if (power?.applicable) {
      lines.push(
        `  Max borrowing power: ${formatCad(power.maxBorrowingAmount)} · binding constraint ${power.bindingConstraint}`,
      )
    } else {
      lines.push(`  Max borrowing power: not applicable`)
    }
    for (const criterion of tier.criteria) {
      lines.push(`  - ${criterion.label}: ${criterion.status} · ${criterion.actual} · ${criterion.threshold}`)
    }
  }

  lines.push(
    '',
    formatApprovalConditionsMarkdown(buildApprovalConditions(input, report), checkedConditionIds),
    '',
    LOGO_DISCLAIMER,
    '',
    BROKER_SUMMARY_DISCLAIMER,
  )
  return lines.join('\n')
}

export function serializeScenarioExport(
  current: UnderwritingInput,
  saved: SavedScenario[],
  generatedAt = new Date().toISOString(),
): string {
  return JSON.stringify(
    {
      version: 1,
      generatedAt,
      current: cloneUnderwritingInput(current),
      saved: saved.map((scenario) => ({
        ...scenario,
        input: cloneUnderwritingInput(scenario.input),
      })),
    },
    null,
    2,
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isUnderwritingInput(value: unknown): value is UnderwritingInput {
  if (!isRecord(value) || !isRecord(value.borrower) || !isRecord(value.product) || !isRecord(value.property)) {
    return false
  }
  if (!isRecord(value.borrower.coSigner) || typeof value.borrower.coSigner.enabled !== 'boolean') {
    return false
  }
  if (typeof value.product.product !== 'string') {
    return false
  }
  return Array.isArray(value.rentalProperties) && isRecord(value.selfEmployed) && isRecord(value.closingCosts)
}

function isSavedScenario(value: unknown): value is SavedScenario {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.savedAt === 'string' &&
    isUnderwritingInput(value.input)
  )
}

export function parseSavedScenarios(raw: string | null): SavedScenario[] {
  if (!raw) {
    return []
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    const list = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && parsed.version === 1 && Array.isArray(parsed.scenarios)
        ? parsed.scenarios
        : null
    if (!list) {
      return []
    }
    return list.filter(isSavedScenario).slice(0, MAX_SAVED_SCENARIOS).map((scenario) => ({
      id: scenario.id,
      name: scenario.name,
      savedAt: scenario.savedAt,
      input: cloneUnderwritingInput(scenario.input),
    }))
  } catch {
    return []
  }
}

function resolveStorage(storage?: ScenarioStorage | null): ScenarioStorage | null {
  if (storage === null) {
    return null
  }
  if (storage) {
    return storage
  }
  try {
    if (typeof globalThis.localStorage === 'undefined') {
      return null
    }
    return globalThis.localStorage
  } catch {
    return null
  }
}

export function loadSavedScenarios(storage?: ScenarioStorage | null): SavedScenario[] {
  const resolved = resolveStorage(storage)
  if (!resolved) {
    return []
  }
  try {
    return parseSavedScenarios(resolved.getItem(SAVED_SCENARIOS_STORAGE_KEY))
  } catch {
    return []
  }
}

export function clearSavedScenarios(storage?: ScenarioStorage | null): boolean {
  const resolved = resolveStorage(storage)
  if (!resolved) {
    return false
  }
  try {
    if (resolved.removeItem) {
      resolved.removeItem(SAVED_SCENARIOS_STORAGE_KEY)
    } else {
      resolved.setItem(SAVED_SCENARIOS_STORAGE_KEY, JSON.stringify({ version: 1, scenarios: [] }))
    }
    return true
  } catch {
    return false
  }
}

export function persistSavedScenarios(scenarios: SavedScenario[], storage?: ScenarioStorage | null): boolean {
  const resolved = resolveStorage(storage)
  if (!resolved) {
    return false
  }
  try {
    resolved.setItem(
      SAVED_SCENARIOS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        scenarios: scenarios.slice(0, MAX_SAVED_SCENARIOS).map((scenario) => ({
          id: scenario.id,
          name: scenario.name,
          savedAt: scenario.savedAt,
          input: cloneUnderwritingInput(scenario.input),
        })),
      }),
    )
    return true
  } catch {
    return false
  }
}

export function comparisonCashToCloseLabel(amount: number | null): string {
  return moneyOrDash(amount)
}

export function comparisonPercentLabel(amount: number | null): string {
  return percentOrDash(amount)
}
