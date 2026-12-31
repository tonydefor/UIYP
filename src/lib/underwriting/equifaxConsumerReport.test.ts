import { describe, expect, it } from 'vitest'
import { applyCreditReportToProfile, collectionReportNote, parseCreditReportInput, redactCreditText } from './creditReport'
import { SAMPLE_PRESETS } from './presets'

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
Payment $36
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
Payment $36
Rating Code R1
Narrative Bi-weekly payments.
`)
    expect(report.tradelines[0]?.paymentAmount).toBe(36)
    expect(report.tradelines[0]?.paymentFrequency).toBe('biweekly')
    expect(report.tradelines[0]?.monthlyPayment).toBe(78)
  })

  it('leaves a paid zero-balance account out of monthly debts by default', () => {
    const report = parseCreditReportInput(`${base}MAPLE RIDGE VISA
Account Number ****4412
Balance $0
Closed 2025-01-01
Payment $36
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
Payment $36
Rating Code O1
First Delinquency 2018-06-19
Historical Delinquencies (Date:Rate) 2018-06-19:O9
`)
    expect(report.tradelines[0]?.firstDelinquency).toBe('2018-06-19')
    expect(report.tradelines[0]?.historicalDelinquencies).toEqual([{ date: '2018-06-19', rate: 'O9' }])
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
    expect(report.tradelines[1]?.lender).toBe('Lender not readable')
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
    const redacted = redactCreditText(`Phone 416-555-0177
SIN 123-456-789
Birth Date 1990-01-15
Address 100 SAMPLE STREET TORONTO ON
Account Number ****4412
Member Number 998877`)
    expect(redacted.text).not.toContain('416-555-0177')
    expect(redacted.text).not.toContain('123-456-789')
    expect(redacted.text).not.toContain('1990-01-15')
    expect(redacted.text).not.toContain('100 SAMPLE')
    expect(redacted.text).not.toContain('4412')
    expect(redacted.text).not.toContain('998877')
  })

  it('detects a noisy Equifax header and keeps the next lender separate', () => {
    const report = parseCreditReportInput(`EQUIFAX + Credit Report Request Date 2024-01-02
Fax Ad Credit Report
Equifax Credit Score
688
Accounts
| ACME VISA |
junk
! Account Number ****1111
Member Number 2222
Balance $400
Payment $20
Rating Code R1
Association Code Individual
| ACME MOBILITY i
: Account Number ****3333
Member Number 4444
Balance $900
Payment $36
Rating Code I9
Association Code Individual
Historical Delinquencies (Date:Rate) 2018-06-19:I9
`)
    expect(report.tradelines.map((item) => item.lender)).toEqual(['ACME VISA', 'ACME MOBILITY'])
    expect(report.tradelines[0]?.historicalDelinquencies ?? []).toEqual([])
    expect(report.tradelines[1]?.historicalDelinquencies?.[0]?.rate).toBe('I9')
  })

  it('starts an incomplete account from a payment fragment and reads noisy footers', () => {
    const report = parseCreditReportInput(`EQUIFAX ¥ Credit Report
Account Number ****1111
Member Number 2222
Rating Code R1
Association Code Individual
Balance $100
3 Page 30f 12
Payment $55 Actual Payment $55
Date of Account 2024.01-02
Rating Code I2
= Page 7 of 12
`)
    expect(report.tradelines.length).toBeGreaterThan(1)
    expect(report.tradelines[1]?.incomplete).toBe(true)
    expect(report.missingPages).not.toContain(3)
    expect(report.tradelines[1]?.paymentAmount).toBe(55)
  })

  it('keeps only a real date in First Delinquency', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Account Number ****1111
Member Number 2222
Rating Code R1
Association Code Individual
Balance $100
Payment $20
First Delinquency i
Opened 2024.01-02
`)
    expect(report.tradelines[0]?.firstDelinquency).toBeNull()
  })

  it('does not accept a spaced score unless the second pass agrees', () => {
    const text = `EQUIFAX Credit Report
Equifax Credit Score
| 7 92 Lo -POOR. (c) = FAR GOOD |
Account Number ****1111
Member Number 2222
Rating Code R1
Association Code Individual
Balance $100
Payment $20
`
    expect(parseCreditReportInput(text).creditScore).toBe(0)
    expect(parseCreditReportInput(text, 792).creditScore).toBe(792)
    expect(parseCreditReportInput(text, 688).creditScore).toBe(0)
  })

  it('does not replace an entered score when the import has no score', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Account Number ****1111
Member Number 2222
Rating Code R1
Association Code Individual
Balance $100
Payment $20
`)
    const next = applyCreditReportToProfile(
      { ...SAMPLE_PRESETS[0].input, borrower: { ...SAMPLE_PRESETS[0].input.borrower, creditScore: 688 } },
      report,
      report.tradelines.map((item) => item.id),
      'borrower',
    )
    expect(report.creditScore).toBe(0)
    expect(next.borrower.creditScore).toBe(688)
  })

  it('marks an unread payment instead of treating it as zero', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Account Number ****1111
Member Number 2222
Rating Code R1
Association Code Individual
Balance $800
`)
    const next = applyCreditReportToProfile(SAMPLE_PRESETS[0].input, report, report.tradelines.map((item) => item.id), 'borrower')
    expect(report.tradelines[0]?.monthlyPayment).toBeNull()
    expect(next.debts?.some((debt) => debt.paymentUnread && debt.balance === 800)).toBe(true)
  })

  it('rejects label text that the legacy parser treated as a lender', () => {
    const report = parseCreditReportInput('Credit Limit High Credit $29,500 Balance $0\nTradeline 58 balance 10')
    expect(report.tradelines.every((item) => !/credit limit|high credit|tradeline/i.test(item.lender))).toBe(true)
  })

  it('removes personal sections and noisy identifiers from extracted text', () => {
    const redacted = redactCreditText(`Personal Information
Name JANE SAMPLE
Birth Date 1990-01-15
Address 100 SAMPLE STREET
SIN 123 456 789
Employment
Employer SAMPLE MILL
File Number AB-9988
Accounts
Member Number 55A991
VIN 1HGCM82633A000000`)
    expect(redacted.text).not.toContain('JANE SAMPLE')
    expect(redacted.text).not.toContain('SAMPLE MILL')
    expect(redacted.text).not.toContain('AB-9988')
    expect(redacted.text).not.toContain('55A991')
    expect(redacted.text).not.toContain('1HGCM82633A000000')
    expect(redacted.text).not.toContain('456')
  })

  it('does not attach a swallowed 9-rated account to the previous clean lender', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CLEAN LENDER
Account Number ****111
Member Number AAA
Balance $100
Payment $10
Rating Code R1
Account History
Account Review This account has been reviewed over a 24 month period
| ACME CARD SERVICES
ACCOUNE Number ****123 Member Number X Phone X
Balance $900
Payment $36
Rating Code I9
Historical Delinquencies (Date:Rate) 2018-06-19:I9
Account Review This account has been reviewed overa2omonthperiod
~ AoCD |
: Account Number ****456 Member Number Y Phone Y !
Balance $200
Payment $20
Rating Code R1
Account Review This account has been reviewed over a 12 month period
`)
    expect(report.tradelines).toHaveLength(3)
    expect(report.tradelines[0]?.lender).toBe('CLEAN LENDER')
    expect(report.tradelines[0]?.historicalDelinquencies ?? []).toEqual([])
    expect(report.tradelines[0]?.ratingCode.raw).toBe('R1')
    expect(report.tradelines[1]?.ratingCode.raw).toBe('I9')
    expect(report.tradelines[1]?.historicalDelinquencies?.[0]?.rate).toBe('I9')
    expect(report.tradelines[1]?.lender).toBe('ACME CARD SERVICES')
    expect(report.tradelines[2]?.lender).toBe('AoCD')
    expect(report.tradelines[2]?.lenderNeedsCheck).toBe(true)
  })

  it('does not treat rating descriptions or history headings as account starts', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CLEAN LENDER
Account Number ****111
Member Number AAA
Balance $100
Payment $10
Rating Code R1
Rating Code Description Paid as agreed
Account History
Historical Delinquencies (Date:Rate)
Account Review This account has been reviewed over a 24 month period
`)
    expect(report.tradelines).toHaveLength(1)
    expect(report.tradelines[0]?.lender).toBe('CLEAN LENDER')
  })

  it('splits a block that contains two rating code rows', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CLEAN LENDER
Account Number ****111
Balance $100
Payment $10
Rating Code R1
Balance $900
Payment $36
Rating Code I9
`)
    expect(report.tradelines.length).toBeGreaterThan(1)
    expect(report.tradelines[0]?.ratingCode.raw).toBe('R1')
    expect(report.tradelines.some((item) => item.ratingCode.raw === 'I9')).toBe(true)
    expect(report.tradelines.every((item) => item.ratingCode.raw !== 'R1' || item.balance === 100)).toBe(true)
  })

  it('warns that accounts may be missing only when a printed page is absent', () => {
    const complete = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CLEAN LENDER
Account Number ****111
Balance $100
Payment $10
Rating Code R1
Account Review This account has been reviewed over a 24 month period
Account Review This account has been reviewed over a 12 month period
Page 1 of 1
`)
    expect(complete.warnings.join(' ')).not.toContain('Some accounts may be missing')

    const missing = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CLEAN LENDER
Account Number ****111
Balance $100
Payment $10
Rating Code R1
Page 1 of 2
`)
    expect(missing.missingPages).toEqual([2])
    expect(missing.warnings.join(' ')).toContain('Some accounts may be missing')
  })

  it('reads a rating from the line after the balance and from a split Rating Code label', () => {
    const afterBalance = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CEDAR POINT AUTO
Account Number ****7781
Member Number 778100
Association Code Individual
Balance $4,500
I1
Payment $210
`)
    const split = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CEDAR POINT AUTO
Account Number ****7781
Member Number 778100
Association Code Individual
Balance $4,500
Payment $210
Rating
Code I1
`)
    expect(afterBalance.tradelines[0]?.ratingCode.raw).toBe('I1')
    expect(split.tradelines[0]?.ratingCode.raw).toBe('I1')
  })

  it('falls back to I1 for an auto loan with a clean history and no rating line', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CEDAR POINT AUTO
Account Number ****7781
Member Number 778100
Association Code Individual
Balance $4,500
Payment $210
Narrative Installment account. Paid as agreed.
Account History
No late payments.
`)
    expect(report.tradelines[0]?.ratingCode.raw).toBe('I1')
  })

  it('reads a paid-off mortgage payment written beside Monthly', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
NORTHSTAR MORTGAGE
Account Number ****9900
High Credit $180,000 Balance $0
Closed 2023-04-12
Payment $1,240 Monthly
Rating Code M1
Rating Code Description Mortgage account, paid as agreed.
`)
    expect(report.tradelines[0]?.paymentAmount).toBe(1240)
    expect(report.tradelines[0]?.monthlyPayment).toBe(1240)
    expect(report.tradelines[0]?.selectedByDefault).toBe(false)
  })

  it('reads glued and junk-prefixed page footers without flagging a present page', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE CARD
Account Number ****2201
Member Number 55AA1001
Association Code Individual
Balance $180
Payment $22
Rating Code R1
Page 1 of 12
Page 2 of 12
2 Page 30f 12
Page 4 of 12
ECE Page 5 of 12
Page 6 of 12
Ei Page 7 of 12
Page 8 of 12
br Page 9 of 12
Page 100f 12
Page 11 of 12
Page 12 of 12
`)
    expect(report.missingPages).toEqual([])
  })

  it('normalizes zero-prefixed history rates on one delinquencies line', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
NORTHLINE PHONE
Account Number ****3302
Member Number 66BB2002
Association Code Individual
Balance $90
Payment $18
Rating Code O1
Historical Delinquencies (Date:Rate) 2019-08-14:09 2019-07-14:03
`)
    expect(report.tradelines[0]?.historicalDelinquencies).toEqual([
      { date: '2019-08-14', rate: 'O9' },
      { date: '2019-07-14', rate: 'O3' },
    ])
  })

  it('does not treat Actual Payment as the Payment amount', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE CARD
Account Number ****2201
Member Number 55AA1001
Association Code Individual
Balance $180
| Payment Actual Payment $28 Association Code Individual |
Rating Code R1
`)
    expect(report.tradelines[0]?.paymentAmount).toBeNull()
    expect(report.tradelines[0]?.monthlyPayment).toBeNull()
  })

  it('keeps a mortgage payment and rating with the account across a page break', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
NORTHSTAR HOME LOAN
Account Number ****4403
Member Number 77CC3003
Association Code Joint
Opened 2017-02-11 Closed 2023-09-04
Past Due Written Off First Delinquency
2 Page 30f 11

EQUIFAX' E) Credit Report Request Date 2023-09-18
| Payment $1,475 Actual Payment Association Code Joint |
| Date of Account 2023-08-02 Rating Code M1 |
| Narrative Account paid, Mortgage ]
`)
    expect(report.tradelines).toHaveLength(1)
    expect(report.tradelines[0]?.lender).toBe('NORTHSTAR HOME LOAN')
    expect(report.tradelines[0]?.paymentAmount).toBe(1475)
    expect(report.tradelines[0]?.ratingCode.raw).toBe('M1')
  })

  it('redacts garbled account tokens, alphanumeric member numbers, and dashed phones', () => {
    const redacted = redactCreditText(`| Account Number **###iiii123 Member Number 84CD21906 Phone 416-555-0144 :
| Xxx Xxx ******123 Xxx Xxx 6721K44018 Xxx 905-555-0166 |
Opened 2017-02-11 Balance $180`)
    expect(redacted.text).not.toContain('iiii123')
    expect(redacted.text).not.toContain('84CD21906')
    expect(redacted.text).not.toContain('6721K44018')
    expect(redacted.text).not.toContain('416-555-0144')
    expect(redacted.text).not.toContain('905-555-0166')
    expect(redacted.text).toContain('2017-02-11')
    expect(redacted.text).toContain('$180')
  })

  it('attaches dated history rows listed under Account History', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE VISA
Account Number ****4412
Balance $200
Payment $25
Rating Code O1
Account History
2018-06-19 O9
2018-05-19 O9
2018-04-19 O4
Account Review This account has been reviewed over a 24 month period
`)
    expect(report.tradelines[0]?.historicalDelinquencies).toEqual([
      { date: '2018-06-19', rate: 'O9' },
      { date: '2018-05-19', rate: 'O9' },
      { date: '2018-04-19', rate: 'O4' },
    ])
  })

  it('does not treat a misread or split page footer as a missing page', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE VISA
Account Number ****4412
Balance $200
Payment $25
Rating Code R1
Page 1 of 12
Page 2 of 12
Paqe 3 of l2
Page 4 of 12
Page
5 of 12
Page 6 of 12
Page 7 of 12
Page 8 of 12
Page 9 of 12
Page 10 of 12
Page 11 of 12
Page 12 of 12
`)
    expect(report.missingPages).toEqual([])
    expect(report.warnings.join(' ')).not.toContain('Missing printed pages')
    expect(report.warnings.join(' ')).not.toContain('Some accounts may be missing')
  })

  it('redacts inquiry phones, long member numbers, and the rest of a split account token', () => {
    const redacted = redactCreditText(`Accounts
Account Number **** 88
Inquiries
SAMPLE LENDER Member 4455661 Phone 4165550199
`)
    expect(redacted.text).not.toContain('88')
    expect(redacted.text).not.toContain('4455661')
    expect(redacted.text).not.toContain('4165550199')
  })

  it('flags dollar amounts that lost the dollar sign and does not rewrite them', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE VISA
Account Number ****4412
Balance 50
Payment 5,269
High Credit $5,000
Rating Code R1
`)
    expect(report.tradelines[0]?.balance).toBe(50)
    expect(report.tradelines[0]?.paymentAmount).toBe(5269)
    expect(report.tradelines[0]?.checkNotes?.join(' ')).toContain('may be $0')
    expect(report.tradelines[0]?.checkNotes?.join(' ')).toContain('may be $269')
  })

  it('leaves out a paid account with a closed date even when the balance is a small amount', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
CEDAR POINT AUTO
Account Number ****7781
Balance 50
Closed 2024-02-01
Payment $0
Rating Code I1
Narrative Account paid.
`)
    expect(report.tradelines[0]?.selectedByDefault).toBe(false)
    expect(report.tradelines[0]?.paidOrClosed).toBe(true)
    expect(report.tradelines[0]?.checkNotes?.join(' ')).toContain('Account paid')
  })

  it('flags a payment larger than the balance and high credit', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE VISA
Account Number ****4412
Balance $200
High Credit $500
Payment $900
Rating Code R1
`)
    expect(report.tradelines[0]?.paymentAmount).toBe(900)
    expect(report.tradelines[0]?.checkNotes?.join(' ')).toContain('larger than the balance')
  })

  it('reads historical delinquencies only from that row and ignores a bare letter', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE VISA
Account Number ****4412
Balance $0
Payment $36
Rating Code I1
Last Payment 2016-08-22 I
Historical Delinquencies (Date:Rate) 2018-06-19:9
`)
    expect(report.tradelines[0]?.historicalDelinquencies).toEqual([{ date: '2018-06-19', rate: 'I9' }])
    expect(report.tradelines[0]?.historicalDelinquencies?.some((entry) => entry.date === '2016-08-22')).toBe(false)
  })

  it('does not warn that accounts are missing when each review is printed on two lines', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE VISA
Account Number ****4412
Balance $200
Payment $25
Rating Code R1
Account Review
This account has been reviewed over a 24 month period
CEDAR POINT AUTO
Account Number ****7781
Balance $900
Payment $36
Rating Code I1
Account Review
This account has been reviewed overa2omonthperiod
Page 1 of 2
Page 2 of 2
`)
    expect(report.tradelines).toHaveLength(2)
    expect(report.warnings.join(' ')).not.toContain('Some accounts may be missing')
    expect(report.missingPages).toEqual([])
  })

  it('drops inquiries and secured loans from the displayed text', () => {
    const redacted = redactCreditText(`Accounts
Member Number 998877
Inquiries
2026-01-02 Member Number 445566 Phone 416-555-0199 SAMPLE LENDER
Secured Loans
VIN 1HGCM82633A000000 Amount $18,000
`)
    expect(redacted.text).not.toContain('445566')
    expect(redacted.text).not.toContain('416-555-0199')
    expect(redacted.text).not.toContain('1HGCM82633A000000')
    expect(redacted.text).toContain('[inquiries removed]')
    expect(redacted.text).toContain('[secured loans removed]')
  })

  it('describes a paid collection with a zero balance as paid', () => {
    expect(collectionReportNote([{ lender: 'North Collections', balance: 0 }])).toContain(
      'written off or sent to collections in the past, and is now paid',
    )
    expect(collectionReportNote([{ lender: 'North Collections', balance: 0 }])).toContain('lender will ask')
    expect(collectionReportNote([{ lender: 'North Collections', balance: 850 }])).toContain('listed as a collection')
  })

  it('accepts a high-confidence crop score even when the page text missed it', () => {
    const text = `EQUIFAX Credit Report
Equifax Credit Score
Accounts
MAPLE RIDGE VISA
Account Number ****4412
Balance $200
Payment $25
Rating Code R1
`
    expect(parseCreditReportInput(text, 688, 95).creditScore).toBe(688)
    expect(parseCreditReportInput(text, 688, 80).creditScore).toBe(0)
  })

  it('reads payment only from a dollar amount on the Payment line', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE CARD
Account Number ****1001
Member Number 55AA1001
Association Code Individual
Balance $640
| Payment Actual Payment Association Code Individual
| Date of Account 2018-06-19 Rating Code R1
Narrative Revolving account. Monthly payments.
CEDAR POINT AUTO
Account Number ****1002
Member Number 66BB2002
Association Code Individual
Balance $4200
Payment $265 Actual Payment Association Code Individual |
| Date of Account 2017-04-11 Rating Code I1
Narrative Installment account. Monthly payments.
NORTHLINE LOAN
Account Number ****1003
Member Number 77CC3003
Association Code Joint
Balance $3100
| Payment $265 Actual Payment $240 Association Code Joint !
| Date of Account 2016-09-08 Rating Code I1 ;
Narrative Installment account. Bi-weekly payments.
HARBOUR CARD
Account Number ****1004
Member Number 88DD4004
Association Code Individual
Balance $900
| Payment $125 Actual Payment $980 Association Code Individual |
Date of Account 2015-02-17 Rating Code R1 i
Narrative Revolving account. Monthly payments.
SUMMIT CARD
Account Number ****1005
Member Number 99EE5005
Association Code Individual
Balance $410
| Payment Actual Payment $28 Association Code Individual |
| Date of Account 2014-11-03 Rating Code O1
Narrative Revolving account. Monthly payments.
`)
    expect(report.tradelines.map((item) => item.paymentAmount)).toEqual([null, 265, 265, 125, null])
    expect(report.tradelines[2]?.paymentFrequency).toBe('biweekly')
    expect(report.tradelines.some((item) => item.paymentAmount != null && /^20\d{2}$/.test(String(item.paymentAmount)))).toBe(false)
  })

  it('skips a Last Payment date and still reads the later Payment line', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE CARD
Account Number ****1001
Member Number 55AA1001
Association Code Individual
Balance $640
| Opened 2016-03-08 Last Payment 2018-04-12 Closed 2018-05-01
| Payment Actual Payment Association Code Individual
| Date of Account 2018-06-19 Rating Code R1
CEDAR POINT AUTO
Account Number ****1002
Member Number 66BB2002
Association Code Individual
Balance $4200
| Opened 2015-02-11 Last Payment 2017-03-09 Closed 2017-04-01
Payment $265 Actual Payment Association Code Individual |
| Date of Account 2017-04-11 Rating Code I1
NORTHLINE LOAN
Account Number ****1003
Member Number 77CC3003
Association Code Joint
Balance $3100
| Opened 2014-07-16 Last Payment 2016-08-20 Closed 2016-09-01
| Payment $265 Actual Payment $240 Association Code Joint !
| Date of Account 2016-09-08 Rating Code I1
HARBOUR CARD
Account Number ****1004
Member Number 88DD4004
Association Code Individual
Balance $900
| Opened 2013-01-22 Last Payment 2015-01-14 Closed 2015-02-01
| Payment $125 Actual Payment $980 Association Code Individual |
Date of Account 2015-02-17 Rating Code R1
SUMMIT CARD
Account Number ****1005
Member Number 99EE5005
Association Code Individual
Balance $410
| Opened 2012-06-05 Last Payment 2014-10-18 Closed 2014-11-01
| Payment Actual Payment $28 Association Code Individual |
| Date of Account 2014-11-03 Rating Code O1
`)
    expect(report.tradelines.map((item) => item.paymentAmount)).toEqual([null, 265, 265, 125, null])
  })

  it('reads Payment when Last Payment and Payment share one line', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE CARD
Account Number ****1001
Member Number 55AA1001
Association Code Individual
Balance $640
Opened 2016-03-08 Last Payment 2018-04-12 Payment $265 Actual Payment Association Code Individual
Date of Account 2018-06-19 Rating Code R1
`)
    expect(report.tradelines[0]?.paymentAmount).toBe(265)
  })

  it('reads OCR payment variants on the Payment line only', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE CARD
Account Number ****1001
Member Number 55AA1001
Association Code Individual
Balance $640
| Payment S265 Actual Payment Association Code Individual |
| Date of Account 2018-06-19 Rating Code R1
CEDAR POINT AUTO
Account Number ****1002
Member Number 66BB2002
Association Code Individual
Balance $4200
Pay ment $ 265 Actual Payment Association Code Individual |
| Date of Account 2017-04-11 Rating Code I1
NORTHLINE LOAN
Account Number ****1003
Member Number 77CC3003
Association Code Joint
Balance $1800
i | Payment $265 Actual Payment Association Code Joint |
| Date of Account 2016-09-08 Rating Code I1
`)
    expect(report.tradelines.map((item) => item.paymentAmount)).toEqual([265, 265, 265])
    expect(report.tradelines.every((item) => item.paymentAmount !== 2018 && item.paymentAmount !== 2017 && item.paymentAmount !== 2016)).toBe(true)
  })

  it('does not use a Date of Account year as the payment on a multi-account report', () => {
    const report = parseCreditReportInput(`EQUIFAX Credit Report
Accounts
MAPLE RIDGE CARD
Account Number ****1001
Member Number 55AA1001
Association Code Individual
Balance $640
Payment $265 Actual Payment Association Code Individual |
Date of Account 2018-06-19 Rating Code R1
CEDAR POINT AUTO
Account Number ****1002
Member Number 66BB2002
Association Code Individual
Balance $4200
Payment Actual Payment Association Code Individual
Date of Account 2017-04-11 Rating Code I1
NORTHLINE LOAN
Account Number ****1003
Member Number 77CC3003
Association Code Joint
Balance $1800
Payment $125 Actual Payment $980 Association Code Joint
Date of Account 2016-09-08 Rating Code I1
`)
    expect(report.tradelines.map((item) => item.paymentAmount)).toEqual([265, null, 125])
    expect(report.tradelines.every((item) => item.paymentAmount !== 2018 && item.paymentAmount !== 2017 && item.paymentAmount !== 2016)).toBe(true)
  })

  it('keeps a space after a redacted account number and strips a garbled token', () => {
    const redacted = redactCreditText(`Account Number *******(Q9 Member Number 84CD21906
Account Number ******)g9g) Member Number 84CD21906`)
    expect(redacted.text).toContain('Account Number [redacted] Member Number')
    expect(redacted.text).not.toContain('Q9')
    expect(redacted.text).not.toContain('g9g')
  })

  it('replaces per-line warnings with a short summary', () => {
    const report = parseCreditReportInput('Equifax Canada\nCredit score: 700\nthis line is not a tradeline\nVisa | credit_card | balance 100 | payment 10')
    expect(report.warnings.some((warning) => /^Line \d+ was not recognized/.test(warning))).toBe(false)
    expect(report.warnings.length).toBeLessThanOrEqual(3)
  })
})
