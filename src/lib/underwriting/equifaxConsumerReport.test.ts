import { describe, expect, it } from 'vitest'
import { parseCreditReportInput, redactCreditText } from './creditReport'

const base = `EQUIFAX Credit Report Request Date 2026-03-15
Equifax Credit Score
POOR 300-559 FAIR 560-659 GOOD 660-724
688
VERY GOOD 725-759 EXCELLENT 760+
Accounts
`

describe('Equifax consumer report layout', () => {
  it('keeps a blank credit limit separate from high credit on a joined line', () => {
    const report = parseCreditReportInput(`${base}MAPLE RIDGE VISA
Account Number ****4412
Credit Limit High Credit $29,500 Balance $0
Payment $40
Rating Code O1
Narrative Bi-weekly payments.
Rating Code Description Open account, paid as agreed.
`)
    const card = report.tradelines[0]
    expect(report.creditScore).toBe(688)
    expect(card?.creditLimit).toBeUndefined()
    expect(card?.highCredit).toBe(29500)
    expect(card?.balance).toBe(0)
  })

  it('reads the score and ignores band limits', () => {
    const report = parseCreditReportInput(`${base}CEDAR POINT AUTO
Account Number ****7781
Balance $100
Payment $20
Rating Code I1
`)
    expect(report.creditScore).toBe(688)
    expect(report.creditScore).not.toBe(724)
  })

  it('converts a bi-weekly payment to a monthly amount', () => {
    const report = parseCreditReportInput(`${base}MAPLE RIDGE VISA
Account Number ****4412
Balance $500
Payment $40
Rating Code R1
Narrative Bi-weekly payments.
`)
    expect(report.tradelines[0]?.paymentAmount).toBe(40)
    expect(report.tradelines[0]?.paymentFrequency).toBe('biweekly')
    expect(report.tradelines[0]?.monthlyPayment).toBe(86.67)
  })

  it('leaves a paid zero-balance account out of monthly debts by default', () => {
    const report = parseCreditReportInput(`${base}MAPLE RIDGE VISA
Account Number ****4412
Balance $0
Closed 2025-01-01
Payment $40
Rating Code O1
Narrative Paid as agreed. Monthly payments.
`)
    expect(report.tradelines[0]?.paidOrClosed).toBe(true)
    expect(report.tradelines[0]?.selectedByDefault).toBe(false)
    expect(report.tradelines[0]?.exclusionReason).toContain('$0 balance')
    expect(report.totalSelectedMonthlyDebt).toBe(0)
  })

  it('keeps an O9 history entry without inventing late counts', () => {
    const report = parseCreditReportInput(`${base}MAPLE RIDGE VISA
Account Number ****4412
Balance $0
Payment $40
Rating Code O1
First Delinquency 2021-05-28
Historical Delinquencies (Date:Rate) 2021-05-28:O9
`)
    expect(report.tradelines[0]?.firstDelinquency).toBe('2021-05-28')
    expect(report.tradelines[0]?.historicalDelinquencies).toEqual([{ date: '2021-05-28', rate: 'O9' }])
    expect(report.tradelines[0]?.late30Count).toBeNull()
    expect(report.tradelines[0]?.late90Count).toBeNull()
  })

  it('uses an unambiguous rating description when OCR reads I2 as 12', () => {
    const report = parseCreditReportInput(`${base}CEDAR POINT AUTO
Account Number ****7781
Balance $14500
Payment $410
Rating Code 12
Rating Code Description Installment account, 2 payments past due.
`)
    expect(report.tradelines[0]?.ratingCode.raw).toBe('I2')
  })

  it('does not merge a page fragment into the previous account', () => {
    const report = parseCreditReportInput(`${base}MAPLE RIDGE VISA
Account Number ****4412
Balance $200
Payment $25
Rating Code R1
Page 2 of 3
Credit Limit $9,000 High Credit $9,000 Balance $1,200
Payment $60
Rating Code I1
`)
    expect(report.tradelines).toHaveLength(2)
    expect(report.tradelines[0]?.balance).toBe(200)
    expect(report.tradelines[1]?.incomplete).toBe(true)
    expect(report.tradelines[1]?.lender).toBe('Not found')
    expect(report.tradelines[1]?.balance).toBe(1200)
  })

  it('reports missing printed pages', () => {
    const report = parseCreditReportInput(`${base}Page 1 of 3
MAPLE RIDGE VISA
Account Number ****4412
Balance $200
Payment $25
Rating Code R1
Page 3 of 3
`)
    expect(report.missingPages).toEqual([2])
    expect(report.warnings.join(' ')).toContain('Missing printed pages: 2')
  })

  it('ignores inquiries, public records, and secured-loan registry rows', () => {
    const report = parseCreditReportInput(`${base}MAPLE RIDGE VISA
Account Number ****4412
Balance $200
Payment $25
Rating Code R1
Inquiries
2026-01-02 123456 SAMPLE LENDER
Public Records
No Collection information on file.
Secured Loans
Amount $18,000 VIN 1HGCM82633A000000
`)
    expect(report.tradelines).toHaveLength(1)
    expect(report.tradelines[0]?.lender).toBe('MAPLE RIDGE VISA')
  })

  it('redacts phones, SIN, birth date, address, account numbers, and member numbers', () => {
    const redacted = redactCreditText(`Phone 416-555-0100
SIN 123-456-789
Birth Date 1990-01-15
Address 100 SAMPLE STREET TORONTO ON
Account Number ****4412
Member Number 998877`)
    expect(redacted.text).not.toContain('416-555-0100')
    expect(redacted.text).not.toContain('123-456-789')
    expect(redacted.text).not.toContain('1990-01-15')
    expect(redacted.text).not.toContain('100 SAMPLE')
    expect(redacted.text).not.toContain('4412')
    expect(redacted.text).not.toContain('998877')
  })
})
