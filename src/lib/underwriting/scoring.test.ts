import { describe, expect, it } from 'vitest'
import { scoreLenderTiers, type ScoringContext } from './scoring'
import type { ProductRequest } from './types'

const purchase: ProductRequest = {
  product: 'mortgage',
  purpose: 'purchase',
  requestedAmount: 765_000,
  downPayment: 85_000,
  contractAnnualRate: 0.0489,
  amortizationYears: 25,
}

function context(overrides: Partial<ScoringContext> = {}): ScoringContext {
  return {
    product: purchase,
    employmentStatus: 'salaried',
    creditScore: 740,
    gdsPercent: 32,
    tdsPercent: 38,
    ltvPercent: 90,
    combinedLtvPercent: 90,
    minimumDownPaymentMet: true,
    purchasePrice: 850_000,
    requestedRevolving: 0,
    availableHelocRoom: null,
    monthlyOtherDebts: 400,
    monthlyHousingCosts: 3_200,
    grossMonthlyIncome: 12_000,
    propertyValue: 850_000,
    downPayment: 85_000,
    ...overrides,
  }
}

describe('A / B / C lender tier scoring', () => {
  it('marks a clean insured purchase as an A-tier strong fit', () => {
    const [aTier] = scoreLenderTiers(context())
    expect(aTier.fit).toBe('strong_fit')
    expect(aTier.criteria.find((item) => item.id === 'credit')?.status).toBe('pass')
    expect(aTier.criteria.find((item) => item.id === 'ltv')?.status).toBe('pass')
  })

  it('warns A-tier credit in the 650–679 band and fails below 650', () => {
    const warn = scoreLenderTiers(context({ creditScore: 679 }))[0]
    const fail = scoreLenderTiers(context({ creditScore: 649 }))[0]
    expect(warn.criteria.find((item) => item.id === 'credit')?.status).toBe('warn')
    expect(warn.fit).toBe('borderline')
    expect(fail.criteria.find((item) => item.id === 'credit')?.status).toBe('fail')
    expect(fail.fit).toBe('unlikely')
  })

  it('passes A-tier credit at 680', () => {
    const [aTier] = scoreLenderTiers(context({ creditScore: 680 }))
    expect(aTier.criteria.find((item) => item.id === 'credit')?.status).toBe('pass')
  })

  it('fails A-tier when GDS exceeds 39% or TDS exceeds 44%', () => {
    const gdsFail = scoreLenderTiers(context({ gdsPercent: 39.01 }))[0]
    const tdsFail = scoreLenderTiers(context({ tdsPercent: 44.01 }))[0]
    expect(gdsFail.criteria.find((item) => item.id === 'gds')?.status).toBe('fail')
    expect(tdsFail.criteria.find((item) => item.id === 'tds')?.status).toBe('fail')
  })

  it('passes A-tier GDS at 39% and TDS at 44%', () => {
    const [aTier] = scoreLenderTiers(context({ gdsPercent: 39, tdsPercent: 44 }))
    expect(aTier.criteria.find((item) => item.id === 'gds')?.status).toBe('pass')
    expect(aTier.criteria.find((item) => item.id === 'tds')?.status).toBe('pass')
  })

  it('warns A-tier for undocumented self-employed income and passes documented NOA income', () => {
    const [undocumented] = scoreLenderTiers(context({ employmentStatus: 'self_employed' }))
    const [documented] = scoreLenderTiers(
      context({ employmentStatus: 'self_employed', selfEmployedDocumented: true }),
    )
    expect(undocumented.criteria.find((item) => item.id === 'employment')?.status).toBe('warn')
    expect(undocumented.fit).toBe('borderline')
    expect(documented.criteria.find((item) => item.id === 'employment')?.status).toBe('pass')
    expect(documented.fit).toBe('strong_fit')
  })

  it('scores B-tier on B-tier ratios when they differ from A-tier ratios', () => {
    const [, bTier] = scoreLenderTiers(
      context({
        ltvPercent: 75,
        combinedLtvPercent: 75,
        gdsPercent: 42,
        tdsPercent: 46,
        bTierGdsPercent: 32,
        bTierTdsPercent: 36,
      }),
    )
    expect(bTier.criteria.find((item) => item.id === 'gds')?.status).toBe('pass')
    expect(bTier.criteria.find((item) => item.id === 'tds')?.status).toBe('pass')
    expect(bTier.fit).toBe('strong_fit')
  })

  it('fails B-tier LTV above 80% even when A-tier insured purchase LTV passes', () => {
    const [, bTier] = scoreLenderTiers(context({ ltvPercent: 90, combinedLtvPercent: 90 }))
    expect(bTier.criteria.find((item) => item.id === 'ltv')?.status).toBe('fail')
    expect(bTier.fit).toBe('unlikely')
  })

  it('warns B-tier credit in the 550–579 band and fails below 550', () => {
    const base = context({
      ltvPercent: 75,
      combinedLtvPercent: 75,
      downPayment: 212_500,
      product: { ...purchase, downPayment: 212_500, requestedAmount: 637_500 },
    })
    const warn = scoreLenderTiers({ ...base, creditScore: 579 })[1]
    const fail = scoreLenderTiers({ ...base, creditScore: 549 })[1]
    const pass = scoreLenderTiers({ ...base, creditScore: 580 })[1]
    expect(warn.criteria.find((item) => item.id === 'credit')?.status).toBe('warn')
    expect(fail.criteria.find((item) => item.id === 'credit')?.status).toBe('fail')
    expect(pass.criteria.find((item) => item.id === 'credit')?.status).toBe('pass')
  })

  it('fails B-tier when GDS or TDS exceeds 50%', () => {
    const [, bTier] = scoreLenderTiers(
      context({
        ltvPercent: 75,
        combinedLtvPercent: 75,
        gdsPercent: 50.01,
        tdsPercent: 50.01,
      }),
    )
    expect(bTier.criteria.find((item) => item.id === 'gds')?.status).toBe('fail')
    expect(bTier.criteria.find((item) => item.id === 'tds')?.status).toBe('fail')
  })

  it('scores HELOC A-tier against 65% standalone and 80% combined caps', () => {
    const heloc: ProductRequest = {
      product: 'heloc',
      requestedLimit: 200_000,
      contractAnnualRate: 0.0645,
      existingMortgageBalance: 620_000,
      existingMortgageContractRate: 0.0499,
      existingMortgageAmortizationYears: 25,
    }
    const pass = scoreLenderTiers(
      context({
        product: heloc,
        ltvPercent: 12.5,
        combinedLtvPercent: 64.17,
        requestedRevolving: 150_000,
        availableHelocRoom: 340_000,
        propertyValue: 1_200_000,
      }),
    )[0]
    const fail = scoreLenderTiers(
      context({
        product: heloc,
        ltvPercent: 66,
        combinedLtvPercent: 81,
        requestedRevolving: 400_000,
        availableHelocRoom: 340_000,
        propertyValue: 1_200_000,
      }),
    )[0]
    expect(pass.criteria.find((item) => item.id === 'ltv')?.status).toBe('pass')
    expect(pass.criteria.find((item) => item.id === 'combined_ltv')?.status).toBe('pass')
    expect(fail.criteria.find((item) => item.id === 'ltv')?.status).toBe('fail')
    expect(fail.criteria.find((item) => item.id === 'combined_ltv')?.status).toBe('fail')
  })

  it('marks C-tier LTV pass at 75%, warn at 75.01–80%, and fail above 80%', () => {
    const pass = scoreLenderTiers(context({ ltvPercent: 75, combinedLtvPercent: 75 }))[2]
    const warn = scoreLenderTiers(context({ ltvPercent: 75.01, combinedLtvPercent: 75.01 }))[2]
    const fail = scoreLenderTiers(context({ ltvPercent: 80.01, combinedLtvPercent: 80.01 }))[2]
    expect(pass.criteria.find((item) => item.id === 'ltv')?.status).toBe('pass')
    expect(warn.criteria.find((item) => item.id === 'ltv')?.status).toBe('warn')
    expect(fail.criteria.find((item) => item.id === 'ltv')?.status).toBe('fail')
  })

  it('marks C-tier not applicable for an unsecured line of credit', () => {
    const loc: ProductRequest = {
      product: 'line_of_credit',
      security: 'unsecured',
      requestedLimit: 25_000,
      contractAnnualRate: 0.0999,
      existingMortgageBalance: 0,
      existingMortgageContractRate: 0,
      existingMortgageAmortizationYears: 25,
    }
    const cTier = scoreLenderTiers(
      context({
        product: loc,
        ltvPercent: null,
        combinedLtvPercent: null,
        propertyValue: 0,
      }),
    )[2]
    expect(cTier.fit).toBe('not_applicable')
    expect(cTier.score).toBe(0)
  })
})
