import { describe, expect, it } from 'vitest'
import { SAMPLE_PRESETS } from './underwriting/presets'
import { buildUnderwritingReport } from './underwriting/report'
import { verdictCopy, VERDICT_ALTERNATIVE, VERDICT_LIKELY, VERDICT_NOT_YET, VERDICT_PRIVATE } from './plainLanguage'
import { applyCreditReportToProfile, parseCreditReportInput, redactSin } from './underwriting/creditReport'
import { torontoMunicipalLandTransferTax } from './underwriting/closingCosts'
import { cmhcPremiumRate } from './underwriting/insurance'
import { BENCHMARK_RULES_EFFECTIVE_DATE } from './underwriting/constants'
import {
  clearSavedScenarios,
  persistSavedScenarios,
  SAVED_SCENARIOS_STORAGE_KEY,
  type SavedScenario,
} from './underwriting/scenarios'
import type { UnderwritingInput } from './underwriting/types'

const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input

function clone(): UnderwritingInput {
  return structuredClone(toronto)
}

function headlineOf(input: UnderwritingInput) {
  const report = buildUnderwritingReport(input)
  return {
    headline: verdictCopy(report).headline,
    support: verdictCopy(report).support,
    reasons: verdictCopy(report).reasons,
    aFit: report.tiers.find((tier) => tier.tier === 'A')?.fit,
    aDetails: report.tiers.find((tier) => tier.tier === 'A')?.criteria.map((item) => item.detail).join(' ') ?? '',
  }
}

describe('red-team regression: verdict honesty', () => {
  it('uses guideline-fit headlines and keeps the illustrative sentence beside them', () => {
    expect(VERDICT_LIKELY).toBe('You likely fit major bank guidelines')
    expect(VERDICT_ALTERNATIVE).toBe('You may fit alternative lender guidelines')
    expect(VERDICT_PRIVATE).toBe('You may fit private lender guidelines')
    expect(VERDICT_NOT_YET).toBe('Not a fit yet')

    const strong = headlineOf(toronto)
    expect(strong.headline).toBe(VERDICT_LIKELY)
    expect(strong.support).toMatch(/not a formal lender pre-approval/i)
  })

  it('does not give an A-tier likely-fit headline to a 580 score', () => {
    const input = clone()
    input.borrower.creditScore = 580
    input.borrower.primaryGrossAnnualIncome = 180_000
    input.borrower.coBorrowerGrossAnnualIncome = 0
    input.borrower.monthlyOtherDebts = 0
    input.property.propertyValue = 500_000
    input.property.monthlyCondoFees = 0
    if (input.product.product !== 'mortgage') throw new Error('expected mortgage')
    input.product = { ...input.product, downPayment: 100_000, requestedAmount: 400_000, amortizationYears: 25 }
    const result = headlineOf(input)
    expect(result.headline).not.toBe(VERDICT_LIKELY)
    expect(result.headline).toBe(VERDICT_ALTERNATIVE)
    expect(result.aFit).not.toBe('strong_fit')
  })

  it('blocks an A-tier fit when the imported file has an open collection', () => {
    const collectionText = `EQUIFAX Credit Report
NORTH COLLECTIONS
Account Number ****3333 Member Number 123AB45678
Balance $2,400
Payment $0
Rating Code R9
Narrative Written off
Account Review`
    const parsed = parseCreditReportInput(collectionText)
    const next = applyCreditReportToProfile(clone(), parsed, [], 'borrower')
    const result = headlineOf(next)
    expect(result.headline).not.toBe(VERDICT_LIKELY)
    expect(result.aFit).not.toBe('strong_fit')
    expect(`${result.reasons.join(' ')} ${result.aDetails}`.toLowerCase()).toMatch(/collection/)
  })

  it('blocks an A-tier fit for a past-due amount or a 90-day late', () => {
    const pastDueText = `Creditor | Type | Balance | Limit | Payment | Past Due | Status
North Card | credit_card | 4200 | 5000 | 126 | 800 | late_90
Report date: 2026-01-15
Credit score: 740`
    const parsed = parseCreditReportInput(pastDueText)
    expect(parsed.tradelines[0]?.status).toBe('late_90_plus')
    const applied = applyCreditReportToProfile(clone(), parsed, parsed.tradelines.map((item) => item.id), 'borrower')
    const result = headlineOf(applied)
    expect(result.headline).not.toBe(VERDICT_LIKELY)
    expect(result.aFit).not.toBe('strong_fit')
    expect(`${result.reasons.join(' ')} ${result.aDetails}`.toLowerCase()).toMatch(/past-due|90/)
  })

  it('blocks an A-tier fit for an R7 rating', () => {
    const input = clone()
    input.creditFileFlags = {
      openCollection: false,
      severeRating: true,
      pastDue: false,
      late90Last24Months: false,
      reasons: ['An account is rated 7, 8, or 9, which is outside major bank guidelines.'],
    }
    const result = headlineOf(input)
    expect(result.aFit).not.toBe('strong_fit')
    expect(result.headline).not.toBe(VERDICT_LIKELY)
    expect(`${result.reasons.join(' ')} ${result.aDetails}`).toMatch(/7, 8, or 9|R7|rated/)
  })
})

describe('red-team regression: 30-year insured mortgages', () => {
  it('adds the 0.20% CMHC surcharge on an insured 30-year first-time buyer purchase', () => {
    const thirty = clone()
    thirty.property.propertyValue = 500_000
    thirty.property.monthlyCondoFees = 0
    if (thirty.product.product !== 'mortgage') throw new Error('expected mortgage')
    thirty.product = { ...thirty.product, downPayment: 50_000, requestedAmount: 450_000, amortizationYears: 30 }
    thirty.borrower.primaryGrossAnnualIncome = 140_000
    thirty.borrower.coBorrowerGrossAnnualIncome = 0
    thirty.closingCosts = { ...thirty.closingCosts, isFirstTimeBuyer: true, isNewBuild: false }
    const twentyFive = structuredClone(thirty)
    if (twentyFive.product.product !== 'mortgage' || thirty.product.product !== 'mortgage') throw new Error('expected mortgage')
    twentyFive.product = { ...thirty.product, amortizationYears: 25 }

    const insured30 = buildUnderwritingReport(thirty)
    const insured25 = buildUnderwritingReport(twentyFive)
    expect(insured25.equity.cmhcPremiumRate).toBe(0.031)
    expect(insured30.equity.cmhcPremiumRate).toBe(0.033)
    expect(insured30.equity.cmhcPremiumAmount).toBe(14_850)
    expect(cmhcPremiumRate(90, 30)).toBe(0.033)
  })

  it('does not insure a 30-year purchase unless the buyer is a first-time buyer or the home is a new build', () => {
    const thirty = clone()
    thirty.property.propertyValue = 500_000
    thirty.property.monthlyCondoFees = 0
    if (thirty.product.product !== 'mortgage') throw new Error('expected mortgage')
    thirty.product = { ...thirty.product, downPayment: 50_000, requestedAmount: 450_000, amortizationYears: 30 }
    thirty.closingCosts = { ...thirty.closingCosts, isFirstTimeBuyer: false, isNewBuild: false }
    const report = buildUnderwritingReport(thirty)
    expect(report.equity.cmhcPremiumAmount).toBe(0)
    expect(report.tiers.find((tier) => tier.tier === 'A')?.fit).not.toBe('strong_fit')
    expect(report.warnings.join(' ')).toMatch(/30-year|first-time|new build/i)

    const newBuild = structuredClone(thirty)
    newBuild.closingCosts = { ...newBuild.closingCosts, isNewBuild: true }
    expect(buildUnderwritingReport(newBuild).equity.cmhcPremiumRate).toBe(0.033)

    const uninsured = structuredClone(thirty)
    if (uninsured.product.product !== 'mortgage' || thirty.product.product !== 'mortgage') throw new Error('expected mortgage')
    uninsured.product = { ...thirty.product, downPayment: 100_000, requestedAmount: 400_000 }
    expect(buildUnderwritingReport(uninsured).equity.cmhcPremiumAmount).toBe(0)
    expect(buildUnderwritingReport(uninsured).equity.ltvPercent).toBeCloseTo(80, 6)
  })
})

describe('red-team regression: Toronto municipal land transfer tax', () => {
  it('uses the April 1, 2026 single-family luxury rates and keeps condo rates capped', () => {
    expect(torontoMunicipalLandTransferTax(3_500_000, 'single_family')).toBe(83_475)
    expect(torontoMunicipalLandTransferTax(3_500_000, 'other')).toBe(66_475)
    expect(torontoMunicipalLandTransferTax(850_000, 'single_family')).toBe(13_475)
  })
})

describe('red-team regression: rules date, tabular status, SIN, and saved data', () => {
  it('exposes one benchmark rules effective date', () => {
    expect(BENCHMARK_RULES_EFFECTIVE_DATE).toBe('April 1, 2026')
  })

  it('maps tabular late statuses onto the account', () => {
    const parsed = parseCreditReportInput(`Creditor | Type | Balance | Limit | Payment | Past Due | Status
North Card | credit_card | 4200 | 5000 | 126 | 800 | late_90
Report date: 2026-01-15
Credit score: 740`)
    expect(parsed.tradelines[0]?.status).toBe('late_90_plus')
  })

  it('redacts dotted and Luhn-valid SINs without touching dates, amounts, or non-Luhn account numbers', () => {
    expect(redactSin('SIN 046.454.286').redacted).toBe(true)
    expect(redactSin('SIN 046.454.286').text).not.toContain('046')
    expect(redactSin('File 046454286').redacted).toBe(true)
    expect(redactSin('Account Number 123456789').redacted).toBe(false)
    expect(redactSin('Report date: 2026-01-15').redacted).toBe(false)
    expect(redactSin('Balance $2,400.00').redacted).toBe(false)
    expect(redactSin('Payment history 111321000').redacted).toBe(false)

    const withAccount = parseCreditReportInput(`Equifax Canada
Report date: 2026-03-01
Credit score: 701
Creditor: Northwind Visa
Account type: credit card
Account Number 123456789
Balance: 2000
Monthly payment: 60`)
    expect(withAccount.warnings.some((warning) => warning.includes('Social Insurance Number'))).toBe(false)

    const withSin = parseCreditReportInput(`Equifax Canada
Report date: 2026-03-01
Credit score: 701
SIN 046454286
Creditor: Northwind Visa
Account type: credit card
Balance: 2000
Monthly payment: 60`)
    expect(withSin.warnings.some((warning) => warning.includes('Social Insurance Number'))).toBe(true)
  })

  it('clears the saved-scenarios localStorage key', () => {
    const storage = {
      data: {} as Record<string, string>,
      getItem(key: string) {
        return this.data[key] ?? null
      },
      setItem(key: string, value: string) {
        this.data[key] = value
      },
      removeItem(key: string) {
        delete this.data[key]
      },
    }
    const saved: SavedScenario[] = [
      {
        id: 'one',
        name: 'Sample',
        savedAt: '2026-04-01T00:00:00.000Z',
        input: toronto,
      },
    ]
    persistSavedScenarios(saved, storage)
    expect(storage.data[SAVED_SCENARIOS_STORAGE_KEY]).toBeTruthy()
    clearSavedScenarios(storage)
    expect(storage.data[SAVED_SCENARIOS_STORAGE_KEY]).toBeUndefined()
  })
})
