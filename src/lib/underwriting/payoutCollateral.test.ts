import { describe, expect, it } from 'vitest'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import {
  applyCreditReportToProfile,
  markLowConfidence,
  parseCreditReportInput,
  parseRatingCode,
  ratingCodeMeaning,
  redactSin,
} from './creditReport'
import { markDebtPaidOut, replaceImportedDebts } from './debts'
import { summarizeCollateral } from './collateral'
import { defaultProduct } from './defaults'
import type { DebtItem } from './types'

const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
const heloc = SAMPLE_PRESETS.find((preset) => preset.input.product.product === 'heloc')!.input

const documentReport = [
  'Equifax Canada',
  'Report date: 2026-03-01',
  'Credit score: 701',
  'Creditor: Northwind Visa',
  'Account type: credit card',
  'Credit limit: 8000',
  'Balance: 2000',
  'Monthly payment: 60',
  'Past due: 120',
  '30 days late: 1',
  '60 days late: 0',
  '90 days late: 0',
  'Payment history: 30 days late once',
  'Rating code: R2',
  'Creditor: Lakeshore Auto',
  'Account type: auto loan',
  'High credit: 18000',
  'Balance: 9000',
  'Monthly payment: 310',
  'Past due: 0',
  'Rating code: I1',
  'SIN 123-456-789',
].join('\n')

function cardDebt(overrides: Partial<DebtItem> = {}): DebtItem {
  return {
    id: 'credit:credit_card:northwind visa',
    label: 'Northwind Visa',
    kind: 'revolving',
    monthlyPayment: 200,
    balance: 4000,
    countsInGds: false,
    includedInDebtService: true,
    paidOut: false,
    payoutFunding: null,
    source: 'credit_import',
    importKey: 'credit_card:northwind visa',
    ...overrides,
  }
}

describe('credit document parsing', () => {
  it('reads limits, balances, delinquency, and rating codes from a document layout', () => {
    const report = parseCreditReportInput(documentReport)
    const card = report.tradelines.find((item) => item.lender === 'Northwind Visa')
    expect(report.creditScore).toBe(701)
    expect(card?.creditLimit).toBe(8000)
    expect(card?.balance).toBe(2000)
    expect(card?.pastDueAmount).toBe(120)
    expect(card?.late30Count).toBe(1)
    expect(card?.ratingCode.raw).toBe('R2')
    expect(ratingCodeMeaning(card!.ratingCode)).toContain('2 payments past due')
    expect(report.tradelines.find((item) => item.lender === 'Lakeshore Auto')?.ratingCode.raw).toBe('I1')
  })

  it('reads a tabular credit layout and suggests an OCR installment rating without applying it', () => {
    const tabular = parseCreditReportInput(
      [
        'Equifax Canada',
        'Credit score: 640',
        'Creditor | Type | Limit | Balance | Payment | Past due | 30 | 60 | 90 | History | Rating',
        'Harbour Card | credit card |  | 2400 | 72 | 180 | 2 | 1 | 0 | 111321000 | R3',
        'Lakeshore Auto | auto loan | 18000 | 9000 | 310 | 0 | 0 | 0 | 0 | 111111111 | I1',
      ].join('\n'),
    )
    const card = tabular.tradelines.find((item) => item.lender === 'Harbour Card')
    expect(card?.creditLimit).toBeUndefined()
    expect(card?.pastDueAmount).toBe(180)
    expect(card?.late30Count).toBe(2)
    expect(card?.ratingCode.raw).toBe('R3')
    expect(card?.paymentHistory).toBe('111321000')

    const ocr = markLowConfidence(
      parseCreditReportInput(
        ['Creditor: Lakeshore Auto', 'Account type: auto loan', 'Balance: 9000', 'Rating code: 11'].join('\n'),
      ),
      ['Creditor: Lakeshore Auto', 'Account type: auto loan', 'Balance: 9000', 'Rating code: 11'].join('\n'),
    )
    expect(ocr.tradelines[0]?.ratingCode.raw).toBeNull()
    expect(ocr.tradelines[0]?.suggestedRating?.raw).toBe('I1')
  })

  it('reads a document layout even when the extracted text is one line', () => {
    const report = parseCreditReportInput(documentReport.replaceAll('\n', ' '))
    expect(report.tradelines.find((item) => item.lender === 'Northwind Visa')?.balance).toBe(2000)
    expect(report.tradelines.find((item) => item.lender === 'Lakeshore Auto')?.monthlyPayment).toBe(310)
  })

  it('leaves missing rating and past-due values unknown', () => {
    const report = parseCreditReportInput(
      ['Creditor: Quiet Card', 'Account type: credit card', 'Balance: 500', 'Credit limit: 1000'].join('\n'),
    )
    const card = report.tradelines[0]
    expect(card?.pastDueAmount).toBeNull()
    expect(card?.late30Count).toBeNull()
    expect(card?.ratingCode.raw).toBeNull()
    expect(card?.paymentEstimated).toBe(true)
    expect(card?.monthlyPayment).toBe(15)
  })

  it('parses rating codes and redacts a SIN from preview text', () => {
    expect(parseRatingCode('Rating I1').raw).toBe('I1')
    expect(parseRatingCode('M4').prefix).toBe('M')
    expect(parseRatingCode('no rating').raw).toBeNull()
    const redacted = redactSin('Borrower SIN 123 456 789 and card')
    expect(redactSin('Payment history 111321000').redacted).toBe(false)
    expect(redacted.redacted).toBe(true)
    expect(redacted.text).not.toContain('123')
    expect(redacted.text).toContain('[SIN redacted]')
    const report = parseCreditReportInput(documentReport)
    expect(report.warnings.some((warning) => warning.includes('Social Insurance Number'))).toBe(true)
  })

  it('replaces the same imported debts on re-import', () => {
    const report = parseCreditReportInput(documentReport)
    const selected = report.tradelines.map((item) => item.id)
    const once = applyCreditReportToProfile(toronto, report, selected, 'borrower')
    const twice = applyCreditReportToProfile(once, report, selected, 'borrower')
    expect(once.debts?.filter((item) => item.source === 'credit_import')).toHaveLength(2)
    expect(twice.debts?.filter((item) => item.source === 'credit_import')).toHaveLength(2)
    expect(twice.borrower.monthlyOtherDebts).toBe(once.borrower.monthlyOtherDebts)
  })
})

describe('debt payouts', () => {
  it('shows TDS before and after a paid-out debt and does not change the credit score', () => {
    const withDebt = replaceImportedDebts(toronto, [cardDebt()])
    const before = buildUnderwritingReport(withDebt)
    const paid = markDebtPaidOut(withDebt, cardDebt().id, true, 'borrower_funds')
    const after = buildUnderwritingReport(paid)
    expect(paid.borrower.creditScore).toBe(toronto.borrower.creditScore)
    expect(after.debtPayout.before.tdsPercent).toBeGreaterThan(after.debtPayout.after.tdsPercent)
    expect(after.ratios.tdsPercent).toBe(after.debtPayout.after.tdsPercent)
    expect(before.ratios.tdsPercent).toBe(after.debtPayout.before.tdsPercent)
    expect(after.debtPayout.totalPayoutBalance).toBe(4000)
  })

  it('warns when loan proceeds cannot cover the payout', () => {
    const loan = defaultProduct('unsecured_loan', toronto)
    const withDebt = replaceImportedDebts(loan, [cardDebt({ balance: 80_000, monthlyPayment: 200 })])
    const paid = markDebtPaidOut(withDebt, cardDebt().id, true, 'loan_proceeds')
    const report = buildUnderwritingReport(paid)
    expect(report.debtPayout.proceedsShortfall).toBeGreaterThan(0)
    expect(report.warnings.some((warning) => warning.includes('short'))).toBe(true)
  })

  it('does not count a refinanced mortgage twice when it is marked paid out', () => {
    const refinance = {
      ...toronto,
      product: {
        product: 'mortgage' as const,
        purpose: 'refinance' as const,
        requestedAmount: 400_000,
        downPayment: 0,
        contractAnnualRate: 0.0489,
        amortizationYears: 25,
      },
    }
    const baseline = buildUnderwritingReport(refinance)
    const paid = markDebtPaidOut(refinance, 'housing:refinance-mortgage', true, 'loan_proceeds')
    const report = buildUnderwritingReport(paid)
    expect(report.ratios.tdsPercent).toBe(baseline.ratios.tdsPercent)
    expect(report.ratios.gdsPercent).toBe(baseline.ratios.gdsPercent)
    expect(paid.debts?.find((item) => item.id === 'housing:refinance-mortgage')?.includedInDebtService).toBe(false)
  })
})

describe('collateral', () => {
  it('adds pledged assets into total value, liens, equity, and loan-to-value', () => {
    const withExtra = {
      ...heloc,
      collateral: [
        {
          id: 'collateral:extra-1',
          kind: 'real_estate' as const,
          description: 'Cottage',
          estimatedValue: 300_000,
          lienBalance: 50_000,
          lienMonthlyPayment: null,
          sourceOfTruth: 'additional' as const,
        },
      ],
    }
    const summary = summarizeCollateral(withExtra, 100_000)
    const base = summarizeCollateral(heloc, 100_000)
    expect(summary.totalValue).toBe(base.totalValue + 300_000)
    expect(summary.totalLiens).toBe(base.totalLiens + 50_000)
    expect(summary.netEquity).toBe(summary.totalValue - summary.totalLiens)
    expect(summary.loanToValuePercent).not.toBeNull()
  })

  it('leaves an unsecured line of credit unchanged when no collateral is pledged', () => {
    const loc = SAMPLE_PRESETS.find((preset) => preset.input.product.product === 'line_of_credit')!.input
    const before = buildUnderwritingReport(loc)
    const after = buildUnderwritingReport({ ...loc, collateral: [] })
    expect(after.ratios.tdsPercent).toBe(before.ratios.tdsPercent)
    expect(after.collateral.applicable).toBe(false)
    expect(after.tiers.map((tier) => tier.fit)).toEqual(before.tiers.map((tier) => tier.fit))
  })
})
