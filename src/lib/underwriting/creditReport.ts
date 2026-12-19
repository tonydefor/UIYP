import { cloneUnderwritingInput } from './scenarios'
import type { CreditBureauId } from './providers/creditBureau'
import type { UnderwritingInput } from './types'

export const CREDIT_SAMPLE_DATA_LABEL = 'Illustrative Sample Data (local only, no live credit pull)'
export const REVOLVING_PAYMENT_RATE = 0.03

export type CreditTradelineType =
  | 'credit_card'
  | 'line_of_credit'
  | 'auto_loan'
  | 'student_loan'
  | 'personal_loan'
  | 'mortgage'
  | 'other'

export type CreditTradelineStatus =
  | 'current'
  | 'late_30'
  | 'late_60'
  | 'late_90_plus'
  | 'collection'
  | 'consumer_proposal'
  | 'bankruptcy'

export type CreditTradeline = {
  id: string
  lender: string
  type: CreditTradelineType
  balance: number
  creditLimit?: number
  monthlyPayment: number
  paymentEstimated: boolean
  status: CreditTradelineStatus
  selectedByDefault: boolean
}

export type ParsedCreditReport = {
  bureau: CreditBureauId
  reportDate: string
  creditScore: number
  tradelines: CreditTradeline[]
  totalRevolvingBalance: number
  totalRevolvingLimit: number
  revolvingUtilizationPct: number
  totalSelectedMonthlyDebt: number
  derogatoryFlags: string[]
  warnings: string[]
}

export type SampleCreditReport = {
  id: 'equifax_prime' | 'transunion_near_prime'
  name: string
  label: typeof CREDIT_SAMPLE_DATA_LABEL
  rawText: string
}

export type CreditApplyTarget = 'borrower' | 'co_signer'

type RawTradeline = {
  lender?: unknown
  type?: unknown
  balance?: unknown
  creditLimit?: unknown
  monthlyPayment?: unknown
  status?: unknown
}

const TRADELINE_TYPES: CreditTradelineType[] = [
  'credit_card',
  'line_of_credit',
  'auto_loan',
  'student_loan',
  'personal_loan',
  'mortgage',
  'other',
]

const TRADELINE_STATUSES: CreditTradelineStatus[] = [
  'current',
  'late_30',
  'late_60',
  'late_90_plus',
  'collection',
  'consumer_proposal',
  'bankruptcy',
]

export const SAMPLE_CREDIT_REPORTS: SampleCreditReport[] = [
  {
    id: 'equifax_prime',
    name: 'Sample Equifax Canada (Prime 742)',
    label: CREDIT_SAMPLE_DATA_LABEL,
    rawText: JSON.stringify(
      {
        bureau: 'equifax_ca',
        reportDate: '2026-03-01',
        creditScore: 742,
        tradelines: [
          {
            lender: 'TD Cash Back Visa',
            type: 'credit_card',
            balance: 1800,
            creditLimit: 10000,
            monthlyPayment: 54,
            status: 'current',
          },
          {
            lender: 'RBC Mastercard',
            type: 'credit_card',
            balance: 900,
            creditLimit: 5000,
            status: 'current',
          },
          {
            lender: 'Toyota Financial',
            type: 'auto_loan',
            balance: 14200,
            monthlyPayment: 385,
            status: 'current',
          },
          {
            lender: 'Subject mortgage',
            type: 'mortgage',
            balance: 410000,
            monthlyPayment: 2200,
            status: 'current',
          },
        ],
      },
      null,
      2,
    ),
  },
  {
    id: 'transunion_near_prime',
    name: 'Sample TransUnion Canada (Near-Prime 615)',
    label: CREDIT_SAMPLE_DATA_LABEL,
    rawText: JSON.stringify(
      {
        bureau: 'transunion_ca',
        reportDate: '2026-03-01',
        creditScore: 615,
        tradelines: [
          {
            lender: 'Capital One Mastercard',
            type: 'credit_card',
            balance: 4200,
            creditLimit: 5000,
            monthlyPayment: 126,
            status: 'current',
          },
          {
            lender: 'Canadian Tire Mastercard',
            type: 'credit_card',
            balance: 2600,
            creditLimit: 5000,
            status: 'late_30',
          },
          {
            lender: 'NSLSC student loan',
            type: 'student_loan',
            balance: 18400,
            monthlyPayment: 210,
            status: 'current',
          },
        ],
        notes: 'Past collection account reported and later paid.',
      },
      null,
      2,
    ),
  },
]

function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[$,\s]/g, '')
    if (!cleaned) {
      return null
    }
    const parsed = Number(cleaned)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function normalizeBureau(value: unknown): CreditBureauId | null {
  const text = String(value ?? '').toLowerCase()
  if (text.includes('transunion') || text.includes('trans union') || text === 'transunion_ca') {
    return 'transunion_ca'
  }
  if (text.includes('equifax') || text === 'equifax_ca') {
    return 'equifax_ca'
  }
  return null
}

function normalizeType(value: unknown): CreditTradelineType {
  const text = String(value ?? '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
  if (TRADELINE_TYPES.includes(text as CreditTradelineType)) {
    return text as CreditTradelineType
  }
  if (/visa|mastercard|amex|credit.?card/.test(text)) {
    return 'credit_card'
  }
  if (/line.?of.?credit|loc|heloc/.test(text)) {
    return 'line_of_credit'
  }
  if (/auto|vehicle|car/.test(text)) {
    return 'auto_loan'
  }
  if (/student|nslsc|osap/.test(text)) {
    return 'student_loan'
  }
  if (/personal.?loan|installment/.test(text)) {
    return 'personal_loan'
  }
  if (/mortgage/.test(text)) {
    return 'mortgage'
  }
  return 'other'
}

function normalizeStatus(value: unknown): CreditTradelineStatus {
  const text = String(value ?? 'current').toLowerCase()
  if (TRADELINE_STATUSES.includes(text as CreditTradelineStatus)) {
    return text as CreditTradelineStatus
  }
  if (/bankrupt/.test(text)) {
    return 'bankruptcy'
  }
  if (/proposal/.test(text)) {
    return 'consumer_proposal'
  }
  if (/collection/.test(text)) {
    return 'collection'
  }
  if (/late[_\s-]?90|90\+|90_plus/.test(text)) {
    return 'late_90_plus'
  }
  if (/late[_\s-]?60|60\+/.test(text)) {
    return 'late_60'
  }
  if (/late[_\s-]?30|30\+/.test(text)) {
    return 'late_30'
  }
  return 'current'
}

function isRevolving(type: CreditTradelineType): boolean {
  return type === 'credit_card' || type === 'line_of_credit'
}

function buildTradeline(raw: RawTradeline, index: number, warnings: string[]): CreditTradeline | null {
  const lender = String(raw.lender ?? '').trim()
  const balance = asNumber(raw.balance)
  if (!lender || balance === null) {
    warnings.push(`Tradeline ${index + 1} was skipped because the lender or balance could not be read.`)
    return null
  }

  const type = normalizeType(raw.type ?? lender)
  const explicitPayment = raw.monthlyPayment === undefined || raw.monthlyPayment === null || raw.monthlyPayment === ''
    ? null
    : asNumber(raw.monthlyPayment)
  const paymentEstimated = isRevolving(type) && explicitPayment === null
  const monthlyPayment = paymentEstimated
    ? roundCents(Math.max(0, balance) * REVOLVING_PAYMENT_RATE)
    : Math.max(0, explicitPayment ?? 0)
  const creditLimit = asNumber(raw.creditLimit) ?? undefined
  const status = normalizeStatus(raw.status)

  return {
    id: `${type}:${lender.toLowerCase()}:${index}`,
    lender,
    type,
    balance: Math.max(0, balance),
    creditLimit: creditLimit === undefined ? undefined : Math.max(0, creditLimit),
    monthlyPayment,
    paymentEstimated,
    status,
    selectedByDefault: type !== 'mortgage' && monthlyPayment > 0,
  }
}

function detectDerogatoryFlags(text: string, tradelines: CreditTradeline[], utilizationPct: number): string[] {
  const flags = new Set<string>()
  const haystack = text.toLowerCase()
  if (tradelines.some((item) => item.status === 'collection') || /\bcollection\b/.test(haystack)) {
    flags.add('Collection account reported')
  }
  if (tradelines.some((item) => item.status === 'late_60') || /\b60\+\s*late\b|\blate[_\s-]?60\b/.test(haystack)) {
    flags.add('60+ day late payment reported')
  }
  if (tradelines.some((item) => item.status === 'late_90_plus') || /\b90\+\s*late\b|\blate[_\s-]?90/.test(haystack)) {
    flags.add('90+ day late payment reported')
  }
  if (tradelines.some((item) => item.status === 'consumer_proposal') || /consumer proposal/.test(haystack)) {
    flags.add('Consumer proposal reported')
  }
  if (tradelines.some((item) => item.status === 'bankruptcy') || /\bbankruptcy\b/.test(haystack)) {
    flags.add('Bankruptcy reported')
  }
  if (utilizationPct > 50) {
    flags.add('Revolving utilization above 50%')
  }
  return [...flags]
}

function summarizeTradelines(
  bureau: CreditBureauId,
  reportDate: string,
  creditScore: number,
  tradelines: CreditTradeline[],
  sourceText: string,
  warnings: string[],
): ParsedCreditReport {
  const revolving = tradelines.filter((item) => isRevolving(item.type))
  const totalRevolvingBalance = roundCents(revolving.reduce((sum, item) => sum + item.balance, 0))
  const totalRevolvingLimit = roundCents(revolving.reduce((sum, item) => sum + (item.creditLimit ?? 0), 0))
  const revolvingUtilizationPct =
    totalRevolvingLimit > 0 ? roundCents((totalRevolvingBalance / totalRevolvingLimit) * 100) : 0
  const totalSelectedMonthlyDebt = roundCents(
    tradelines.filter((item) => item.selectedByDefault).reduce((sum, item) => sum + item.monthlyPayment, 0),
  )

  return {
    bureau,
    reportDate,
    creditScore,
    tradelines,
    totalRevolvingBalance,
    totalRevolvingLimit,
    revolvingUtilizationPct,
    totalSelectedMonthlyDebt,
    derogatoryFlags: detectDerogatoryFlags(sourceText, tradelines, revolvingUtilizationPct),
    warnings,
  }
}

function emptyReport(warnings: string[]): ParsedCreditReport {
  return {
    bureau: 'equifax_ca',
    reportDate: '',
    creditScore: 0,
    tradelines: [],
    totalRevolvingBalance: 0,
    totalRevolvingLimit: 0,
    revolvingUtilizationPct: 0,
    totalSelectedMonthlyDebt: 0,
    derogatoryFlags: [],
    warnings,
  }
}

function parseJsonReport(rawText: string): ParsedCreditReport {
  const warnings: string[] = []
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return emptyReport(['The JSON credit report could not be parsed.'])
  }

  if (!parsed || typeof parsed !== 'object') {
    return emptyReport(['The JSON credit report was not an object.'])
  }

  const record = parsed as Record<string, unknown>
  const bureau = normalizeBureau(record.bureau) ?? 'equifax_ca'
  if (!normalizeBureau(record.bureau)) {
    warnings.push('Bureau name was missing or unrecognized. Equifax Canada was assumed for this local parse.')
  }

  const creditScore = asNumber(record.creditScore)
  if (creditScore === null || creditScore < 300 || creditScore > 900) {
    warnings.push('Credit score was missing or outside the 300–900 range.')
  }

  const reportDate = typeof record.reportDate === 'string' ? record.reportDate : ''
  if (!reportDate) {
    warnings.push('Report date was missing.')
  }

  const rawTradelines = Array.isArray(record.tradelines) ? record.tradelines : []
  if (!Array.isArray(record.tradelines)) {
    warnings.push('No tradeline list was found in the JSON report.')
  }

  const tradelines = rawTradelines
    .map((item, index) => buildTradeline((item ?? {}) as RawTradeline, index, warnings))
    .filter((item): item is CreditTradeline => item !== null)

  const notes = typeof record.notes === 'string' ? record.notes : ''
  return summarizeTradelines(
    bureau,
    reportDate,
    creditScore !== null && creditScore >= 300 && creditScore <= 900 ? Math.round(creditScore) : 0,
    tradelines,
    `${rawText}\n${notes}`,
    warnings,
  )
}

function parseMoneyToken(text: string, label: string): number | null {
  const match = text.match(new RegExp(`${label}\\s*[:=]?\\s*\\$?([0-9][0-9,]*(?:\\.\\d+)?)`, 'i'))
  return match ? asNumber(match[1]) : null
}

function parsePlainTextReport(rawText: string): ParsedCreditReport {
  const warnings: string[] = []
  const bureau = normalizeBureau(rawText)
  if (!bureau) {
    warnings.push('Bureau name was not recognized. Equifax Canada was assumed for this local parse.')
  }

  const scoreMatch = rawText.match(/(?:credit\s*)?score\s*[:=]?\s*(\d{3})/i)
  const creditScore = scoreMatch ? Number(scoreMatch[1]) : 0
  if (!scoreMatch || creditScore < 300 || creditScore > 900) {
    warnings.push('A 3-digit credit score between 300 and 900 was not found.')
  }

  const dateMatch = rawText.match(/\b(20\d{2}-\d{2}-\d{2})\b/)
  const tradelines: CreditTradeline[] = []

  for (const [index, rawLine] of rawText.split(/\r?\n/).entries()) {
    const line = rawLine.trim()
    if (!line) {
      continue
    }
    if (/equifax|transunion|trans union|credit score|report date|score\s*[:=]/i.test(line) && !/balance/i.test(line)) {
      continue
    }
    if (!/balance/i.test(line)) {
      if (!/collection|proposal|bankruptcy|late/i.test(line)) {
        warnings.push(`Line ${index + 1} was not recognized as a tradeline.`)
      }
      continue
    }

    const balance = parseMoneyToken(line, 'balance')
    if (balance === null) {
      warnings.push(`Line ${index + 1} mentioned a balance that could not be read.`)
      continue
    }

    const lender = line.split(/[|:]/)[0]?.replace(/balance.*/i, '').trim() || `Tradeline ${index + 1}`
    const payment = parseMoneyToken(line, 'payment')
    const built = buildTradeline(
      {
        lender,
        type: line,
        balance,
        creditLimit: parseMoneyToken(line, 'limit') ?? undefined,
        monthlyPayment: payment === null ? undefined : payment,
        status: line,
      },
      tradelines.length,
      warnings,
    )
    if (built) {
      tradelines.push(built)
    }
  }

  if (tradelines.length === 0) {
    warnings.push('No tradelines were recognized in the pasted summary.')
  }

  return summarizeTradelines(
    bureau ?? 'equifax_ca',
    dateMatch?.[1] ?? '',
    creditScore >= 300 && creditScore <= 900 ? creditScore : 0,
    tradelines,
    rawText,
    warnings,
  )
}

export function parseCreditReportInput(rawText: string): ParsedCreditReport {
  const text = rawText.trim()
  if (!text) {
    return emptyReport(['Paste or upload a credit report before parsing.'])
  }
  if (/\b\d{3}[-\s]?\d{3}[-\s]?\d{3}\b/.test(text)) {
    return emptyReport(['This local parser does not accept Social Insurance Numbers or other sensitive identifiers.'])
  }
  if (text.startsWith('{')) {
    return parseJsonReport(text)
  }
  return parsePlainTextReport(text)
}

export function selectedTradelineMonthlyDebt(report: ParsedCreditReport, selectedTradelineIds: string[]): number {
  return roundCents(
    report.tradelines
      .filter((item) => selectedTradelineIds.includes(item.id) && item.type !== 'mortgage')
      .reduce((sum, item) => sum + item.monthlyPayment, 0),
  )
}

export function applyCreditReportToProfile(
  baseInput: UnderwritingInput,
  report: ParsedCreditReport,
  selectedTradelineIds: string[],
  target: CreditApplyTarget,
): UnderwritingInput {
  const next = cloneUnderwritingInput(baseInput)
  const monthlyDebt = selectedTradelineMonthlyDebt(report, selectedTradelineIds)
  const creditScore = Math.min(900, Math.max(300, Math.round(report.creditScore || 0)))

  if (target === 'co_signer') {
    next.borrower.coSigner = {
      ...next.borrower.coSigner,
      enabled: true,
      creditScore,
      monthlyDebtObligations: monthlyDebt,
    }
    return next
  }

  next.borrower.creditScore = creditScore
  next.borrower.monthlyOtherDebts = monthlyDebt
  return next
}
