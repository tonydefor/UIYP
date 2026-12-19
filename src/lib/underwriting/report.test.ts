import { describe, expect, it } from 'vitest'
import { monthlyMortgagePayment } from './mortgageMath'
import { defaultClosingCosts } from './closingCostDefaults'
import { disabledCoSigner, salariedSelfEmployedProfile, verifiedNoaProfile } from './portfolioDefaults'
import { buildUnderwritingReport } from './report'
import type { UnderwritingInput } from './types'

const torontoPurchase: UnderwritingInput = {
  borrower: {
    primaryGrossAnnualIncome: 128_000,
    coBorrowerGrossAnnualIncome: 92_000,
    employmentStatus: 'salaried',
    creditScore: 740,
    monthlyOtherDebts: 400,
    coSigner: disabledCoSigner(),
  },
  property: {
    propertyValue: 850_000,
    monthlyPropertyTax: 450,
    monthlyHeating: 120,
    monthlyCondoFees: 650,
    monthlyOccupancyCost: 0,
  },
  product: {
    product: 'mortgage',
    purpose: 'purchase',
    requestedAmount: 765_000,
    downPayment: 85_000,
    contractAnnualRate: 0.0489,
    amortizationYears: 25,
  },
  selfEmployed: salariedSelfEmployedProfile(),
  rentalProperties: [],
  rentalIncomeMethod: 'add_back_50',
  closingCosts: defaultClosingCosts(
    {
      product: 'mortgage',
      purpose: 'purchase',
      requestedAmount: 765_000,
      downPayment: 85_000,
      contractAnnualRate: 0.0489,
      amortizationYears: 25,
    },
    { isToronto: true, isFirstTimeBuyer: true },
  ),
}

describe('Underwriting report', () => {
  it('adds CMHC premium to an insured purchase and stress-tests the insured principal', () => {
    const report = buildUnderwritingReport(torontoPurchase)
    expect(report.equity.ltvPercent).toBeCloseTo(90, 6)
    expect(report.equity.cmhcPremiumRate).toBe(0.031)
    expect(report.equity.cmhcPremiumAmount).toBe(23_715)
    expect(report.equity.insuredPrincipal).toBe(788_715)
    expect(report.stressTest.qualifyingAnnualRate).toBe(0.0689)
    expect(report.ratios.qualifyingMonthlyPayment).toBeGreaterThan(report.ratios.contractMonthlyPayment)
    expect(report.ratios.condoFeesIncluded).toBe(325)
    expect(report.maxEstimatedMortgageATier).toBeGreaterThan(0)
  })

  it('does not insure a refinance and caps conventional refinance at 80% LTV in warnings', () => {
    const report = buildUnderwritingReport({
      ...torontoPurchase,
      property: { ...torontoPurchase.property, propertyValue: 720_000, monthlyCondoFees: 0 },
      product: {
        product: 'mortgage',
        purpose: 'refinance',
        requestedAmount: 600_000,
        downPayment: 0,
        contractAnnualRate: 0.0699,
        amortizationYears: 25,
      },
    })
    expect(report.equity.cmhcPremiumAmount).toBe(0)
    expect(report.equity.ltvPercent).toBeCloseTo(83.333, 2)
    expect(report.warnings.some((warning) => warning.includes('Refinance LTV'))).toBe(true)
  })

  it('computes HELOC room and a 25-year qualifying payment at the OSFI rate', () => {
    const report = buildUnderwritingReport({
      borrower: {
        primaryGrossAnnualIncome: 180_000,
        coBorrowerGrossAnnualIncome: 0,
        employmentStatus: 'self_employed',
        creditScore: 710,
        monthlyOtherDebts: 650,
        coSigner: disabledCoSigner(),
      },
      property: {
        propertyValue: 1_200_000,
        monthlyPropertyTax: 620,
        monthlyHeating: 180,
        monthlyCondoFees: 0,
        monthlyOccupancyCost: 0,
      },
      product: {
        product: 'heloc',
        requestedLimit: 150_000,
        contractAnnualRate: 0.0645,
        existingMortgageBalance: 620_000,
        existingMortgageContractRate: 0.0499,
        existingMortgageAmortizationYears: 25,
      },
      selfEmployed: verifiedNoaProfile(180_000),
      rentalProperties: [],
      rentalIncomeMethod: 'add_back_50',
      closingCosts: defaultClosingCosts({
        product: 'heloc',
        requestedLimit: 150_000,
        contractAnnualRate: 0.0645,
        existingMortgageBalance: 620_000,
        existingMortgageContractRate: 0.0499,
        existingMortgageAmortizationYears: 25,
      }),
    })

    expect(report.equity.availableHelocRoom).toBe(340_000)
    expect(report.stressTest.qualifyingAnnualRate).toBe(0.0845)
    expect(report.ratios.qualifyingMonthlyPayment).toBeCloseTo(
      monthlyMortgagePayment(150_000, 0.0845, 25),
      1,
    )
    expect(report.ratios.existingMortgageQualifyingPayment).toBeGreaterThan(0)
    expect(report.tiers[0].fit).toBe('unlikely')
    expect(report.tiers[1].fit).toBe('strong_fit')
  })

  it('applies the 3% payment rule to unsecured lines of credit and marks C-tier N/A', () => {
    const report = buildUnderwritingReport({
      borrower: {
        primaryGrossAnnualIncome: 78_000,
        coBorrowerGrossAnnualIncome: 0,
        employmentStatus: 'salaried',
        creditScore: 720,
        monthlyOtherDebts: 350,
        coSigner: disabledCoSigner(),
      },
      property: {
        propertyValue: 0,
        monthlyPropertyTax: 0,
        monthlyHeating: 0,
        monthlyCondoFees: 0,
        monthlyOccupancyCost: 1_850,
      },
      product: {
        product: 'line_of_credit',
        security: 'unsecured',
        requestedLimit: 25_000,
        contractAnnualRate: 0.0999,
        existingMortgageBalance: 0,
        existingMortgageContractRate: 0,
        existingMortgageAmortizationYears: 25,
      },
      selfEmployed: salariedSelfEmployedProfile(),
      rentalProperties: [],
      rentalIncomeMethod: 'add_back_50',
      closingCosts: defaultClosingCosts({
        product: 'line_of_credit',
        security: 'unsecured',
        requestedLimit: 25_000,
        contractAnnualRate: 0.0999,
        existingMortgageBalance: 0,
        existingMortgageContractRate: 0,
        existingMortgageAmortizationYears: 25,
      }),
    })

    expect(report.ratios.qualifyingMonthlyPayment).toBe(750)
    expect(report.ratios.monthlyQualifyingDebtPayments).toBe(1_100)
    expect(report.ratios.monthlyHousingCosts).toBe(1_850)
    expect(report.tiers[2].fit).toBe('not_applicable')
  })

  it('includes co-borrower income in GDS and TDS', () => {
    const solo = buildUnderwritingReport(torontoPurchase)
    const joint = buildUnderwritingReport({
      ...torontoPurchase,
      borrower: { ...torontoPurchase.borrower, coBorrowerGrossAnnualIncome: 120_000 },
    })
    expect(joint.ratios.grossAnnualIncome).toBe(248_000)
    expect(joint.ratios.gdsPercent).toBeLessThan(solo.ratios.gdsPercent)
  })
})
