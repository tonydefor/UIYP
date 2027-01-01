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

function footerText(text: string): string {
  return text
    .replace(/\bpa[gq]e\b/gi, 'page')
    .replace(/\bpage\s*\n\s*/gi, 'page ')
    .replace(/\bof\s*\n\s*/gi, 'of ')
    .replace(/\bof\s+[lI](\d)\b/g, 'of 1$1')
    .replace(/\bof\s+(\d)\s+(\d)\b/g, 'of $1$2')
}

function pageFromFooterToken(raw: string, gluedOf: boolean, total: number): number | null {
  const value = Number(raw)
  if (!Number.isFinite(value)) return null
  if (gluedOf && value > total && raw.endsWith('0')) {
    const page = Number(raw.slice(0, -1))
    return page >= 1 && page <= total ? page : null
  }
  return value >= 1 && value <= total ? value : null
}

function pageNumbers(text: string): { printed: number[]; total: number | null } {
  const printed: number[] = []
  let total: number | null = null
  const pattern = /page\s+(\d+)\s*(0f|of)\s*(\d+)|page\s+(\d+)\s+of\s+(\d+)/gi
  for (const match of footerText(text).matchAll(pattern)) {
    const totalToken = match[3] ?? match[5]
    const nextTotal = Number(totalToken)
    if (!Number.isFinite(nextTotal) || nextTotal < 1) continue
    total = nextTotal
    const raw = match[1] ?? match[4]
    const glued = Boolean(match[2])
    const page = pageFromFooterToken(raw, glued, nextTotal)
    if (page) printed.push(page)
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

function readScore(text: string, confirmedScore?: number, scoreConfidence?: number): number {
  const first = readEquifaxScoreCandidate(text)
  if (confirmedScore && confirmedScore >= 300 && confirmedScore <= 900) {
    if ((scoreConfidence ?? 0) >= 90 || confirmedScore === first) return confirmedScore
  }
  if (!confirmedScore && first >= 300 && /^\s*\d{3}\s*$/m.test(text)) return first
  return 0
}

function amountReading(raw: string | undefined): { value: number | null; suspect: boolean; likely: number | null; shown: string } {
  const shown = (raw ?? '').trim()
  const value = money(shown || null)
  if (value === null || /\$/.test(shown)) return { value, suspect: false, likely: null, shown }
  const digits = shown.replace(/[^0-9]/g, '')
  let likely: number | null = null
  if (digits.startsWith('5') && digits.length >= 2) {
    likely = digits === '50' ? 0 : Number(digits.slice(1))
  }
  return { value, suspect: true, likely, shown }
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

function lettersOnly(value: string): string {
  return value.toLowerCase().replace(/[^a-z]/g, '')
}

function editDistance(left: string, right: string): number {
  const rows = Array.from({ length: left.length + 1 }, (_, index) => index)
  for (let column = 1; column <= right.length; column += 1) {
    let previous = rows[0]
    rows[0] = column
    for (let row = 1; row <= left.length; row += 1) {
      const current = rows[row]
      const cost = left[row - 1] === right[column - 1] ? 0 : 1
      rows[row] = Math.min(rows[row] + 1, rows[row - 1] + 1, previous + cost)
      previous = current
    }
  }
  return rows[left.length]
}

function fuzzyLabel(line: string, label: string, maxDistance: number): boolean {
  const words = line.toLowerCase().replace(/[^a-z\s]/g, ' ').trim().split(/\s+/).filter(Boolean)
  const target = lettersOnly(label)
  for (let index = 0; index < words.length; index += 1) {
    const joined = lettersOnly(words.slice(index, index + label.split(' ').length).join(''))
    if (joined && editDistance(joined, target) <= maxDistance) return true
  }
  return false
}

function isAccountNumberLine(line: string): boolean {
  if (/rating\s+code\s+description|account\s+history|account\s+review/i.test(line)) return false
  const account = fuzzyLabel(line, 'account number', 2)
  const member = fuzzyLabel(line, 'member number', 2)
  const accountLike = /accou?n|accnt/i.test(line.replace(/[^a-z]/gi, ''))
  return account || (member && accountLike && /\*{2,}|\d{3,}/.test(line))
}

function isFieldRow(line: string): boolean {
  if (/rating\s+code\s+description|account\s+history|account\s+review/i.test(line)) return false
  return (
    isAccountNumberLine(line) ||
    isRatingCodeRow(line) ||
    /^(?:balance|opened|payment|actual payment|date of account|credit limit|high credit|member number|association code|phone|closed|last payment|past due|narrative)\b/i.test(line)
  )
}

function isAccountReviewLine(line: string): boolean {
  return /account\s*review/i.test(line) || /has been reviewed/i.test(line) || /reviewed\s+over/i.test(line)
}

function isRatingCodeRow(line: string): boolean {
  if (/description|history|review/i.test(line)) return false
  return fuzzyLabel(line, 'rating code', 1) || /^rating\s+code\b/i.test(line)
}

function lenderFromPrevious(line: string | undefined): { lender: string; needsCheck: boolean } {
  if (!line || isAccountNumberLine(line) || isAccountReviewLine(line) || isRatingCodeRow(line)) {
    return { lender: 'Lender not readable', needsCheck: true }
  }
  const cleaned = cleanLender(line)
  const letters = cleaned.replace(/[^A-Za-z]/g, '')
  const upper = letters.replace(/[^A-Z]/g, '').length
  if (cleaned.length >= 3 && cleaned.length <= 40 && letters.length > 0 && upper / letters.length >= 0.6) {
    return { lender: cleaned, needsCheck: true }
  }
  return { lender: 'Lender not readable', needsCheck: true }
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

function ratingTokenFromBlock(block: string): string {
  const joined = block.replace(/\brating\s*\n\s*code\b/gi, 'Rating Code')
  const labeled = joined.match(/rating\s+code\s*[:-]?\s*([RIOM]|[l|0])?\s*([0-9])/i)
  if (labeled) return `${labeled[1] ?? ''}${labeled[2]}`.trim()
  const standalone = joined.match(/(?:^|\n)\s*([RIOM][0-9])\s*(?:\n|$)/i)
  return standalone?.[1] ?? ''
}

function ratingFromAccount(lender: string, description: string, narrative: string, historyClean: boolean): CreditRatingCode | null {
  const text = `${lender} ${description} ${narrative}`.toLowerCase()
  const prefix = /mortgage/.test(text) ? 'M' : /installment|auto|vehicle|car/.test(text) ? 'I' : /open/.test(text) ? 'O' : /revolving|visa|mastercard|credit card/.test(text) ? 'R' : null
  if (!prefix) return null
  const status = `${description} ${narrative}`.toLowerCase()
  if (/written off|collection|bad debt/.test(status)) return { raw: `${prefix}9`, prefix, rating: 9 }
  if (/paid as agreed|pays as agreed|up to date|clean history|no late/.test(status) || historyClean) {
    return { raw: `${prefix}1`, prefix, rating: 1 }
  }
  return null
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

function splitAccounts(text: string): { lender: string; body: string; incomplete: boolean; lenderNeedsCheck: boolean }[] {
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line && !isJunkLine(line))
  const start = lines.findIndex((line) => /^accounts$/i.test(line))
  const slice = start >= 0 ? lines.slice(start + 1) : lines
  const blocks: { lender: string; body: string; incomplete: boolean; lenderNeedsCheck: boolean }[] = []
  let current: { lender: string; lines: string[]; incomplete: boolean; lenderNeedsCheck: boolean } | null = null
  let inHistory = false
  let afterReview = false

  const flush = () => {
    if (current && current.lines.length > 0) {
      blocks.push({
        lender: current.lender,
        body: current.lines.join('\n'),
        incomplete: current.incomplete,
        lenderNeedsCheck: current.lenderNeedsCheck,
      })
    }
    current = null
  }

  for (let index = 0; index < slice.length; index += 1) {
    const line = slice[index]
    if (isPageFurnitureLine(line)) continue
    if (isSectionEnd(line)) {
      flush()
      break
    }
    const nextLines = slice.slice(index + 1, index + 4)
    if (isCreditorLine(line) && nextLines.some((item) => isAccountNumberLine(item))) {
      flush()
      inHistory = false
      afterReview = false
      current = { lender: cleanLender(line), lines: [line], incomplete: false, lenderNeedsCheck: false }
      continue
    }
    if (isAccountReviewLine(line)) {
      if (current) current.lines.push(line)
      flush()
      inHistory = false
      afterReview = true
      continue
    }
    if (/^account history\b/i.test(line) || fuzzyLabel(line, 'account history', 2)) inHistory = true
    const startsAccount = isAccountNumberLine(line)
    if (afterReview && current === null && (startsAccount || isFieldRow(line))) {
      const previous = lenderFromPrevious(slice[index - 1])
      current = { lender: previous.lender, lines: [line], incomplete: true, lenderNeedsCheck: true }
      afterReview = false
      inHistory = false
      continue
    }
    const repeatedField = !inHistory && /^(?:rating code(?!\s+description)|balance|opened)\b/i.test(line)
    const fragmentStart = !inHistory && /^(?:payment|actual payment|date of account|credit limit|high credit)\b/i.test(line)
    const currentHas = (label: RegExp) => Boolean(current?.lines.some((item) => label.test(item)))
    if (startsAccount && current && current.lines.some((item) => isAccountNumberLine(item))) {
      flush()
      const previous = lenderFromPrevious(slice[index - 1])
      current = { lender: previous.lender, lines: [line], incomplete: true, lenderNeedsCheck: true }
      continue
    }
    if (repeatedField && current && currentHas(/^(?:rating code|balance|opened)\b/i) && currentHas(new RegExp(`^${line.match(/^(?:rating code|balance|opened)/i)?.[0] ?? 'rating code'}\\b`, 'i'))) {
      flush()
      current = { lender: 'Lender not readable', lines: [line], incomplete: true, lenderNeedsCheck: true }
      continue
    }
    if (!current && (startsAccount || fragmentStart || /^(?:balance|rating code)\b/i.test(line))) {
      const previous = lenderFromPrevious(slice[index - 1])
      current = { lender: previous.lender, lines: [line], incomplete: true, lenderNeedsCheck: true }
      continue
    }
    if (fragmentStart && current && currentHas(/^(?:payment|rating code|balance)\b/i) && currentHas(/account\s+number|balance|rating code/i) && !currentHas(/account\s+number/i) === false && currentHas(/rating code/i)) {
      flush()
      current = { lender: 'Lender not readable', lines: [line], incomplete: true, lenderNeedsCheck: true }
      continue
    }
    if (current) current.lines.push(line)
  }
  flush()
  return blocks.flatMap((block) => {
    const lines = block.body.split('\n')
    const ratingIndexes = lines.map((line, index) => (isRatingCodeRow(line) ? index : -1)).filter((index) => index >= 0)
    if (ratingIndexes.length < 2) return [block]
    const splitAt = lines.findIndex((line, index) => index > ratingIndexes[0] && (isAccountNumberLine(line) || isRatingCodeRow(line) || /^(?:balance|opened|payment)\b/i.test(line)))
    if (splitAt < 0) return [block]
    return [
      { ...block, body: lines.slice(0, splitAt).join('\n') },
      { lender: 'Lender not readable', body: lines.slice(splitAt).join('\n'), incomplete: true, lenderNeedsCheck: true },
    ]
  })
}

function historicalEntries(block: string, prefix: string | null): { date: string; rate: string }[] {
  const lines = block.split('\n')
  const start = lines.findIndex((line) => /historical\s+delinquenc|account\s+history/i.test(line))
  if (start < 0) return []
  const section: string[] = []
  for (let index = start; index < lines.length; index += 1) {
    if (index > start && /account\s+review|has been reviewed/i.test(lines[index])) break
    section.push(lines[index])
  }
  const entries: { date: string; rate: string }[] = []
  for (const match of section.join(' ').matchAll(/\b(20\d{2}-\d{2}-\d{2})\s*:?\s*([RIOM0]\s*[0-9]|[0-9])\b/gi)) {
    const raw = match[2].toUpperCase().replace(/\s+/g, '').replace(/^0(?=\d)/, 'O')
    if (/^[RIOM][0-9]$/.test(raw)) entries.push({ date: match[1], rate: raw })
    else if (/^[0-9]$/.test(raw) && prefix) entries.push({ date: match[1], rate: `${prefix}${raw}` })
  }
  return entries
}

function paymentFromBlock(block: string): string | undefined {
  for (const rawLine of block.split('\n')) {
    const line = rawLine.replace(/p\s*a\s*y\s*m\s*e\s*n\s*t/gi, 'Payment')
    const labels = [...line.matchAll(/(?<!(?:actual|last)\s+)\bpayment\b/gi)]
    for (const label of labels) {
      if (label.index === undefined) continue
      const rest = line.slice(label.index + label[0].length).replace(/^\s*[:-]?\s*/, '')
      if (/^actual\b/i.test(rest)) return undefined
      const cut = rest.search(/\b(?:actual payment|association code|date of account|rating code|narrative|closed|opened)\b/i)
      const sameLine = (cut >= 0 ? rest.slice(0, cut) : rest).replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
      const candidate = sameLine.replace(/\bS\s*(?=\d)/, '$').trim()
      if (/\$?\s*\d/.test(candidate)) return candidate
      return undefined
    }
  }
  return undefined
}

function isPageFurnitureLine(line: string): boolean {
  return /page\s+\d+/i.test(line) || /credit\s+report/i.test(line) || /request\s+date/i.test(line)
}

export function parseEquifaxConsumerReport(rawText: string, confirmedScore?: number, scoreConfidence?: number): ParsedCreditReport {
  const normalized = normalizeOcr(rawText)
  const missing = missingPages(normalized)
  const score = readScore(normalized, confirmedScore, scoreConfidence)
  const dateMatch = normalized.match(/request date\s+(\d{4}-\d{2}-\d{2})/i)
  const cleaned = stripPageFurniture(normalized)
  const blocks = splitAccounts(cleaned)
  const tradelines: CreditTradeline[] = []

  blocks.forEach((block, index) => {
    const fields = fieldsFrom(block.body)
    const description = fields['rating code description'] ?? ''
    const narrative = fields.narrative ?? ''
    const ratingText = fields['rating code'] || ratingTokenFromBlock(block.body)
    let resolved = resolveRating(ratingText, description)
    const frequency = frequencyOf(`${narrative} ${description} ${block.body}`)
    const paymentRead = amountReading(paymentFromBlock(block.body))
    const balanceRead = amountReading(fields.balance)
    const highRead = amountReading(fields['high credit'])
    const limitRead = amountReading(fields['credit limit'])
    const pastDueRead = amountReading(fields['past due'])
    const paymentAmount = paymentRead.value
    const balance = balanceRead.value
    const closed = Boolean(readDate(fields.closed))
    const paidDespiteBalance = /account paid/i.test(narrative) && closed
    const paidOrClosed = paidDespiteBalance || (balance === 0 && (closed || /paid/i.test(narrative) || resolved.rating.rating === 1))
    const monthlyPayment = paymentAmount === null ? null : monthlyFrom(paymentAmount, frequency ?? 'monthly')
    const type = typeOf(block.lender, description, resolved.rating.raw ? resolved.rating : resolved.suggested ?? resolved.rating)
    let history = historicalEntries(block.body, resolved.rating.prefix ?? resolved.suggested?.prefix ?? null)
    if (!resolved.rating.raw) {
      const inferred = ratingFromAccount(block.lender, description, narrative, history.length === 0 && /account\s+history|paid as agreed|no late/i.test(block.body))
      if (inferred) resolved = { rating: inferred, suggested: null }
      history = historicalEntries(block.body, resolved.rating.prefix)
    }
    const checkNotes: string[] = []
    const flagAmount = (label: string, reading: { value: number | null; suspect: boolean; likely: number | null; shown: string }) => {
      if (!reading.suspect || reading.value === null) return
      const likely = reading.likely === null ? '' : ` It may be $${reading.likely.toLocaleString('en-CA')}.`
      checkNotes.push(`${label} was read as ${reading.shown} without a dollar sign.${likely} Check this amount.`)
    }
    flagAmount('Balance', balanceRead)
    flagAmount('Payment', paymentRead)
    flagAmount('High credit', highRead)
    flagAmount('Credit limit', limitRead)
    flagAmount('Past due', pastDueRead)
    if (paidDespiteBalance && (balance ?? 0) > 0) {
      checkNotes.push('The narrative says Account paid and a Closed date is present. This account is left out until you check the balance.')
    }
    const highCredit = highRead.value
    if (paymentAmount !== null && balance !== null && paymentAmount > balance && (highCredit === null || paymentAmount > highCredit)) {
      checkNotes.push('The payment is larger than the balance and high credit allow. Check this payment.')
    }
    tradelines.push({
      id: `${type}:${block.lender.toLowerCase()}:${index}`,
      lender: block.lender,
      type,
      balance,
      creditLimit: limitRead.value ?? undefined,
      monthlyPayment,
      paymentEstimated: false,
      status: resolved.rating.rating === 9 || resolved.suggested?.rating === 9 ? 'collection' : 'current',
      selectedByDefault: !paidOrClosed && type !== 'mortgage' && (balance ?? 0) > 0,
      highCredit,
      pastDueAmount: pastDueRead.value,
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
      exclusionReason: paidOrClosed
        ? paidDespiteBalance && (balance ?? 0) > 0
          ? 'Account paid with a Closed date, so it is left out until the balance is checked.'
          : 'Paid or closed with a $0 balance, so it is left out of monthly debts.'
        : null,
      incomplete: block.incomplete,
      lenderNeedsCheck: block.lenderNeedsCheck,
      ratingDescription: description || null,
      checkNotes,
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
  if (missing.length > 0) {
    warnings.push(`Missing printed pages: ${missing.join(', ')}.`)
    warnings.push('Some accounts may be missing.')
  }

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
