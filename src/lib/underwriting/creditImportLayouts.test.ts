import { describe, expect, it } from 'vitest'
import { markLowConfidence, parseCreditReportInput } from './creditReport'

const syntheticText = `SYNTHETIC TEST CREDIT REPORT - NOT A REAL PERSON
Consumer: Test Borrower
Credit Score: 688

Account: Maple Test Visa
Account Type: Revolving
Credit Limit: $10,000
Balance: $4,200
Monthly Payment: $126
Past Due: $0
Rating: R1
30 days: 0  60 days: 0  90 days: 0

Account: Cedar Test Auto Loan
Account Type: Installment
Credit Limit: $25,000
Balance: $14,500
Monthly Payment: $410
Past Due: $410
Rating: I2
30 days: 2  60 days: 0  90 days: 0`

/** OCR transcript captured from the 1275x1650 PNG of the synthetic report. */
const pngOcrText = `SYNTHETIC TEST CREDIT REPORT - NOT A REAL PERSON
Consumer: Test Borrower

Credit Score: 688

Account: Maple Test Visa

Account Type: Revolving

Credit Limit: $10,000

Balance: $4,200

Monthly Payment: $126

Past Due: $0

Rating: R1

30 days: 0 60 days: 0 90 days: 0
Account: Cedar Test Auto Loan
Account Type: Installment

Credit Limit: $25,000

Balance: $14,500

Monthly Payment: $410

Past Due: $410

Rating: 12

30 days: 2 60 days: 0 90 days: 0`

function expectSyntheticAccounts(text: string, ratingConfirmed: boolean) {
  const report = parseCreditReportInput(text)
  const card = report.tradelines.find((item) => item.lender === 'Maple Test Visa')
  const auto = report.tradelines.find((item) => item.lender === 'Cedar Test Auto Loan')
  expect(report.creditScore).toBe(688)
  expect(report.tradelines).toHaveLength(2)
  expect(card).toMatchObject({
    type: 'credit_card',
    creditLimit: 10000,
    balance: 4200,
    monthlyPayment: 126,
    pastDueAmount: 0,
    late30Count: 0,
    late60Count: 0,
    late90Count: 0,
  })
  expect(card?.ratingCode.raw).toBe('R1')
  expect(auto).toMatchObject({
    type: 'auto_loan',
    creditLimit: 25000,
    balance: 14500,
    monthlyPayment: 410,
    pastDueAmount: 410,
    late30Count: 2,
    late60Count: 0,
    late90Count: 0,
  })
  if (ratingConfirmed) {
    expect(auto?.ratingCode.raw).toBe('I2')
  }
  return report
}

describe('credit import layouts', () => {
  it('reads the synthetic account report from plain text', () => {
    expectSyntheticAccounts(syntheticText, true)
  })

  it('reads the same accounts from the PNG OCR transcript and leaves an unclear I2 for confirmation', () => {
    const report = markLowConfidence(parseCreditReportInput(pngOcrText), pngOcrText)
    expectSyntheticAccounts(pngOcrText, false)
    const auto = report.tradelines.find((item) => item.lender === 'Cedar Test Auto Loan')
    expect(auto?.ratingCode.raw).toBeNull()
    expect(auto?.suggestedRating?.raw).toBe('I2')
  })

  it('reads a scanned-PDF OCR transcript with the same fields', () => {
    const scanned = pngOcrText.replace('Rating: 12', 'Rating: I2')
    const report = markLowConfidence(parseCreditReportInput(scanned), scanned)
    expect(report.tradelines).toHaveLength(2)
    expect(report.tradelines[1]?.monthlyPayment).toBe(410)
    expect(report.tradelines[1]?.ratingCode.raw).toBe('I2')
  })

  it('reads a creditor name that sits on its own line', () => {
    const report = parseCreditReportInput(`Credit Score: 701
Maple Test Visa
Account Type: Revolving
Credit Limit: $10,000
Balance: $4,200
Monthly Payment: $126
Rating: R1

Cedar Test Auto Loan
Account Type: Installment
Balance: $14,500
Monthly Payment: $410
Past Due: $410
Rating: I2`)
    expect(report.tradelines.map((item) => item.lender)).toEqual(['Maple Test Visa', 'Cedar Test Auto Loan'])
    expect(report.tradelines[0]?.balance).toBe(4200)
    expect(report.tradelines[1]?.pastDueAmount).toBe(410)
  })

  it('reads table rows and leaves a missing balance as not found', () => {
    const spaced = parseCreditReportInput(`Credit Score: 688
Account  Type  Limit  Balance  Payment  Rating
Maple Test Visa  Revolving  10000  4200  126  R1
Cedar Test Auto Loan  Installment  25000  14500  410  I2`)
    expect(spaced.tradelines).toHaveLength(2)
    expect(spaced.tradelines[1]?.balance).toBe(14500)
    expect(spaced.tradelines[1]?.monthlyPayment).toBe(410)

    const missing = parseCreditReportInput(`Credit Score: 688
Account | Type | Limit | Balance | Payment | Rating
Cedar Test Auto Loan | Installment | 25000 |  | 410 | I2`)
    expect(missing.tradelines[0]?.lender).toBe('Cedar Test Auto Loan')
    expect(missing.tradelines[0]?.balance).toBeNull()
    expect(missing.tradelines[0]?.monthlyPayment).toBe(410)
  })
})
