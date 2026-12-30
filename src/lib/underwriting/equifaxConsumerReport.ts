import { parseRatingCode, ratingCodeMeaning } from './creditReport'
import type { CreditRatingCode, CreditTradeline, CreditTradelineType, ParsedCreditReport } from './creditReport'

const LABELS = [
  'rating code description',
  'historical delinquencies',
  'first delinquency',
  'association code',
  'actual payment',
  'date of account',
  'account number',
  'member number',
  'credit limit',
  'high credit',
  'last payment',
  'written off',
  'past due',
  'rating code',
  'account review',
  'account history',
  'balance',
  'payment',
  'opened',
  'closed',
  'phone',
  'narrative',
]

function labelCount(text: string, label: string): number {
  return text.match(new RegExp(label, 'gi'))?.length ?? 0
}

export function looksLikeEquifaxConsumerReport(text: string): boolean {
  const equifax = /equifax|\bfax\b/i.test(text)
  const labels = ['account\\s+number', 'member\\s+number', 'rating\\s+code', 'association\\s+code']
  const present = labels.filter((label) => labelCount(text, label) >= 1).length
  return equifax && present >= 2
}

function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100
}

function money(value: string | null): number | null {
  if (!value) return null
  const cleaned = value.replace(/[^0-9.-]/g, '')
  if (!cleaned || cleaned === '-' || cleaned === '.') return null
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

function normalizeOcr(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/creditlimit/gi, 'Credit Limit')
    .replace(/highcredit/gi, 'High Credit')
    .replace(/ratingcode/gi, 'Rating Code')
    .replace(/[|[\]]+/g, ' ')
    .replace(/[ \t]+/g, ' ')
}

function pageNumbers(text: string): { printed: number[]; total: number | null } {
  const printed: number[] = []
  let total: number | null = null
  const pattern = /page\s+(?:(\d)0f|(\d+)\s+of)\s+(\d+)/gi
  for (const match of text.matchAll(pattern)) {
    printed.push(Number(match[1] ?? match[2]))
    total = Number(match[3])
  }
  return { printed, total }
}

function missingPages(text: string): number[] {
  const { printed, total } = pageNumbers(text)
  if (!total || printed.length === 0) return []
  const seen = new Set(printed)
  const missing: number[] = []
  for (let page = 1; page <= total; page += 1) {
    if (!seen.has(page)) missing.push(page)
  }
  return missing
}

export function readEquifaxScoreCandidate(text: string): number {
  const anchor = text.search(/credit\s+score/i)
  const window = anchor >= 0 ? text.slice(anchor, anchor + 220) : ''
  const cleaned = window
    .replace(/\b(?:poor|fair|good|very good|excellent)\b/gi, ' ')
    .replace(/\b\d{3}\s*[-–]\s*\d{3}\b/g, ' ')
    .replace(/\b\d{3}\s*\+/g, ' ')
  const standalone = cleaned.match(/(?:^|\n)\s*(\d{3})\s*(?:\n|$)/)
  if (standalone) {
    const value = Number(standalone[1])
    if (value >= 300 && value <= 900) return value
  }
  const spaced = cleaned.match(/\b(\d)\s+(\d{2})\b/)
  if (spaced) {
    const value = Number(`${spaced[1]}${spaced[2]}`)
    if (value >= 300 && value <= 900) return value
  }
  return 0
}

function readScore(text: string, confirmedScore?: number): number {
  const first = readEquifaxScoreCandidate(text)
  if (confirmedScore && confirmedScore >= 300 && confirmedScore <= 900 && confirmedScore === first) return confirmedScore
  if (!confirmedScore && first >= 300 && /^\s*\d{3}\s*$/m.test(text)) return first
  return 0
}

function stripPageFurniture(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/(?:equifax|fax).{0,16}credit\s+report(?:\s+request\s+date\s+\d{4}[-./]\d{2}[-./]\d{2})?/gi, ' ')
        .replace(/(?:^|\s)[=a-z\d]*\s*page\s+(?:\d0f|\d+\s+of)\s*\d+/gi, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n')
}

function isSectionEnd(line: string): boolean {
  return /^(bank alerts|inquiries|public records|secured loans|collections)\b/i.test(line.trim())
}

function cleanLender(line: string): string {
  return line
    .replace(/^[^A-Za-z0-9]+/, '')
    .replace(/[^A-Za-z0-9]+$/g, '')
    .replace(/\s+[a-z]$/g, '')
    .trim()
}

function isCreditorLine(line: string): boolean {
  const trimmed = cleanLender(line)
  if (trimmed.length < 3 || trimmed.length > 60) return false
  if (/account number|credit limit|high credit|equifax|page \d|narrative|rating code|tradeline\s+\d+/i.test(trimmed)) return false
  return /^[A-Z0-9][A-Z0-9 .,&'/-]{2,}$/.test(trimmed) && /[A-Z]/.test(trimmed)
}

function isAccountNumberLine(line: string): boolean {
  return /^[!:.\s]*account\s+number\b/i.test(line)
}

function isJunkLine(line: string): boolean {
  return line.replace(/[^A-Za-z0-9]/g, '').length <= 1
}

function readDate(value: string | null | undefined): string | null {
  if (!value) return null
  const match = value.replace(/\./g, '-').match(/\b(20\d{2})-(\d{2})-(\d{2})\b/)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null
}

function labelPattern(): RegExp {
  const labels = LABELS.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return new RegExp(`\\b(${labels})\\b`, 'gi')
}

function fieldsFrom(block: string): Record<string, string> {
  const found: Record<string, string> = {}
  const pattern = labelPattern()
  const matches = [...block.matchAll(pattern)].filter((match) => {
    const before = block.slice(Math.max(0, (match.index ?? 0) - 16), match.index ?? 0).toLowerCase()
    return !(match[1].toLowerCase() === 'past due' && /payments?\s+$/.test(before))
  })
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]
    const label = match[1].toLowerCase()
    const start = (match.index ?? 0) + match[0].length
    const end = index + 1 < matches.length ? (matches[index + 1].index ?? block.length) : block.length
    const value = block.slice(start, end).replace(/\s+/g, ' ').trim()
    if (!(label in found)) found[label] = value
  }
  return found
}

function ratingFromDescription(description: string): CreditRatingCode | null {
  const text = description.toLowerCase()
  const prefix = /mortgage/.test(text) ? 'M' : /installment/.test(text) ? 'I' : /open/.test(text) ? 'O' : /revolving/.test(text) ? 'R' : null
  if (!prefix) return null
  if (/written off|collection|bad debt/.test(text)) return { raw: `${prefix}9`, prefix, rating: 9 }
  if (/paid as agreed|pays as agreed|up to date/.test(text)) return { raw: `${prefix}1`, prefix, rating: 1 }
  const late = text.match(/(\d)\s+payments?\s+past due/)
  if (late) return { raw: `${prefix}${late[1]}`, prefix, rating: Number(late[1]) }
  return null
}

function normalizeRatingToken(value: string): string {
  return value
    .replace(/^[l|]/i, 'I')
    .replace(/^0(?=\d)/, 'O')
    .trim()
}

function resolveRating(codeText: string, description: string): { rating: CreditRatingCode; suggested: CreditRatingCode | null } {
  const described = ratingFromDescription(description)
  const normalized = normalizeRatingToken(codeText)
  const parsed = parseRatingCode(normalized)
  if (parsed.raw && described && parsed.raw !== described.raw) {
    return { rating: { raw: null, prefix: null, rating: null }, suggested: described }
  }
  if (parsed.raw) return { rating: parsed, suggested: described && described.raw !== parsed.raw ? described : null }
  if (described) return { rating: described, suggested: null }
  if (/^(?:11|l1|\|1)$/i.test(codeText.trim())) {
    return { rating: { raw: null, prefix: null, rating: null }, suggested: { raw: 'I1', prefix: 'I', rating: 1 } }
  }
  return { rating: { raw: null, prefix: null, rating: null }, suggested: null }
}

function frequencyOf(narrative: string): CreditTradeline['paymentFrequency'] {
  const text = narrative.toLowerCase()
  if (/bi-?weekly/.test(text)) return 'biweekly'
  if (/semi-?monthly|twice monthly/.test(text)) return 'semimonthly'
  if (/\bweekly\b/.test(text)) return 'weekly'
  if (/\bmonthly\b/.test(text)) return 'monthly'
  return null
}

function monthlyFrom(amount: number, frequency: CreditTradeline['paymentFrequency']): number {
  if (frequency === 'biweekly') return roundCents((amount * 26) / 12)
  if (frequency === 'weekly') return roundCents((amount * 52) / 12)
  if (frequency === 'semimonthly') return roundCents(amount * 2)
  return roundCents(amount)
}

function typeOf(lender: string, description: string, rating: CreditRatingCode): CreditTradelineType {
  const text = `${lender} ${description} ${rating.prefix ?? ''}`.toLowerCase()
  if (rating.prefix === 'M' || /mortgage/.test(text)) return 'mortgage'
  if (/auto|vehicle|car/.test(text)) return 'auto_loan'
  if (/student/.test(text)) return 'student_loan'
  if (rating.prefix === 'I' || /installment/.test(text)) return 'personal_loan'
  if (/line of credit|loc/.test(text)) return 'line_of_credit'
  if (rating.prefix === 'R' || rating.prefix === 'O' || /visa|mastercard|revolving|credit card/.test(text)) return 'credit_card'
  return 'other'
}

function splitAccounts(text: string): { lender: string; body: string; incomplete: boolean }[] {
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line && !isJunkLine(line))
  const start = lines.findIndex((line) => /^accounts$/i.test(line))
  const slice = start >= 0 ? lines.slice(start + 1) : lines
  const blocks: { lender: string; body: string; incomplete: boolean }[] = []
  let current: { lender: string; lines: string[]; incomplete: boolean } | null = null
  let inHistory = false

  const flush = () => {
    if (current && current.lines.length > 0) {
      blocks.push({ lender: current.lender, body: current.lines.join('\n'), incomplete: current.incomplete })
    }
    current = null
  }

  for (let index = 0; index < slice.length; index += 1) {
    const line = slice[index]
    if (isSectionEnd(line)) {
      flush()
      break
    }
    const nextLines = slice.slice(index + 1, index + 4)
    if (isCreditorLine(line) && nextLines.some((item) => isAccountNumberLine(item))) {
      flush()
      inHistory = false
      current = { lender: cleanLender(line), lines: [line], incomplete: false }
      continue
    }
    if (/^account history\b/i.test(line)) inHistory = true
    const startsAccount = !inHistory && isAccountNumberLine(line)
    const repeatedField = !inHistory && /^(?:rating code(?!\s+description)|balance|opened)\b/i.test(line)
    const fragmentStart = !inHistory && /^(?:payment|actual payment|date of account|credit limit|high credit)\b/i.test(line)
    const currentHas = (label: RegExp) => Boolean(current?.lines.some((item) => label.test(item)))
    if (startsAccount && current && currentHas(/account\s+number/i)) {
      flush()
      current = { lender: 'Lender not readable', lines: [line], incomplete: true }
      continue
    }
    if (repeatedField && current && currentHas(/^(?:rating code|balance|opened)\b/i) && currentHas(new RegExp(`^${line.match(/^(?:rating code|balance|opened)/i)?.[0] ?? 'rating code'}\\b`, 'i'))) {
      flush()
      current = { lender: 'Lender not readable', lines: [line], incomplete: true }
      continue
    }
    if (!current && (startsAccount || fragmentStart || /^(?:balance|rating code)\b/i.test(line))) {
      current = { lender: 'Lender not readable', lines: [line], incomplete: true }
      continue
    }
    if (fragmentStart && current && currentHas(/^(?:payment|rating code|balance)\b/i) && currentHas(/account\s+number|balance|rating code/i) && !currentHas(/account\s+number/i) === false && currentHas(/rating code/i)) {
      flush()
      current = { lender: 'Lender not readable', lines: [line], incomplete: true }
      continue
    }
    if (current) current.lines.push(line)
  }
  flush()
  return blocks
}

function historicalEntries(block: string, prefix: string | null): { date: string; rate: string }[] {
  return [...block.matchAll(/\b(20\d{2}-\d{2}-\d{2})\s*:\s*([RIOM]?[0-9OIl|]{1,2})\b/gi)].map((match) => {
    const raw = match[2].toUpperCase().replace(/^0/, 'O').replace(/^[L|]/, 'I')
    const rate = /^[RIOM][0-9]$/.test(raw) ? raw : prefix && /^[0-9]$/.test(raw.slice(-1)) ? `${prefix}${raw.slice(-1)}` : raw
    return { date: match[1], rate }
  })
}

export function parseEquifaxConsumerReport(rawText: string, confirmedScore?: number): ParsedCreditReport {
  const normalized = normalizeOcr(rawText)
  const missing = missingPages(normalized)
  const score = readScore(normalized, confirmedScore)
  const dateMatch = normalized.match(/request date\s+(\d{4}-\d{2}-\d{2})/i)
  const cleaned = stripPageFurniture(normalized)
  const blocks = splitAccounts(cleaned)
  const tradelines: CreditTradeline[] = []

  blocks.forEach((block, index) => {
    const fields = fieldsFrom(block.body)
    const description = fields['rating code description'] ?? ''
    const resolved = resolveRating(fields['rating code'] ?? '', description)
    const narrative = fields.narrative ?? ''
    const frequency = frequencyOf(`${narrative} ${description}`)
    const paymentAmount = money(fields.payment ?? null)
    const balance = money(fields.balance ?? null)
    const closed = Boolean(readDate(fields.closed))
    const paidOrClosed = balance === 0 && (closed || /paid/i.test(narrative) || resolved.rating.rating === 1)
    const monthlyPayment = paymentAmount === null ? null : monthlyFrom(paymentAmount, frequency ?? 'monthly')
    const type = typeOf(block.lender, description, resolved.rating.raw ? resolved.rating : resolved.suggested ?? resolved.rating)
    const history = historicalEntries(block.body, resolved.rating.prefix)
    tradelines.push({
      id: `${type}:${block.lender.toLowerCase()}:${index}`,
      lender: block.lender,
      type,
      balance,
      creditLimit: money(fields['credit limit'] ?? null) ?? undefined,
      monthlyPayment,
      paymentEstimated: false,
      status: resolved.rating.rating === 9 || resolved.suggested?.rating === 9 ? 'collection' : 'current',
      selectedByDefault: !paidOrClosed && type !== 'mortgage' && (balance ?? 0) > 0,
      highCredit: money(fields['high credit'] ?? null),
      pastDueAmount: money(fields['past due'] ?? null),
      late30Count: null,
      late60Count: null,
      late90Count: null,
      paymentHistory: null,
      ratingCode: resolved.rating,
      suggestedRating: resolved.suggested,
      lowConfidenceFields: [],
      paymentAmount,
      paymentFrequency: frequency,
      paymentFrequencyAssumed: paymentAmount !== null && frequency === null,
      firstDelinquency: readDate(fields['first delinquency']),
      historicalDelinquencies: history,
      paidOrClosed,
      exclusionReason: paidOrClosed ? 'Paid or closed with a $0 balance, so it is left out of monthly debts.' : null,
      incomplete: block.incomplete,
      ratingDescription: description || null,
    })
  })

  const warnings: string[] = []
    if (score === 0) warnings.push('The credit score was not found. The score already entered will be kept.')
  if (tradelines.length === 0) warnings.push('No accounts were recognized in this Equifax report.')
  else {
    const incomplete = tradelines.filter((item) => item.incomplete).length
    warnings.push(
      `Read ${tradelines.length} account${tradelines.length === 1 ? '' : 's'}${incomplete ? `, including ${incomplete} incomplete` : ''}.`,
    )
  }
  if (missing.length > 0) warnings.push(`Missing printed pages: ${missing.join(', ')}.`)

  const revolving = tradelines.filter((item) => item.type === 'credit_card' || item.type === 'line_of_credit')
  const totalRevolvingBalance = roundCents(revolving.reduce((sum, item) => sum + (item.balance ?? 0), 0))
  const totalRevolvingLimit = roundCents(revolving.reduce((sum, item) => sum + (item.creditLimit ?? 0), 0))

  return {
    bureau: 'equifax_ca',
    reportDate: dateMatch?.[1] ?? '',
    creditScore: score,
    tradelines,
    totalRevolvingBalance,
    totalRevolvingLimit,
    revolvingUtilizationPct: totalRevolvingLimit > 0 ? roundCents((totalRevolvingBalance / totalRevolvingLimit) * 100) : 0,
    totalSelectedMonthlyDebt: roundCents(
      tradelines.filter((item) => item.selectedByDefault).reduce((sum, item) => sum + (item.monthlyPayment ?? 0), 0),
    ),
    derogatoryFlags: tradelines.some((item) => item.historicalDelinquencies?.some((entry) => entry.rate.endsWith('9')))
      ? ['Collection rating in account history']
      : [],
    warnings,
    missingPages: missing,
  }
}

export function equifaxRatingNote(item: CreditTradeline): string {
  return item.ratingDescription || ratingCodeMeaning(item.ratingCode)
}
