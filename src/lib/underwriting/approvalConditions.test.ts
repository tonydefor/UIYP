import { describe, expect, it } from 'vitest'
import {
  APPROVAL_CONDITIONS_DISCLAIMER,
  buildApprovalConditions,
  formatApprovalConditionsMarkdown,
  type ApprovalCondition,
} from './approvalConditions'
import { disabledCoSigner } from './coSigner'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import { formatBrokerSummaryText } from './scenarios'
import type { UnderwritingInput } from './types'

const toronto = structuredClone(SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input)
const heloc = structuredClone(SAMPLE_PRESETS.find((preset) => preset.id === 'self-employed-heloc')!.input)
const lineOfCredit = structuredClone(SAMPLE_PRESETS.find((preset) => preset.id === 'unsecured-loc')!.input)
const rental = structuredClone(SAMPLE_PRESETS.find((preset) => preset.id === 'self-employed-rental')!.input)
const personalLoan = structuredClone(SAMPLE_PRESETS.find((preset) => preset.id === 'unsecured-loan')!.input)
const student = structuredClone(SAMPLE_PRESETS.find((preset) => preset.id === 'student-loc')!.input)
const vehicle = structuredClone(SAMPLE_PRESETS.find((preset) => preset.id === 'vehicle-loan')!.input)

function conditionsFor(input: UnderwritingInput): ApprovalCondition[] {
  return buildApprovalConditions(input, buildUnderwritingReport(input))
}

describe('imported collections', () => {
  it('mentions a collection even when it is left out of monthly debts', () => {
    const input = structuredClone(toronto)
    input.creditCollections = [{ lender: 'North Collections', balance: 850, rating: 'R9' }]
    const items = conditionsFor(input)
    expect(titles(items)).toContain('Collection on the credit report')
    expect(items.find((item) => item.id === 'profile.collection_account')?.detail).toContain('lender will ask')
  })

  it('says a paid zero-balance collection was written off in the past and is now paid', () => {
    const input = structuredClone(toronto)
    input.creditCollections = [{ lender: 'North Collections', balance: 0, rating: 'R9' }]
    const detail = conditionsFor(input).find((item) => item.id === 'profile.collection_account')?.detail ?? ''
    expect(detail).toContain('written off or sent to collections in the past')
    expect(detail).toContain('now paid')
    expect(detail).toContain('lender will ask')
    expect(detail).not.toContain('listed as a collection')
  })
})

function titles(items: ApprovalCondition[]): string[] {
  return items.map((item) => item.title)
}

function ids(items: ApprovalCondition[]): string[] {
  return items.map((item) => item.id)
}

function byTitle(items: ApprovalCondition[], title: string): ApprovalCondition {
  const match = items.find((item) => item.title === title)
  expect(match, title).toBeDefined()
  return match!
}

function mortgageAtLtv(ltvPercent: number, monthlyCondoFees = 0): UnderwritingInput {
  const propertyValue = 500_000
  const loanAmount = Math.round((propertyValue * ltvPercent) / 100)
  return {
    ...toronto,
    property: { ...toronto.property, propertyValue, monthlyCondoFees },
    product: {
      product: 'mortgage',
      purpose: 'purchase',
      requestedAmount: loanAmount,
      downPayment: propertyValue - loanAmount,
      contractAnnualRate: 0.0489,
      amortizationYears: 25,
    },
  }
}

describe('buildApprovalConditions', () => {
  it('lists salaried mortgage conditions, including condo status and high-ratio default insurance', () => {
    const items = conditionsFor(toronto)
    const found = titles(items)

    expect(found).toContain('Property Appraisal')
    expect(found).toContain('Purchase & Sale Agreement')
    expect(found).toContain('Down Payment & Closing Costs Verification')
    expect(found).toContain('Property Insurance Binder & Municipal Property Tax Bill')
    expect(found).toContain('Solicitor / Real Estate Lawyer Instructions & Title Insurance')
    expect(found).toContain('Condo Status Certificate & Reserve Fund Study')
    expect(found).toContain('Mortgage Default Insurance Approval (CMHC / Sagen / Canada Guaranty)')
    expect(found).toContain('Recent Pay Stubs')
    expect(found).toContain('Most Recent T4(s) and Notice of Assessment (NOA)')
    expect(found).toContain('Letter of Employment')
    expect(found).toContain('Government-Issued Photo ID (FINTRAC)')

    expect(byTitle(items, 'Recent Pay Stubs').detail).toContain('30 to 60 days')
    expect(byTitle(items, 'Letter of Employment').detail).toContain('within 30 days')
    expect(byTitle(items, 'Down Payment & Closing Costs Verification').detail).toContain('90-day')
    expect(byTitle(items, 'Property Appraisal').detail).toMatch(/full appraisal/i)
    expect(byTitle(items, 'Condo Status Certificate & Reserve Fund Study').triggerBadge).toBe('Condo')
    expect(byTitle(items, 'Mortgage Default Insurance Approval (CMHC / Sagen / Canada Guaranty)').triggerBadge).toBe(
      'Insured LTV > 80%',
    )

    expect(found.some((title) => title.includes('T1 Generals'))).toBe(false)
    expect(found).not.toContain('Rental Property Documentation')
    expect(found).not.toContain('Co-signer Government Photo ID')
    expect(found).not.toContain('Letter of Explanation for Credit History')
    expect(buildUnderwritingReport(toronto).equity.ltvPercent ?? 0).toBeGreaterThan(80)
  })

  it('omits condo and default-insurance conditions at 80% LTV with no condo fees', () => {
    const input = mortgageAtLtv(80, 0)
    const report = buildUnderwritingReport(input)
    expect(report.equity.ltvPercent).toBeCloseTo(80, 6)
    const found = titles(conditionsFor(input))
    expect(found).not.toContain('Condo Status Certificate & Reserve Fund Study')
    expect(found).not.toContain('Mortgage Default Insurance Approval (CMHC / Sagen / Canada Guaranty)')
    expect(found).toContain('Property Appraisal')
  })

  it('adds default insurance only when LTV is above 80% and the condo certificate only when fees are positive', () => {
    const highRatio = mortgageAtLtv(80.01, 0)
    expect(buildUnderwritingReport(highRatio).equity.ltvPercent ?? 0).toBeGreaterThan(80)
    expect(titles(conditionsFor(highRatio))).toContain(
      'Mortgage Default Insurance Approval (CMHC / Sagen / Canada Guaranty)',
    )
    expect(titles(conditionsFor(highRatio))).not.toContain('Condo Status Certificate & Reserve Fund Study')

    const condoConventional = mortgageAtLtv(80, 420)
    const condoItems = conditionsFor(condoConventional)
    expect(byTitle(condoItems, 'Condo Status Certificate & Reserve Fund Study').triggerBadge).toBe('Condo')
    expect(titles(condoItems)).not.toContain('Mortgage Default Insurance Approval (CMHC / Sagen / Canada Guaranty)')
  })

  it('lists HELOC collateral conditions and self-employed income documents', () => {
    const items = conditionsFor(heloc)
    const found = titles(items)
    expect(found).toContain('Full Property Appraisal & Title Search')
    expect(byTitle(items, 'Full Property Appraisal & Title Search').detail).toMatch(/65%/)
    expect(byTitle(items, 'Full Property Appraisal & Title Search').detail).toMatch(/80%/)
    expect(found).toContain('Most Recent Mortgage Statement')
    expect(found).toContain('Property Insurance Binder & Municipal Property Tax Statement')
    expect(found).toContain('Solicitor / Legal Registration of Collateral Charge')
    expect(found).not.toContain('Purchase & Sale Agreement')
    expect(found).not.toContain('Recent Pay Stubs')

    const t1 = byTitle(items, "2 Most Recent Years' Full T1 Generals & Notices of Assessment")
    expect(t1.triggerBadge).toBe('Self-employed')
    expect(t1.detail).toMatch(/NOA|Notices of Assessment/)
    const business = byTitle(items, 'Business Registration, Articles & Business Bank Statements')
    expect(business.triggerBadge).toBe('Self-employed')
    expect(business.detail).toMatch(/6 to 12 months/)
    expect(business.detail).toMatch(/stated-income/i)
  })

  it('lists unsecured line-of-credit conditions', () => {
    const found = titles(conditionsFor(lineOfCredit))
    expect(found).toContain('Credit Bureau Verification & Revolving Utilization Review')
    expect(found).toContain('Void Cheque / Pre-Authorized Debit (PAD) Authorization & Signed Credit Agreement')
    expect(found).toContain('Recent Pay Stubs')
    expect(found).not.toContain('Bill of Sale / Dealer Purchase Agreement')
    expect(found).not.toContain('Official Proof of Enrolment')
  })

  it('lists personal-loan conditions, including consolidation payouts', () => {
    const items = conditionsFor(personalLoan)
    const found = titles(items)
    expect(found).toContain('Credit Bureau Verification & Debt-Service Review')
    expect(found).toContain('Void Cheque / PAD Authorization & Signed Promissory Note / Loan Agreement')
    expect(found).toContain('Debt Payout Statements')
    expect(byTitle(items, 'Debt Payout Statements').detail).toMatch(/consolidat/i)
    expect(found).not.toContain('Official Proof of Enrolment')
  })

  it('lists student line-of-credit education conditions and co-signer documents', () => {
    const items = conditionsFor(student)
    const found = titles(items)
    expect(byTitle(items, 'Official Proof of Enrolment').category).toBe('education')
    expect(byTitle(items, 'Official Proof of Enrolment').detail).toMatch(/accredited Canadian/)
    expect(found).toContain('Tuition Invoice / Program Cost Breakdown & Expected Graduation Date')
    expect(found).toContain('Student Banking & Pre-Authorized Debit (PAD) Setup')
    expect(found).toContain('Co-signer Government Photo ID')
    expect(byTitle(items, 'Co-signer Income Documentation').detail).toMatch(/30 to 60 days/)
    expect(byTitle(items, 'Co-signer Income Documentation').detail).toMatch(/within 30 days/)
    expect(found).toContain('Co-signer Credit Consent')
    expect(found).toContain('Co-signer Housing/Debt Verification')
    expect(items.filter((item) => item.triggerBadge === 'Co-signer')).toHaveLength(4)
    expect(found).not.toContain('Letter of Explanation for Credit History')
  })

  it('lists vehicle-loan collateral, insurance, and licence conditions', () => {
    const items = conditionsFor(vehicle)
    const found = titles(items)
    expect(byTitle(items, 'Bill of Sale / Dealer Purchase Agreement').detail).toMatch(/VIN/)
    expect(found).toContain('Lien Search / PPSA Registration & Vehicle Valuation')
    expect(byTitle(items, 'Lien Search / PPSA Registration & Vehicle Valuation').detail).toMatch(/Black Book/)
    expect(found).toContain('Comprehensive & Collision Auto Insurance Binder')
    expect(found).toContain("Valid Canadian Driver's Licence & Void Cheque / PAD Authorization")
    expect(found).not.toContain('Property Appraisal')
    expect(found).not.toContain('Official Proof of Enrolment')
  })

  it('swaps salaried income documents for self-employed T1, NOA, and business statements', () => {
    const salaried = conditionsFor({
      ...toronto,
      borrower: { ...toronto.borrower, employmentStatus: 'salaried' },
    })
    expect(titles(salaried)).toEqual(expect.arrayContaining(['Recent Pay Stubs', 'Letter of Employment']))
    expect(titles(salaried).some((title) => title.includes('T1 Generals'))).toBe(false)

    const selfEmployed = conditionsFor({
      ...toronto,
      borrower: { ...toronto.borrower, employmentStatus: 'self_employed' },
    })
    expect(titles(selfEmployed)).not.toContain('Recent Pay Stubs')
    expect(titles(selfEmployed)).not.toContain('Letter of Employment')
    expect(titles(selfEmployed)).toContain("2 Most Recent Years' Full T1 Generals & Notices of Assessment")
    expect(byTitle(selfEmployed, 'Business Registration, Articles & Business Bank Statements').detail).toMatch(
      /business bank statements/i,
    )
  })

  it('adds rental, co-signer, and credit-review conditions only when those profile triggers are present', () => {
    expect(titles(conditionsFor(rental))).toContain('Rental Property Documentation')
    expect(byTitle(conditionsFor(rental), 'Rental Property Documentation').triggerBadge).toBe('Rental')
    expect(byTitle(conditionsFor(rental), 'Rental Property Documentation').detail).toMatch(/T776/)
    expect(titles(conditionsFor({ ...rental, rentalProperties: [] }))).not.toContain('Rental Property Documentation')

    const withCoSigner = conditionsFor({
      ...vehicle,
      borrower: {
        ...vehicle.borrower,
        coSigner: disabledCoSigner({ enabled: true, annualIncome: 90_000, creditScore: 760 }),
      },
    })
    expect(withCoSigner.filter((item) => item.category === 'co_signer')).toHaveLength(4)
    expect(titles(conditionsFor(vehicle)).some((title) => title.startsWith('Co-signer'))).toBe(false)

    const review = conditionsFor({
      ...vehicle,
      borrower: { ...vehicle.borrower, creditScore: 679 },
    })
    expect(byTitle(review, 'Letter of Explanation for Credit History').triggerBadge).toBe('Credit review')

    const boundary = conditionsFor({
      ...vehicle,
      borrower: { ...vehicle.borrower, creditScore: 680 },
    })
    expect(titles(boundary)).not.toContain('Letter of Explanation for Credit History')
  })

  it('keeps condition ids unique and stable across minor numeric edits', () => {
    const profiles = [toronto, heloc, lineOfCredit, rental, personalLoan, student, vehicle]
    for (const input of profiles) {
      const fileIds = ids(conditionsFor(input))
      expect(new Set(fileIds).size).toBe(fileIds.length)
    }

    const loaded: UnderwritingInput = {
      ...toronto,
      borrower: {
        ...toronto.borrower,
        employmentStatus: 'self_employed',
        creditScore: 640,
        coSigner: disabledCoSigner({ enabled: true, annualIncome: 88_000, creditScore: 710 }),
      },
      rentalProperties: rental.rentalProperties,
    }
    const loadedIds = ids(conditionsFor(loaded))
    expect(new Set(loadedIds).size).toBe(loadedIds.length)
    expect(loadedIds).toContain('mortgage.condo_status_certificate')
    expect(loadedIds).toContain('mortgage.default_insurance')
    expect(loadedIds).toContain('profile.rental_documentation')
    expect(loadedIds).toContain('profile.credit_letter_of_explanation')

    const edited = conditionsFor({
      ...loaded,
      borrower: {
        ...loaded.borrower,
        primaryGrossAnnualIncome: loaded.borrower.primaryGrossAnnualIncome + 1_000,
        monthlyOtherDebts: loaded.borrower.monthlyOtherDebts + 25,
        creditScore: 641,
      },
      property: { ...loaded.property, monthlyCondoFees: loaded.property.monthlyCondoFees + 10 },
    })
    expect(ids(edited)).toEqual(loadedIds)
  })
})

describe('formatApprovalConditionsMarkdown', () => {
  it('renders checked and unchecked rows and feeds the broker summary', () => {
    const input = toronto
    const report = buildUnderwritingReport(input)
    const items = buildApprovalConditions(input, report)
    const checked = [items[0].id, items[2].id]
    const markdown = formatApprovalConditionsMarkdown(items, checked)

    expect(markdown).toContain('## Conditions of Approval')
    expect(markdown).toContain(APPROVAL_CONDITIONS_DISCLAIMER)
    expect(markdown).toContain(`${checked.length} of ${items.length} conditions checked`)
    expect(markdown).toContain(`- [x] ${items[0].title}`)
    expect(markdown).toContain(`- [ ] ${items[1].title}`)
    expect(markdown).toContain(`- [x] ${items[2].title}`)

    const summary = formatBrokerSummaryText('Toronto file', input, report, '2026-12-19T18:00:00.000Z', checked)
    expect(summary).toContain('## Conditions of Approval')
    expect(summary).toContain(`- [x] ${items[0].title}`)
    expect(summary).toContain(`- [ ] ${items[1].title}`)
    expect(summary.indexOf('## Conditions of Approval')).toBeLessThan(summary.indexOf('Illustrative Canadian benchmark'))
  })
})
