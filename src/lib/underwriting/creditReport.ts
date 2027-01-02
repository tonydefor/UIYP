import { looksLikeEquifaxConsumerReport, parseEquifaxConsumerReport } from './equifaxConsumerReport'
import { replaceImportedDebts } from './debts'
import { cloneUnderwritingInput } from './scenarios'
import type { CreditBureauId } from './providers/creditBureau'
import type { DebtItem, UnderwritingInput } from './types'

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

export type CreditFieldConfidence = 'high' | 'low' | 'unknown'

export type CreditRatingCode = {
  raw: string | null
  prefix: 'R' | 'I' | 'O' | 'M' | null
  rating: number | null
}

export type CreditTradeline = {
  id: string
  lender: string
  type: CreditTradelineType
  balance: number | null
  creditLimit?: number
  monthlyPayment: number | null
  paymentEstimated: boolean
  status: CreditTradelineStatus
  selectedByDefault: boolean
  highCredit: number | null
  pastDueAmount: number | null
  late30Count: number | null
  late60Count: number | null
  late90Count: number | null
  paymentHistory: string | null
  ratingCode: CreditRatingCode
  /** OCR suggestion only. Not applied until the reviewer confirms it. */
  suggestedRating: CreditRatingCode | null
  lowConfidenceFields: string[]
  paymentAmount?: number | null
  paymentFrequency?: 'monthly' | 'biweekly' | 'weekly' | 'semimonthly' | null
  paymentFrequencyAssumed?: boolean
  firstDelinquency?: string | null
  historicalDelinquencies?: { date: string; rate: string }[]
  paidOrClosed?: boolean
  exclusionReason?: string | null
  incomplete?: boolean
  lenderNeedsCheck?: boolean
  ratingDescription?: string | null
  checkNotes?: string[]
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
  missingPages?: number[]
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
  highCredit?: unknown
  monthlyPayment?: unknown
  pastDueAmount?: unknown
  late30Count?: unknown
  late60Count?: unknown
  late90Count?: unknown
  paymentHistory?: unknown
  ratingCode?: unknown
  status?: unknown
}

const EMPTY_RATING: CreditRatingCode = { raw: null, prefix: null, rating: null }

function sinLuhnValid(digits: string): boolean {
  if (!/^\d{9}$/.test(digits)) {
    return false
  }
  let sum = 0
  for (let index = 0; index < 9; index += 1) {
    let value = Number(digits[index])
    if (index % 2 === 1) {
      value *= 2
      if (value > 9) {
        value -= 9
      }
    }
    sum += value
  }
  return sum % 10 === 0
}

function nearbyAccountLabel(text: string, offset: number): boolean {
  return /(?:account|member)\s*(?:number|no\.?|#)?\s*[:#]?\s*$/i.test(text.slice(Math.max(0, offset - 28), offset))
}

export function redactSin(text: string): { text: string; redacted: boolean } {
  let redacted = false
  let next = text.replace(
    /\b(?:SIN|social insurance(?: number)?)\s*[:#]?\s*(?:\d{3}[-.\s]?\d{3}[-.\s]?\d{3}|\d{9})\b/gi,
    () => {
      redacted = true
      return '[SIN redacted]'
    },
  )
  next = next.replace(/\b\d{3}[-.\s]\d{3}[-.\s]\d{3}\b/g, () => {
    redacted = true
    return '[SIN redacted]'
  })
  next = next.replace(/\b\d{9}\b/g, (match, offset: number, source: string) => {
    if (!sinLuhnValid(match) || nearbyAccountLabel(source, offset)) {
      return match
    }
    redacted = true
    return '[SIN redacted]'
  })
  return { text: next, redacted }
}

export function redactCreditText(text: string): { text: string; redacted: boolean; sinRedacted: boolean } {
  const sin = redactSin(text)
  let next = sin.text
  const before = next
  next = next.replace(/(?:personal information|employment)[\s\S]*?(?=\n\s*accounts\b)/gi, '[personal section removed]\n')
  next = next.replace(/(?:^|\n)\s*inquiries\b[\s\S]*?(?=\n\s*(?:public records|secured loans|bank alerts|collections)\b|$)/gi, '\n[inquiries removed]\n')
  next = next.replace(/\n\s*secured loans\b[\s\S]*?(?=\n\s*(?:public records|inquiries|bank alerts|collections)\b|$)/gi, '\n[secured loans removed]\n')
  next = next.replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[phone redacted]')
  next = next.replace(/\b(?:birth\s*date|date\s*of\s*birth|dob)\b[^\n]*/gi, 'Birth Date [redacted]')
  next = next.replace(/\b(?:address|current address|former address|street)\b[^\n]*/gi, 'Address [redacted]')
  next = next.replace(/\b(?:name|consumer)\s*[:-]?\s*[^\n]+/gi, 'Name [redacted]')
  next = next.replace(/\b(?:employer|employment)\s*[:-]?\s*[^\n]+/gi, 'Employer [redacted]')
  next = next.replace(/\b(?:file\s*(?:number|no\.?|#))\s*[:-]?\s*\S+/gi, 'File number [redacted]')
  next = next.replace(/\bVIN\s*[:-]?\s*[A-HJ-NPR-Z0-9]{8,17}\b/gi, 'VIN [redacted]')
  next = next.replace(/\baccount\s+number\b[:\s]*?(?:(?!\b(?:member\s+number|phone)\b)[^\n])*/gi, 'Account Number [redacted]')
  next = next.replace(/(\[redacted\])(?=Member Number|Phone)/gi, '$1 ')
  next = next.replace(/\bmember\s+number\b[:\s]*\S+/gi, 'Member Number [redacted]')
  next = next.replace(/\b(?=[A-Za-z0-9]{8,12}\b)(?=[A-Za-z0-9]*[A-Za-z])(?=(?:[A-Za-z0-9]*\d){6})[A-Za-z0-9]+\b/g, '[id redacted]')
  next = next.replace(/(?:\*|x|X|¥|\+|#){2,}[\d¥*xX+#-]{2,}/g, '[account redacted]')
  next = next.replace(/\b(?:sin|social insurance number)\b[^\n]*/gi, 'SIN [redacted]')
  next = next.replace(/\b\d{3}[-.\s]\d{3}[-.\s]\d{3}\b/g, '[SIN redacted]')
  return { text: next, redacted: sin.redacted || next !== before, sinRedacted: sin.redacted }
}

export function parseRatingCode(value: unknown): CreditRatingCode {
  const text = String(value ?? '').toUpperCase()
  const match = text.match(/\b([RIOM])\s*-?\s*([0-9])\b/)
  if (!match) {
    return EMPTY_RATING
  }
  return {
    raw: `${match[1]}${match[2]}`,
    prefix: match[1] as CreditRatingCode['prefix'],
    rating: Number(match[2]),
  }
}

export function ratingCodeMeaning(code: CreditRatingCode): string {
  if (!code.prefix || code.rating === null) {
    return 'Rating code was not readable.'
  }
  const kind =
    code.prefix === 'R'
      ? 'Revolving'
      : code.prefix === 'I'
        ? 'Installment'
        : code.prefix === 'O'
          ? 'Open'
          : 'Mortgage'
  if (code.rating === 0) {
    return `${kind} account, too new to rate.`
  }
  if (code.rating === 1) {
    return `${kind} account, paid as agreed.`
  }
  if (code.rating === 9) {
    return `${kind} account, written off or placed for collection.`
  }
  return `${kind} account, ${code.rating} payments past due.`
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
  if (/visa|mastercard|amex|credit.?card|revolving/.test(text)) {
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
  if (/collection/.test(text)) {
    return 'other'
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
  const lender = String(raw.lender ?? '').trim() || 'Not found'
  const balance = asNumber(raw.balance)
  if (lender === 'Not found' && balance === null) {
    warnings.push(`Tradeline ${index + 1} was skipped because the lender or balance could not be read.`)
    return null
  }
  if (balance === null) {
    warnings.push(`${lender} is shown for review, but the balance was not found.`)
  }

  const type = normalizeType(`${raw.type ?? ''} ${lender}`)
  const explicitPayment = raw.monthlyPayment === undefined || raw.monthlyPayment === null || raw.monthlyPayment === ''
    ? null
    : asNumber(raw.monthlyPayment)
  const paymentEstimated = isRevolving(type) && explicitPayment === null && balance !== null
  const monthlyPayment = paymentEstimated
    ? roundCents(Math.max(0, balance) * REVOLVING_PAYMENT_RATE)
    : explicitPayment === null
      ? null
      : Math.max(0, explicitPayment)
  const creditLimit = asNumber(raw.creditLimit) ?? undefined
  const highCredit = asNumber(raw.highCredit)
  const pastDueAmount = asNumber(raw.pastDueAmount)
  const late30Count = asNumber(raw.late30Count)
  const late60Count = asNumber(raw.late60Count)
  const late90Count = asNumber(raw.late90Count)
  const paymentHistory = typeof raw.paymentHistory === 'string' && raw.paymentHistory.trim() ? raw.paymentHistory.trim() : null
  const ratingCode = parseRatingCode(raw.ratingCode ?? raw.status)
  const status = normalizeStatus(raw.status ?? ratingCode.raw)
  const lowConfidenceFields: string[] = []

  return {
    id: `${type}:${lender.toLowerCase()}:${index}`,
    lender,
    type,
    balance: balance === null ? null : Math.max(0, balance),
    creditLimit: creditLimit === undefined ? undefined : Math.max(0, creditLimit),
    monthlyPayment,
    paymentEstimated,
    status,
    selectedByDefault: type !== 'mortgage' && (monthlyPayment ?? 0) > 0,
    highCredit: raw.highCredit === null ? null : highCredit === null ? (creditLimit ?? null) : Math.max(0, highCredit),
    pastDueAmount: pastDueAmount === null ? null : Math.max(0, pastDueAmount),
    late30Count: late30Count === null ? null : Math.max(0, late30Count),
    late60Count: late60Count === null ? null : Math.max(0, late60Count),
    late90Count: late90Count === null ? null : Math.max(0, late90Count),
    paymentHistory,
    ratingCode,
    suggestedRating: null,
    lowConfidenceFields,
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
  const totalRevolvingBalance = roundCents(revolving.reduce((sum, item) => sum + (item.balance ?? 0), 0))
  const totalRevolvingLimit = roundCents(revolving.reduce((sum, item) => sum + (item.creditLimit ?? 0), 0))
  const revolvingUtilizationPct =
    totalRevolvingLimit > 0 ? roundCents((totalRevolvingBalance / totalRevolvingLimit) * 100) : 0
  const totalSelectedMonthlyDebt = roundCents(
    tradelines.filter((item) => item.selectedByDefault).reduce((sum, item) => sum + (item.monthlyPayment ?? 0), 0),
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

function looksLikeDocumentReport(text: string): boolean {
  return (
    /(?:creditor|lender|account(?:\s+name)?|account\s+type)\s*:/i.test(text) ||
    /\brating\s*(code)?\s*:/i.test(text) ||
    /\b[RIOM][0-9]\b/.test(text) ||
    /(?:creditor|lender|account)\s*[|\t]/i.test(text)
  )
}

function splitRow(line: string): string[] {
  if (line.includes('|')) {
    return line.split('|').map((cell) => cell.trim())
  }
  if (line.includes('\t')) {
    return line.split('\t').map((cell) => cell.trim())
  }
  return []
}

function parseTabularReport(rawText: string): ParsedCreditReport | null {
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const headerIndex = lines.findIndex((line) => /creditor|lender|account/i.test(line) && splitRow(line).length >= 4)
  if (headerIndex < 0) {
    return null
  }
  const headers = splitRow(lines[headerIndex]).map((cell) => cell.toLowerCase())
  const indexOf = (names: string[]) => headers.findIndex((header) => names.some((name) => header.includes(name)))
  const creditorAt = indexOf(['creditor', 'lender', 'account'])
  const typeAt = indexOf(['type'])
  const limitAt = indexOf(['limit', 'high credit'])
  const balanceAt = indexOf(['balance'])
  const paymentAt = indexOf(['payment'])
  const pastDueAt = indexOf(['past due', 'past-due'])
  const late30At = indexOf(['30'])
  const late60At = indexOf(['60'])
  const late90At = indexOf(['90'])
  const historyAt = indexOf(['history'])
  const ratingAt = indexOf(['rating'])
  const statusAt = indexOf(['status'])
  if (creditorAt < 0 || balanceAt < 0) {
    return null
  }

  const warnings: string[] = []
  const tradelines: CreditTradeline[] = []
  for (const line of lines.slice(headerIndex + 1)) {
    const cells = splitRow(line)
    if (cells.length < 3) {
      continue
    }
    const cell = (index: number) => (index >= 0 ? cells[index] ?? '' : '')
    const limitText = cell(limitAt)
    const built = buildTradeline(
      {
        lender: cell(creditorAt),
        type: cell(typeAt) || cell(creditorAt),
        balance: cell(balanceAt),
        creditLimit: limitText ? limitText : undefined,
        monthlyPayment: cell(paymentAt) || undefined,
        pastDueAmount: cell(pastDueAt) || undefined,
        late30Count: cell(late30At) || undefined,
        late60Count: cell(late60At) || undefined,
        late90Count: cell(late90At) || undefined,
        paymentHistory: cell(historyAt) || undefined,
        ratingCode: cell(ratingAt) || undefined,
        status: cell(statusAt) || cell(ratingAt) || cell(typeAt),
      },
      tradelines.length,
      warnings,
    )
    if (built) {
      tradelines.push(built)
    }
  }
  if (tradelines.length === 0) {
    return null
  }
  const bureau = normalizeBureau(rawText)
  const scoreMatch = rawText.match(/(?:credit\s*)?score\s*[:=]?\s*(\d{3})/i)
  const creditScore = scoreMatch ? Number(scoreMatch[1]) : 0
  const dateMatch = rawText.match(/\b(20\d{2}-\d{2}-\d{2})\b/)
  return summarizeTradelines(
    bureau ?? 'equifax_ca',
    dateMatch?.[1] ?? '',
    creditScore >= 300 && creditScore <= 900 ? creditScore : 0,
    tradelines,
    rawText,
    warnings,
  )
}

function suggestedRatingFor(item: CreditTradeline, rawText: string): CreditRatingCode | null {
  if (item.ratingCode.raw) {
    return null
  }
  const installment = item.type === 'auto_loan' || item.type === 'personal_loan' || item.type === 'student_loan'
  if (!installment) {
    return null
  }
  const block = splitAccountBlocks(rawText).find((part) => part.toLowerCase().includes(item.lender.toLowerCase())) ?? rawText
  const ratingField = readField(block, ['rating code', 'rating', 'payment rating']) ?? ''
  if (/\b11\b/.test(ratingField) || /\bI\s*1\b/i.test(ratingField)) {
    return { raw: 'I1', prefix: 'I', rating: 1 }
  }
  if (/\b12\b/.test(ratingField) || /\bI\s*2\b/i.test(ratingField)) {
    return { raw: 'I2', prefix: 'I', rating: 2 }
  }
  return null
}

const FIELD_LABELS = [
  'creditor name',
  'account name',
  'account type',
  'credit limit',
  'high credit',
  'monthly payment',
  'minimum payment',
  'past-due amount',
  'amount past due',
  'past due',
  '30 days late',
  '60 days late',
  '90 days late',
  '30-day late',
  '60-day late',
  '90-day late',
  'late 30',
  'late 60',
  'late 90',
  '30 days',
  '60 days',
  '90 days',
  'payment history',
  'rating code',
  'payment rating',
  'credit score',
  'report date',
  'creditor',
  'lender',
  'account',
  'balance',
  'payment',
  'limit',
  'rating',
  'status',
  'history',
  'type',
]

function escapeLabel(label: string): string {
  return label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function readField(block: string, labels: string[]): string | null {
  const stop = FIELD_LABELS.map(escapeLabel).join('|')
  for (const label of labels) {
    const pattern = new RegExp(
      `(?:^|\\n|\\s)${escapeLabel(label)}\\s*[:=]\\s*([^\\n]*?)(?=\\s+(?:${stop})\\s*[:=]|\\n|$)`,
      'i',
    )
    const match = block.match(pattern)
    const value = match?.[1]?.trim()
    if (value) {
      return value
    }
    const lines = block.split(/\r?\n/)
    const index = lines.findIndex((line) => new RegExp(`^\\s*${escapeLabel(label)}\\s*[:=]?\\s*$`, 'i').test(line))
    const next = index >= 0 ? lines[index + 1]?.trim() : ''
    if (next && !FIELD_LABELS.some((item) => new RegExp(`^${escapeLabel(item)}\\b`, 'i').test(next))) {
      return next
    }
  }
  return null
}

function isAccountHeading(line: string): boolean {
  return /^(?:creditor(?:\s+name)?|lender|account\s+name)\s*[:-]/i.test(line) || /^account\s*[:-]\s*(?!type\b)/i.test(line)
}

function isBareCreditorLine(line: string): boolean {
  if (!line || /[:\d$]/.test(line)) {
    return false
  }
  if (/^(?:consumer|credit score|report|synthetic|equifax|transunion|account type|balance|rating)\b/i.test(line)) {
    return false
  }
  return /^[A-Za-z][A-Za-z0-9 .,'&/-]{2,70}$/.test(line)
}

function blockHasAccountFields(lines: string[]): boolean {
  return lines.some((line) => /(?:balance|credit limit|monthly payment|past due|rating|account type)\s*[:=]/i.test(line))
}

function splitAccountBlocks(rawText: string): string[] {
  const lines = rawText.split(/\r?\n/)
  const blocks: string[] = []
  let current: string[] = []
  const flush = () => {
    if (current.length > 0 && blockHasAccountFields(current)) {
      blocks.push(current.join('\n'))
    }
    current = []
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]?.trim() ?? ''
    if (!line) {
      if (current.length > 0) {
        current.push('')
      }
      continue
    }
    const upcoming = lines.slice(index + 1, index + 8).map((item) => item.trim())
    const bareStart = isBareCreditorLine(line) && blockHasAccountFields(upcoming)
    if (isAccountHeading(line) || bareStart) {
      flush()
      current = [line]
      continue
    }
    if (current.length > 0) {
      current.push(line)
    }
  }
  flush()
  return blocks
}

function moneyFrom(text: string | null): number | null {
  if (!text) {
    return null
  }
  return asNumber(text.replace(/[^0-9.,-]/g, ''))
}

function parseSpacedTable(rawText: string): RawTradeline[] {
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const headerIndex = lines.findIndex((line) => {
    const lower = line.toLowerCase()
    return /(creditor|lender|account)/.test(lower) && /balance/.test(lower) && /\s{2,}|\|/.test(line)
  })
  if (headerIndex < 0) {
    return []
  }
  const headers = lines[headerIndex].split(/\s{2,}|\|/).map((cell) => cell.trim().toLowerCase()).filter(Boolean)
  if (headers.length < 3) {
    return []
  }
  const indexOf = (names: string[]) => headers.findIndex((header) => names.some((name) => header.includes(name)))
  const creditorAt = indexOf(['creditor', 'lender', 'account'])
  const typeAt = indexOf(['type'])
  const limitAt = indexOf(['limit', 'high credit'])
  const balanceAt = indexOf(['balance'])
  const paymentAt = indexOf(['payment'])
  const pastDueAt = indexOf(['past due', 'past-due'])
  const ratingAt = indexOf(['rating'])
  const statusAt = indexOf(['status'])
  if (creditorAt < 0 || balanceAt < 0) {
    return []
  }
  const rows: RawTradeline[] = []
  for (const line of lines.slice(headerIndex + 1)) {
    const cells = line.split(/\s{2,}|\|/).map((cell) => cell.trim())
    if (cells.length < 3) {
      continue
    }
    const cell = (index: number) => (index >= 0 ? cells[index] ?? '' : '')
    rows.push({
      lender: cell(creditorAt),
      type: cell(typeAt) || cell(creditorAt),
      balance: cell(balanceAt),
      creditLimit: cell(limitAt) || undefined,
      monthlyPayment: cell(paymentAt) || undefined,
      pastDueAmount: cell(pastDueAt) || undefined,
      ratingCode: cell(ratingAt) || undefined,
      status: cell(statusAt) || cell(ratingAt) || cell(typeAt),
    })
  }
  return rows
}

function tradelineFromBlock(block: string, index: number, warnings: string[]): CreditTradeline | null {
  const heading = block.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? ''
  const labeledName = readField(block, ['creditor name', 'account name', 'creditor', 'lender', 'account'])
  const lender = labeledName || (isBareCreditorLine(heading) ? heading : '')
  const balanceText = readField(block, ['balance'])
  const paymentText = readField(block, ['monthly payment', 'minimum payment', 'payment'])
  const limitText = readField(block, ['credit limit', 'high credit', 'limit'])
  const ratingText = readField(block, ['rating code', 'payment rating', 'rating'])
  return buildTradeline(
    {
      lender,
      type: readField(block, ['account type', 'type']) ?? lender,
      balance: moneyFrom(balanceText),
      creditLimit: moneyFrom(limitText) ?? undefined,
      highCredit: readField(block, ['high credit']),
      monthlyPayment: moneyFrom(paymentText) ?? undefined,
      pastDueAmount: moneyFrom(readField(block, ['past due', 'past-due amount', 'amount past due'])),
      late30Count: moneyFrom(readField(block, ['30 days late', 'late 30', '30-day late', '30 days'])),
      late60Count: moneyFrom(readField(block, ['60 days late', 'late 60', '60-day late', '60 days'])),
      late90Count: moneyFrom(readField(block, ['90 days late', 'late 90', '90-day late', '90 days'])),
      paymentHistory: readField(block, ['payment history', 'history']),
      ratingCode: ratingText,
      status: readField(block, ['status']) ?? ratingText,
    },
    index,
    warnings,
  )
}

function parseDocumentReport(rawText: string): ParsedCreditReport {
  rawText = rawText.replace(
    /(?=(?:creditor(?:\s+name)?|lender|account\s+name)\s*:)|(?=account\s*:\s*(?!type\b))/gi,
    '\n',
  )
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
  const tableRows = parseSpacedTable(rawText)
  const blocks = tableRows.length > 0 ? [] : splitAccountBlocks(rawText)
  const tradelines: CreditTradeline[] = []

  if (tableRows.length > 0) {
    for (const row of tableRows) {
      const built = buildTradeline(row, tradelines.length, warnings)
      if (built) {
        tradelines.push(built)
      }
    }
  } else {
    for (const block of blocks) {
      const built = tradelineFromBlock(block, tradelines.length, warnings)
      if (built) {
        tradelines.push(built)
      }
    }
  }

  if (tradelines.length === 0) {
    warnings.push('No tradelines were recognized in the document text.')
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

export function markLowConfidence(report: ParsedCreditReport, rawText = ''): ParsedCreditReport {
  return {
    ...report,
    tradelines: report.tradelines.map((item) => ({
      ...item,
      suggestedRating: suggestedRatingFor(item, rawText),
      lowConfidenceFields: [
        'balance',
        'creditLimit',
        'monthlyPayment',
        'pastDueAmount',
        'ratingCode',
        'paymentHistory',
        'late30Count',
        'late60Count',
        'late90Count',
      ],
    })),
    warnings: [...report.warnings, 'This file was read with local OCR, so amounts and rating codes may need a check.'],
  }
}

export function collectionReportNote(items: { lender: string; balance: number | null }[]): string {
  const paid = items.filter((item) => item.balance === 0)
  const open = items.filter((item) => item.balance !== 0)
  const sentences: string[] = []
  if (open.length > 0) {
    const names = open.map((item) => item.lender).join(', ')
    sentences.push(`${names} ${open.length === 1 ? 'is' : 'are'} listed as a collection on the credit report.`)
  }
  if (paid.length > 0) {
    const names = paid.map((item) => item.lender).join(', ')
    sentences.push(
      `${names} ${paid.length === 1 ? 'was' : 'were'} written off or sent to collections in the past, and ${paid.length === 1 ? 'is' : 'are'} now paid.`,
    )
  }
  sentences.push(
    `A lender will ask about ${items.length === 1 ? 'it' : 'them'}, even if the monthly payment is left out of this estimate.`,
  )
  return sentences.join(' ')
}

export function parseCreditReportInput(rawText: string, confirmedScore?: number, scoreConfidence?: number): ParsedCreditReport {
  const redacted = redactCreditText(rawText)
  const text = redacted.text.trim()
  if (!text) {
    return emptyReport(['Paste or upload a credit report before parsing.'])
  }
  const equifax = looksLikeEquifaxConsumerReport(rawText) ? parseEquifaxConsumerReport(rawText, confirmedScore, scoreConfidence) : null
  const tabular = text.startsWith('{') || equifax ? null : parseTabularReport(text)
  const parsed = equifax
    ? equifax
    : text.startsWith('{')
    ? parseJsonReport(text)
    : tabular
      ? tabular
      : looksLikeDocumentReport(text)
        ? (() => {
            const documentReport = parseDocumentReport(text)
            return documentReport.tradelines.length > 0 ? documentReport : parsePlainTextReport(text)
          })()
        : parsePlainTextReport(text)
  const usable = parsed.tradelines.filter((item) => !/credit limit|high credit|^tradeline\s+\d+/i.test(item.lender))
  if (usable.length !== parsed.tradelines.length) {
    parsed.tradelines = usable
    parsed.warnings = ['The accounts could not be read clearly. Enter the debts yourself.']
  }
  const warnings = summarizeImportWarnings(parsed.warnings, parsed.tradelines.length)
  if (redacted.sinRedacted) warnings.push('A Social Insurance Number was found and removed. It was not stored or shown.')
  return { ...parsed, warnings }
}

function summarizeImportWarnings(warnings: string[], accountCount: number): string[] {
  const noisy = warnings.filter((warning) => /^Line \d+ was not recognized/.test(warning) || /could not be read/.test(warning))
  if (noisy.length === 0 && warnings.length <= 2) return warnings
  const kept = warnings.filter((warning) => !/^Line \d+ was not recognized/.test(warning) && !/could not be read/.test(warning))
  const summary = accountCount > 0 ? `Read ${accountCount} account${accountCount === 1 ? '' : 's'}.` : 'No accounts were clear enough to review.'
  const missingAccounts = kept.find((warning) => warning.includes('Some accounts may be missing'))
  const missingPages = kept.find((warning) => warning.includes('Missing printed pages'))
  const short = [summary, ...kept.filter((warning) => warning !== summary && warning !== missingAccounts && warning !== missingPages)].slice(0, 3)
  return [...short, missingPages, missingAccounts].filter((warning): warning is string => Boolean(warning))
}

export function selectedTradelineMonthlyDebt(report: ParsedCreditReport, selectedTradelineIds: string[]): number {
  return roundCents(
    report.tradelines
      .filter((item) => selectedTradelineIds.includes(item.id) && item.type !== 'mortgage')
      .reduce((sum, item) => sum + (item.monthlyPayment ?? 0), 0),
  )
}

function monthsBetween(later: string, earlier: string): number | null {
  const end = Date.parse(later)
  const start = Date.parse(earlier)
  if (!Number.isFinite(end) || !Number.isFinite(start)) {
    return null
  }
  return (end - start) / (1000 * 60 * 60 * 24 * 30.4375)
}

function late90InLast24Months(item: CreditTradeline, reportDate: string): boolean {
  if ((item.late90Count ?? 0) > 0 || item.status === 'late_90_plus') {
    return true
  }
  return (item.historicalDelinquencies ?? []).some((entry) => {
    if (!entry.rate.endsWith('9')) {
      return false
    }
    const months = monthsBetween(reportDate || new Date().toISOString().slice(0, 10), entry.date)
    return months === null || months <= 24
  })
}

export function creditFileFlagsFromReport(report: ParsedCreditReport): {
  openCollection: boolean
  severeRating: boolean
  pastDue: boolean
  late90Last24Months: boolean
  reasons: string[]
} {
  let openCollection = false
  let severeRating = false
  let pastDue = false
  let late90Last24Months = false
  for (const item of report.tradelines) {
    if ((item.status === 'collection' || item.ratingCode.rating === 9) && (item.balance ?? 0) > 0) {
      openCollection = true
    }
    if ((item.ratingCode.rating ?? 0) >= 7) {
      severeRating = true
    }
    if ((item.pastDueAmount ?? 0) > 0) {
      pastDue = true
    }
    if (late90InLast24Months(item, report.reportDate)) {
      late90Last24Months = true
    }
  }
  const reasons: string[] = []
  if (openCollection) {
    reasons.push('There is an open collection on the credit file.')
  }
  if (severeRating) {
    reasons.push('An account is rated 7, 8, or 9, which is outside major bank guidelines.')
  }
  if (pastDue) {
    reasons.push('An account has a past-due amount.')
  }
  if (late90Last24Months) {
    reasons.push('There is a 90-day or worse late payment in the last 24 months.')
  }
  return { openCollection, severeRating, pastDue, late90Last24Months, reasons }
}

export function applyCreditReportToProfile(
  baseInput: UnderwritingInput,
  report: ParsedCreditReport,
  selectedTradelineIds: string[],
  target: CreditApplyTarget,
): UnderwritingInput {
  const next = cloneUnderwritingInput(baseInput)
  const monthlyDebt = selectedTradelineMonthlyDebt(report, selectedTradelineIds)
  const importedScore = Math.round(report.creditScore || 0)
  const creditScore = importedScore >= 300 && importedScore <= 900 ? importedScore : 0

  if (target === 'co_signer') {
    next.borrower.coSigner = {
      ...next.borrower.coSigner,
      enabled: true,
      creditScore: creditScore || next.borrower.coSigner.creditScore,
      monthlyDebtObligations: monthlyDebt,
    }
    return next
  }

  if (creditScore >= 300) {
    next.borrower.creditScore = creditScore
  }
  next.borrower.monthlyOtherDebts = monthlyDebt
  next.creditCollections = report.tradelines
    .filter((item) => item.status === 'collection' || item.ratingCode.rating === 9)
    .map((item) => ({
      lender: item.lender,
      balance: item.balance,
      rating: item.ratingCode.raw,
    }))
  next.creditFileFlags = creditFileFlagsFromReport(report)
  const imported: DebtItem[] = report.tradelines
    .filter((item) => selectedTradelineIds.includes(item.id))
    .map((item) => ({
      id: `credit:${item.type}:${item.lender.toLowerCase()}`,
      label: item.lender,
      kind: item.type === 'credit_card' || item.type === 'line_of_credit' ? 'revolving' : item.type === 'mortgage' ? 'mortgage' : 'installment',
      monthlyPayment: item.monthlyPayment ?? 0,
      paymentUnread: item.monthlyPayment === null && (item.balance ?? 0) > 0,
      balance: item.balance,
      countsInGds: false,
      includedInDebtService: item.type !== 'mortgage',
      paidOut: false,
      payoutFunding: null,
      source: 'credit_import',
      importKey: `${item.type}:${item.lender.toLowerCase()}`,
    }))
  return replaceImportedDebts(next, imported)
}
