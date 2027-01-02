import { describe, expect, it } from 'vitest'
import {
  albertaTitleAndMortgageFees,
  britishColumbiaPropertyTransferTax,
  computeClosingCosts,
  computeLandTransferTax,
  manitobaLandTransferTax,
  newfoundlandRegistrationFee,
  ontarioLandTransferTax,
  quebecWelcomeTax,
  saskatchewanTitleTransferFee,
  torontoMunicipalLandTransferTax,
} from './closingCosts'
import { defaultClosingCosts } from './closingCostDefaults'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import { applyWhatIf, EMPTY_WHAT_IF } from './whatIf'
import type { ClosingCostInputs, ProductRequest } from './types'

const purchase: ProductRequest = {
  product: 'mortgage',
  purpose: 'purchase',
  requestedAmount: 765_000,
  downPayment: 85_000,
  contractAnnualRate: 0.0489,
  amortizationYears: 25,
}

function costs(overrides: Partial<ClosingCostInputs> = {}): ClosingCostInputs {
  return defaultClosingCosts(purchase, overrides)
}

describe('Ontario and Toronto land transfer tax', () => {
  it('applies the Ontario marginal brackets and caps the first-time buyer rebate at $4,000', () => {
    expect(ontarioLandTransferTax(850_000)).toBe(13_475)
    const withRebate = computeLandTransferTax({
      province: 'ON',
      isToronto: false,
      isFirstTimeBuyer: true,
      purchasePrice: 850_000,
      mortgageAmount: 765_000,
    })
    expect(withRebate.provincialTax).toBe(13_475)
    expect(withRebate.provincialRebate).toBe(4_000)
    expect(withRebate.netLandTransferTax).toBe(9_475)

    const smallPurchase = computeLandTransferTax({
      province: 'ON',
      isToronto: false,
      isFirstTimeBuyer: true,
      purchasePrice: 300_000,
      mortgageAmount: 240_000,
    })
    expect(smallPurchase.provincialRebate).toBe(smallPurchase.provincialTax)
  })

  it('adds Toronto MLTT, including the luxury tier above $3,000,000, and the $4,475 rebate', () => {
    expect(torontoMunicipalLandTransferTax(850_000)).toBe(13_475)
    expect(torontoMunicipalLandTransferTax(3_500_000)).toBe(83_475)
    expect(torontoMunicipalLandTransferTax(3_500_000, 'other')).toBe(66_475)
    expect(torontoMunicipalLandTransferTax(3_500_000)).toBeGreaterThan(ontarioLandTransferTax(3_500_000))

    const toronto = computeLandTransferTax({
      province: 'ON',
      isToronto: true,
      isFirstTimeBuyer: true,
      purchasePrice: 850_000,
      mortgageAmount: 765_000,
    })
    expect(toronto.municipalTax).toBe(13_475)
    expect(toronto.municipalRebate).toBe(4_475)
    expect(toronto.provincialRebate + toronto.municipalRebate).toBe(8_475)
    expect(toronto.netLandTransferTax).toBe(18_475)
  })
})

describe('BC, Quebec, Alberta, and other provincial schedules', () => {
  it('applies BC PTT brackets and the first-time buyer exemption bands', () => {
    expect(britishColumbiaPropertyTransferTax(800_000)).toBe(14_000)
    const full = computeLandTransferTax({
      province: 'BC',
      isToronto: false,
      isFirstTimeBuyer: true,
      purchasePrice: 800_000,
      mortgageAmount: 640_000,
    })
    expect(full.provincialRebate).toBe(8_000)

    const phaseOut = computeLandTransferTax({
      province: 'BC',
      isToronto: false,
      isFirstTimeBuyer: true,
      purchasePrice: 850_000,
      mortgageAmount: 680_000,
    })
    expect(phaseOut.provincialTax).toBe(15_000)
    expect(phaseOut.provincialRebate).toBe(3_200)

    const none = computeLandTransferTax({
      province: 'BC',
      isToronto: false,
      isFirstTimeBuyer: true,
      purchasePrice: 860_000,
      mortgageAmount: 688_000,
    })
    expect(none.provincialRebate).toBe(0)
  })

  it('calculates Quebec welcome tax, Alberta title fees, and the other provincial schedules', () => {
    expect(quebecWelcomeTax(400_000)).toBe(4_232.5)
    expect(albertaTitleAndMortgageFees(500_000, 400_000)).toBe(1_000)
    expect(manitobaLandTransferTax(300_000)).toBe(3_650)
    expect(saskatchewanTitleTransferFee(400_000)).toBe(1_600)
    expect(newfoundlandRegistrationFee(100_000)).toBe(498)

    expect(
      computeLandTransferTax({
        province: 'NS',
        isToronto: false,
        isFirstTimeBuyer: false,
        purchasePrice: 400_000,
        mortgageAmount: 320_000,
      }).provincialTax,
    ).toBe(6_000)
    expect(
      computeLandTransferTax({
        province: 'NB',
        isToronto: false,
        isFirstTimeBuyer: false,
        purchasePrice: 400_000,
        mortgageAmount: 320_000,
      }).provincialTax,
    ).toBe(4_000)
    expect(
      computeLandTransferTax({
        province: 'PE',
        isToronto: false,
        isFirstTimeBuyer: true,
        purchasePrice: 350_000,
        mortgageAmount: 280_000,
      }).netLandTransferTax,
    ).toBe(0)
  })
})

describe('CMHC PST and cash to close', () => {
  it('charges provincial CMHC PST in cash and drops it to zero at or below 80% LTV', () => {
    const ontario = buildUnderwritingReport(SAMPLE_PRESETS[0].input)
    expect(ontario.equity.cmhcPremiumAmount).toBe(23_715)
    expect(ontario.closingCosts.cmhcPstRate).toBe(0.08)
    expect(ontario.closingCosts.cmhcPstAmount).toBe(1_897.2)
    expect(ontario.closingCosts.landTransferTax.provincialRebate + ontario.closingCosts.landTransferTax.municipalRebate).toBe(
      8_475,
    )

    for (const [province, rate] of [
      ['QC', 0.09],
      ['SK', 0.06],
      ['MB', 0.07],
      ['BC', 0],
      ['AB', 0],
    ] as const) {
      const report = buildUnderwritingReport({
        ...SAMPLE_PRESETS[0].input,
        closingCosts: { ...SAMPLE_PRESETS[0].input.closingCosts, province, isToronto: false },
      })
      expect(report.closingCosts.cmhcPstRate).toBe(rate)
      expect(report.closingCosts.cmhcPstAmount).toBe(Math.round(23_715 * rate * 100) / 100)
    }

    const conventional = buildUnderwritingReport({
      ...SAMPLE_PRESETS[0].input,
      product: {
        ...SAMPLE_PRESETS[0].input.product,
        product: 'mortgage',
        purpose: 'purchase',
        downPayment: 170_000,
        requestedAmount: 680_000,
        contractAnnualRate: 0.0489,
        amortizationYears: 25,
      },
    })
    expect(conventional.equity.ltvPercent).toBeCloseTo(80, 6)
    expect(conventional.equity.cmhcPremiumAmount).toBe(0)
    expect(conventional.closingCosts.cmhcPstAmount).toBe(0)
  })

  it('updates cash to close and CMHC PST when what-if extra down payment crosses 80% LTV', () => {
    const base = SAMPLE_PRESETS[0].input
    const before = buildUnderwritingReport(base)
    const afterInput = applyWhatIf(base, { ...EMPTY_WHAT_IF, extraDownPayment: 85_000 })
    const after = buildUnderwritingReport(afterInput)

    expect(before.closingCosts.cmhcPstAmount).toBeGreaterThan(0)
    expect(after.equity.cmhcPremiumAmount).toBe(0)
    expect(after.closingCosts.cmhcPstAmount).toBe(0)
    expect(after.closingCosts.downPayment).toBe(170_000)
    expect(after.closingCosts.totalCashToClose).toBe(
      after.closingCosts.downPayment + after.closingCosts.totalClosingCosts,
    )
    expect(after.closingCosts.totalCashToClose).not.toBe(before.closingCosts.totalCashToClose)
  })

  it('uses fee estimates without LTT for refinance and HELOC, and marks unsecured LOC not applicable', () => {
    const refinance = computeClosingCosts({
      product: {
        product: 'mortgage',
        purpose: 'refinance',
        requestedAmount: 540_000,
        downPayment: 0,
        contractAnnualRate: 0.0699,
        amortizationYears: 25,
      },
      propertyValue: 720_000,
      closingCosts: defaultClosingCosts({
        product: 'mortgage',
        purpose: 'refinance',
        requestedAmount: 540_000,
        downPayment: 0,
        contractAnnualRate: 0.0699,
        amortizationYears: 25,
      }),
      mortgageAmount: 540_000,
      downPayment: 0,
      cmhcPremiumAmount: 0,
    })
    expect(refinance.landTransferTax.netLandTransferTax).toBe(0)
    expect(refinance.cmhcPstAmount).toBe(0)
    expect(refinance.totalClosingCosts).toBe(1_500)
    expect(refinance.totalCashToClose).toBe(1_500)

    const heloc = buildUnderwritingReport(SAMPLE_PRESETS[1].input)
    expect(heloc.closingCosts.landTransferTax.netLandTransferTax).toBe(0)
    expect(heloc.closingCosts.totalCashToClose).toBe(1_500)

    const loc = buildUnderwritingReport(SAMPLE_PRESETS[3].input)
    expect(loc.closingCosts.applicable).toBe(false)
    expect(loc.closingCosts.totalCashToClose).toBe(0)
    expect(loc.closingCosts.totalClosingCosts).toBe(0)
  })

  it('builds a Toronto first-time buyer cash-to-close total from down payment and net closing costs', () => {
    const report = buildUnderwritingReport({
      ...SAMPLE_PRESETS[0].input,
      closingCosts: costs({ isToronto: true, isFirstTimeBuyer: true }),
    })
    expect(report.closingCosts.totalClosingCosts).toBe(23_072.2)
    expect(report.closingCosts.totalCashToClose).toBe(108_072.2)
    expect(report.closingCosts.lenderClosingCostBuffer15Pct).toBe(12_750)
  })
})
