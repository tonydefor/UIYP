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

export function looksLikeEquifaxConsumerReport(text: string): boolean {
  return /equifax\s+credit\s+report/i.test(text) && /account\s+number/i.test(text) && /rating\s+code/i.test(text)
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
  for (const match of text.matchAll(/page\s+(\d+)\s+of\s+(\d+)/gi)) {
    printed.push(Number(match[1]))
    total = Number(match[2])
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

function readScore(text: string): number {
  const anchor = text.search(/equifax\s+credit\s+score/i)
  const window = anchor >= 0 ? text.slice(Math.max(0, anchor - 80), anchor + 280) : text.slice(0, 400)
  const withoutBands = window
    .replace(/\b(?:poor|fair|good|very good|excellent)\b[^\n]*/gi, ' ')
    .replace(/\b\d{3}\s*[-–]\s*\d{3}\b/g, ' ')
    .replace(/\b\d{3}\s*\+/g, ' ')
  const standalone = withoutBands
    .split('\n')
    .map((line) => line.trim())
    .find((line) => /^\d{3}$/.test(line) && Number(line) >= 300 && Number(line) <= 900)
  if (standalone) return Number(standalone)
  const candidates = [...withoutBands.matchAll(/\b(\d{3})\b/g)]
    .map((match) => Number(match[1]))
    .filter((value) => value >= 300 && value <= 900)
  return candidates[0] ?? 0
}

function stripPageFurniture(text: string): string {
  return text
    .split('\n')
    .filter((line) => !/^\s*equifax\s+credit\s+report\b/i.test(line) && !/^\s*page\s+\d+\s+of\s+\d+\s*$/i.test(line))
    .join('\n')
}

function isSectionEnd(line: string): boolean {
  return /^(bank alerts|inquiries|public records|secured loans|collections)\b/i.test(line.trim())
}

function isCreditorLine(line: string): boolean {
  const trimmed = line.trim()
  if (trimmed.length < 3 || trimmed.length > 60) return false
  if (/account number|credit limit|equifax|page \d|narrative|rating code/i.test(trimmed)) return false
  return /^[A-Z0-9][A-Z0-9 .,&'/-]{2,}$/.test(trimmed) && /[A-Z]/.test(trimmed)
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
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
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
    const next = slice[index + 1] ?? ''
    if (isCreditorLine(line) && /account number/i.test(next)) {
      flush()
      inHistory = false
      current = { lender: line, lines: [line], incomplete: false }
      continue
    }
    if (/^account history\b/i.test(line)) inHistory = true
    const startsFragment = !inHistory && /^(?:account number|credit limit|high credit)\b/i.test(line)
    const currentComplete = Boolean(current?.lines.some((item) => /^(?:balance|rating code)\b/i.test(item) || /\bbalance\s+\$?\d/i.test(item)))
    if (startsFragment && (!current || currentComplete)) {
      flush()
      current = { lender: 'Not found', lines: [line], incomplete: true }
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

export function parseEquifaxConsumerReport(rawText: string): ParsedCreditReport {
  const normalized = normalizeOcr(rawText)
  const missing = missingPages(normalized)
  const score = readScore(normalized)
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
    const closed = Boolean(fields.closed)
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
      selectedByDefault: !paidOrClosed && type !== 'mortgage' && (balance ?? 0) > 0 && (monthlyPayment ?? 0) > 0,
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
      firstDelinquency: fields['first delinquency'] || null,
      historicalDelinquencies: history,
      paidOrClosed,
      exclusionReason: paidOrClosed ? 'Paid or closed with a $0 balance, so it is left out of monthly debts.' : null,
      incomplete: block.incomplete,
      ratingDescription: description || null,
    })
  })

  const warnings: string[] = []
  if (score === 0) warnings.push('The credit score was not found.')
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
