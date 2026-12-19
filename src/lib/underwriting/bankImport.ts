import { cloneUnderwritingInput } from './scenarios'
import type { UnderwritingInput } from './types'

export const SAMPLE_DATA_LABEL = 'Illustrative Sample Data (local only, no live bank connection)'
export const NET_PAYROLL_GROSS_UP_RATE = 0.3

export type BankTransaction = {
  date: string
  description: string
  amount: number
}

export type TransactionCategory =
  | 'payroll'
  | 'business_deposit'
  | 'housing'
  | 'auto_loan'
  | 'credit_card'
  | 'student_loan'
  | 'loc_payment'
  | 'other'

export type DetectedRecurringItem = {
  id: string
  category: TransactionCategory
  label: string
  monthlyAverage: number
  occurrences: number
  isIncome: boolean
  selectedByDefault: boolean
}

export type BankImportSummary = {
  totalRows: number
  skippedRows: number
  monthsCovered: number
  recurringItems: DetectedRecurringItem[]
  warnings: string[]
}

export type ParsedBankCsv = {
  transactions: BankTransaction[]
  totalRows: number
  skippedRows: number
  warnings: string[]
}

export type SampleBankDataset = {
  id: 'salaried' | 'self_employed'
  name: string
  label: typeof SAMPLE_DATA_LABEL
  csv: string
}

export type ApplyImportOptions = {
  grossUpNetPayroll?: boolean
}

const CATEGORY_RULES: { category: TransactionCategory; isIncome: boolean; patterns: RegExp[] }[] = [
  {
    category: 'payroll',
    isIncome: true,
    patterns: [/\bpayroll\b/i, /\bsalary\b/i, /\bdirect deposit\b/i, /\bpay deposit\b/i, /\bemployer\b/i],
  },
  {
    category: 'business_deposit',
    isIncome: true,
    patterns: [/\be-?transfer\b/i, /\binterac\b/i, /\bclient invoice\b/i, /\binvoice\b/i, /\bbusiness deposit\b/i],
  },
  {
    category: 'auto_loan',
    isIncome: false,
    patterns: [/\bauto\b/i, /\bcar finance\b/i, /\bvehicle\b/i, /\btoyota financial\b/i, /\bhonda financial\b/i],
  },
  {
    category: 'credit_card',
    isIncome: false,
    patterns: [/\bvisa\b/i, /\bmastercard\b/i, /\bamex\b/i, /\bamerican express\b/i],
  },
  {
    category: 'student_loan',
    isIncome: false,
    patterns: [/\bnslsc\b/i, /\bstudent loan\b/i, /\bosap\b/i],
  },
  {
    category: 'loc_payment',
    isIncome: false,
    patterns: [/\bloc\b/i, /\bline of credit\b/i, /\bheloc\b/i],
  },
  {
    category: 'housing',
    isIncome: false,
    patterns: [/\brent\b/i, /\bmortgage\b/i, /\bhousing\b/i],
  },
]

export const SAMPLE_BANK_DATASETS: SampleBankDataset[] = [
  {
    id: 'salaried',
    name: 'Sample Salaried (3-Month Payroll + Auto & Card Debts)',
    label: SAMPLE_DATA_LABEL,
    csv: [
      'date,description,amount',
      '2026-01-15,ACME PAYROLL DIRECT DEPOSIT,4200.00',
      '2026-02-15,ACME PAYROLL DIRECT DEPOSIT,4200.00',
      '2026-03-15,ACME PAYROLL DIRECT DEPOSIT,4200.00',
      '2026-01-20,TOYOTA FINANCIAL AUTO LOAN,-485.32',
      '2026-02-20,TOYOTA FINANCIAL AUTO LOAN,-485.32',
      '2026-03-20,TOYOTA FINANCIAL AUTO LOAN,-485.32',
      '2026-01-25,VISA PAYMENT,-220.00',
      '2026-02-25,VISA PAYMENT,-245.50',
      '2026-03-25,VISA PAYMENT,-210.00',
      '2026-01-28,GROCERY STORE,-186.40',
    ].join('\n'),
  },
  {
    id: 'self_employed',
    name: 'Sample Self-Employed (3-Month Business Deposits + LOC & Auto)',
    label: SAMPLE_DATA_LABEL,
    csv: [
      'date,description,amount',
      '2026-01-08,INTERAC E-TRANSFER CLIENT INVOICE,3100.00',
      '2026-01-22,BUSINESS DEPOSIT CLIENT INVOICE,2750.00',
      '2026-02-08,INTERAC E-TRANSFER CLIENT INVOICE,3400.00',
      '2026-02-22,BUSINESS DEPOSIT CLIENT INVOICE,2900.00',
      '2026-03-08,INTERAC E-TRANSFER CLIENT INVOICE,3250.00',
      '2026-03-22,BUSINESS DEPOSIT CLIENT INVOICE,3050.00',
      '2026-01-12,BUSINESS LINE OF CREDIT PAYMENT,-650.00',
      '2026-02-12,BUSINESS LINE OF CREDIT PAYMENT,-650.00',
      '2026-03-12,BUSINESS LINE OF CREDIT PAYMENT,-650.00',
      '2026-01-18,HONDA FINANCIAL AUTO LOAN,-412.75',
      '2026-02-18,HONDA FINANCIAL AUTO LOAN,-412.75',
      '2026-03-18,HONDA FINANCIAL AUTO LOAN,-412.75',
    ].join('\n'),
  },
]

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let quoted = false

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"'
        index += 1
      } else {
        quoted = !quoted
      }
      continue
    }
    if (char === ',' && !quoted) {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += char
  }
  cells.push(current.trim())
  return cells
}

function parseAmount(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  const negative = /^\(.*\)$/.test(trimmed) || trimmed.startsWith('-') || trimmed.endsWith('-')
  const cleaned = trimmed.replace(/[$,()\s]/g, '').replace(/^-/, '').replace(/-$/, '')
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return null
  }
  const value = Number(cleaned)
  if (!Number.isFinite(value)) {
    return null
  }
  return negative ? -value : value
}

function parseDate(raw: string): string | null {
  const trimmed = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const time = Date.parse(`${trimmed}T00:00:00Z`)
    return Number.isFinite(time) ? trimmed : null
  }
  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (slash) {
    const month = slash[1].padStart(2, '0')
    const day = slash[2].padStart(2, '0')
    const iso = `${slash[3]}-${month}-${day}`
    const time = Date.parse(`${iso}T00:00:00Z`)
    return Number.isFinite(time) ? iso : null
  }
  return null
}

function isHeader(cells: string[]): boolean {
  const joined = cells.map((cell) => cell.toLowerCase()).join(',')
  return joined.includes('date') && joined.includes('description') && joined.includes('amount')
}

export function parseBankTransactionsCsv(csvText: string): ParsedBankCsv {
  const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/)
  const transactions: BankTransaction[] = []
  const warnings: string[] = []
  let totalRows = 0
  let skippedRows = 0
  let sawHeader = false

  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim()
    if (!line) {
      continue
    }
    const cells = splitCsvLine(line)
    if (!sawHeader && isHeader(cells)) {
      sawHeader = true
      continue
    }
    totalRows += 1
    if (cells.length < 3) {
      skippedRows += 1
      warnings.push(`Row ${index + 1} was skipped because it does not have date, description, and amount.`)
      continue
    }
    const date = parseDate(cells[0])
    const description = cells[1].replace(/^"|"$/g, '').trim()
    const amount = parseAmount(cells[2])
    if (!date || !description || amount === null) {
      skippedRows += 1
      warnings.push(`Row ${index + 1} was skipped because the date, description, or amount could not be read.`)
      continue
    }
    transactions.push({ date, description, amount })
  }

  return { transactions, totalRows, skippedRows, warnings }
}

export function classifyBankTransaction(description: string, amount: number): TransactionCategory {
  for (const rule of CATEGORY_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(description))) {
      if (rule.isIncome && amount <= 0) {
        continue
      }
      if (!rule.isIncome && amount >= 0) {
        continue
      }
      return rule.category
    }
  }
  return 'other'
}

function monthKey(date: string): string {
  return date.slice(0, 7)
}

function monthsCovered(transactions: BankTransaction[]): number {
  if (transactions.length === 0) {
    return 1
  }
  const dates = transactions.map((item) => item.date).sort()
  const start = dates[0]
  const end = dates[dates.length - 1]
  const startYear = Number(start.slice(0, 4))
  const startMonth = Number(start.slice(5, 7))
  const endYear = Number(end.slice(0, 4))
  const endMonth = Number(end.slice(5, 7))
  const inclusiveMonths = (endYear - startYear) * 12 + (endMonth - startMonth) + 1
  return Math.max(1, inclusiveMonths)
}

function normalizeLabel(description: string): string {
  return description.replace(/\s+/g, ' ').trim()
}

export function analyzeBankTransactions(transactions: BankTransaction[]): BankImportSummary {
  const months = monthsCovered(transactions)
  const groups = new Map<
    string,
    { category: TransactionCategory; label: string; total: number; occurrences: number; months: Set<string> }
  >()

  for (const transaction of transactions) {
    const category = classifyBankTransaction(transaction.description, transaction.amount)
    if (category === 'other') {
      continue
    }
    const label = normalizeLabel(transaction.description)
    const key = `${category}:${label.toLowerCase()}`
    const current = groups.get(key) ?? {
      category,
      label,
      total: 0,
      occurrences: 0,
      months: new Set<string>(),
    }
    current.total += Math.abs(transaction.amount)
    current.occurrences += 1
    current.months.add(monthKey(transaction.date))
    groups.set(key, current)
  }

  const recurringItems: DetectedRecurringItem[] = []
  for (const group of groups.values()) {
    const recurring = group.occurrences >= 2 || group.months.size >= 2
    if (!recurring) {
      continue
    }
    const isIncome = group.category === 'payroll' || group.category === 'business_deposit'
    recurringItems.push({
      id: `${group.category}:${group.label.toLowerCase()}`,
      category: group.category,
      label: group.label,
      monthlyAverage: Math.round((group.total / months) * 100) / 100,
      occurrences: group.occurrences,
      isIncome,
      selectedByDefault: true,
    })
  }

  recurringItems.sort((left, right) => Number(right.isIncome) - Number(left.isIncome) || left.label.localeCompare(right.label))

  const warnings: string[] = []
  if (transactions.length === 0) {
    warnings.push('No readable transactions were found.')
  }
  if (recurringItems.length === 0 && transactions.length > 0) {
    warnings.push('No recurring payroll, business deposits, or debt payments were detected.')
  }

  return {
    totalRows: transactions.length,
    skippedRows: 0,
    monthsCovered: months,
    recurringItems,
    warnings,
  }
}

export function summarizeBankCsv(csvText: string): BankImportSummary {
  const parsed = parseBankTransactionsCsv(csvText)
  const analyzed = analyzeBankTransactions(parsed.transactions)
  return {
    ...analyzed,
    totalRows: parsed.totalRows,
    skippedRows: parsed.skippedRows,
    warnings: [...parsed.warnings, ...analyzed.warnings],
  }
}

export function annualizeImportedIncome(monthlyAverage: number, grossUpNetPayroll: boolean): number {
  const annualNet = Math.max(0, monthlyAverage) * 12
  if (!grossUpNetPayroll) {
    return Math.round(annualNet * 100) / 100
  }
  return Math.round((annualNet / (1 - NET_PAYROLL_GROSS_UP_RATE)) * 100) / 100
}

export function applySelectedImportItems(
  baseInput: UnderwritingInput,
  selectedItems: DetectedRecurringItem[],
  options: ApplyImportOptions = {},
): UnderwritingInput {
  const next = cloneUnderwritingInput(baseInput)
  const incomeItems = selectedItems.filter((item) => item.isIncome)
  const debtItems = selectedItems.filter((item) => !item.isIncome)

  if (incomeItems.length > 0) {
    const monthlyIncome = incomeItems.reduce((sum, item) => sum + item.monthlyAverage, 0)
    const annualIncome = annualizeImportedIncome(monthlyIncome, options.grossUpNetPayroll === true)
    next.borrower.primaryGrossAnnualIncome = annualIncome
    if (next.borrower.employmentStatus === 'self_employed') {
      next.selfEmployed.bTierStatedIncome = annualIncome
    }
  }

  if (debtItems.length > 0) {
    next.borrower.monthlyOtherDebts = Math.round(debtItems.reduce((sum, item) => sum + item.monthlyAverage, 0) * 100) / 100
  }

  return next
}
