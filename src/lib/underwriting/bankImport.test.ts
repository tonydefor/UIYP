import { describe, expect, it } from 'vitest'
import {
  SAMPLE_BANK_DATASETS,
  SAMPLE_DATA_LABEL,
  analyzeBankTransactions,
  applySelectedImportItems,
  parseBankTransactionsCsv,
  summarizeBankCsv,
} from './bankImport'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'

const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input

describe('parseBankTransactionsCsv', () => {
  it('reads quoted descriptions, currency signs, and optional headers', () => {
    const parsed = parseBankTransactionsCsv(
      ['date,description,amount', '2026-01-15,"PAYROLL, ACME INC","$4,200.00"', '2026-02-15,"PAYROLL, ACME INC","$4,200.00"'].join(
        '\n',
      ),
    )
    expect(parsed.transactions).toHaveLength(2)
    expect(parsed.transactions[0]).toEqual({
      date: '2026-01-15',
      description: 'PAYROLL, ACME INC',
      amount: 4200,
    })
    expect(parsed.skippedRows).toBe(0)
  })

  it('skips blank and malformed rows and records warnings', () => {
    const parsed = parseBankTransactionsCsv(
      ['2026-01-15,VISA PAYMENT,-220.00', '', 'not-a-row', '2026-02-01,BAD AMOUNT,abc', '2026-02-15,VISA PAYMENT,(220.00)'].join(
        '\n',
      ),
    )
    expect(parsed.transactions).toHaveLength(2)
    expect(parsed.transactions[1].amount).toBe(-220)
    expect(parsed.skippedRows).toBe(2)
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(2)
  })
})

describe('analyzeBankTransactions', () => {
  it('averages the salaried sample across three months and classifies payroll, auto, and card debts', () => {
    const sample = SAMPLE_BANK_DATASETS.find((item) => item.id === 'salaried')!
    expect(sample.label).toBe(SAMPLE_DATA_LABEL)
    const summary = summarizeBankCsv(sample.csv)
    expect(summary.monthsCovered).toBe(3)
    expect(summary.recurringItems.map((item) => item.category)).toEqual(['payroll', 'auto_loan', 'credit_card'])
    expect(summary.recurringItems[0].monthlyAverage).toBe(4200)
    expect(summary.recurringItems[1].monthlyAverage).toBe(485.32)
    expect(summary.recurringItems[2].monthlyAverage).toBeCloseTo(225.17, 2)
  })

  it('classifies self-employed business deposits, LOC payments, and auto loans', () => {
    const sample = SAMPLE_BANK_DATASETS.find((item) => item.id === 'self_employed')!
    const summary = summarizeBankCsv(sample.csv)
    expect(summary.monthsCovered).toBe(3)
    expect(summary.recurringItems.filter((item) => item.category === 'business_deposit')).toHaveLength(2)
    expect(summary.recurringItems.some((item) => item.category === 'loc_payment')).toBe(true)
    expect(summary.recurringItems.some((item) => item.category === 'auto_loan')).toBe(true)
    const income = summary.recurringItems.filter((item) => item.isIncome).reduce((sum, item) => sum + item.monthlyAverage, 0)
    expect(income).toBe(6150)
  })

  it('ignores one-off other spending when building recurring items', () => {
    const parsed = parseBankTransactionsCsv(SAMPLE_BANK_DATASETS[0].csv)
    const summary = analyzeBankTransactions(parsed.transactions)
    expect(summary.recurringItems.some((item) => item.label.includes('GROCERY'))).toBe(false)
  })
})

describe('applySelectedImportItems', () => {
  it('does not mutate the base profile and applies only the selected items', () => {
    const summary = summarizeBankCsv(SAMPLE_BANK_DATASETS[0].csv)
    const selected = summary.recurringItems.filter((item) => item.category !== 'credit_card')
    const next = applySelectedImportItems(toronto, selected)
    expect(toronto.borrower.primaryGrossAnnualIncome).toBe(128_000)
    expect(toronto.borrower.monthlyOtherDebts).toBe(400)
    expect(next).not.toBe(toronto)
    expect(next.borrower.primaryGrossAnnualIncome).toBe(50_400)
    expect(next.borrower.monthlyOtherDebts).toBe(485.32)

    const report = buildUnderwritingReport(next)
    expect(report.incomeBreakdown.aTierAnnualIncome).toBe(50_400 + 92_000)
    expect(report.ratios.tdsPercent).not.toBe(buildUnderwritingReport(toronto).ratios.tdsPercent)
  })

  it('can gross up net payroll deposits with the labeled illustrative tax factor', () => {
    const summary = summarizeBankCsv(SAMPLE_BANK_DATASETS[0].csv)
    const payroll = summary.recurringItems.filter((item) => item.category === 'payroll')
    const next = applySelectedImportItems(toronto, payroll, { grossUpNetPayroll: true })
    expect(next.borrower.primaryGrossAnnualIncome).toBeCloseTo(50_400 / 0.7, 2)
    expect(next.borrower.monthlyOtherDebts).toBe(400)
  })
})
