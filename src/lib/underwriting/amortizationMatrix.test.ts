import { describe, expect, it } from 'vitest'
import {
  CMHC_30YR_SURCHARGE_RATE,
  computeAmortizationMatrix,
  computeRenewalShock,
  defaultRateTermConfigs,
  matrixStartingPrincipal,
  mortgagePaymentForCompounding,
  simulateMortgageTerm,
} from './amortizationMatrix'
import { disabledCoSigner } from './coSigner'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import type { UnderwritingInput } from './types'

const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
const altB = SAMPLE_PRESETS.find((preset) => preset.id === 'alt-b-refi')!.input
const rental = SAMPLE_PRESETS.find((preset) => preset.id === 'self-employed-rental')!.input
const heloc = SAMPLE_PRESETS.find((preset) => preset.id === 'self-employed-heloc')!.input

describe('simulateMortgageTerm', () => {
  it('keeps principal plus interest equal to total payments and principal plus renewal balance equal to the start', () => {
    const principal = 500_000
    const simulation = simulateMortgageTerm(principal, 0.0489, 25, 5, 'semi_annual')
    expect(simulation.principalPaid + simulation.interestPaid).toBeCloseTo(simulation.totalPaid, 8)
    expect(simulation.principalPaid + simulation.endingBalance).toBeCloseTo(principal, 6)
    expect(simulation.monthlyPayment).toBeCloseTo(
      mortgagePaymentForCompounding(principal, 0.0489, 25, 'semi_annual'),
      8,
    )
  })

  it('uses a higher monthly payment for monthly compounding than Canadian semi-annual compounding at the same rate', () => {
    const fixed = simulateMortgageTerm(400_000, 0.05, 25, 5, 'semi_annual')
    const variable = simulateMortgageTerm(400_000, 0.05, 25, 5, 'monthly')
    expect(variable.monthlyPayment).toBeGreaterThan(fixed.monthlyPayment)
    expect(variable.interestPaid).toBeGreaterThan(fixed.interestPaid)
  })
})

describe('CMHC 30-year surcharge', () => {
  it('adds the +0.20% surcharge on an insured 30-year purchase and not on 25-year, uninsured, or refinance files', () => {
    const insured25 = matrixStartingPrincipal(toronto, 25)
    const insured30 = matrixStartingPrincipal(toronto, 30)
    expect(insured25.cmhc30YrSurchargeApplied).toBe(false)
    expect(insured25.startingPrincipal).toBe(788_715)
    expect(insured30.cmhc30YrSurchargeApplied).toBe(true)
    expect(insured30.startingPrincipal).toBeCloseTo(765_000 * (1 + 0.031 + CMHC_30YR_SURCHARGE_RATE), 2)
    expect(insured30.cmhc30YrSurchargeNote).toContain('+0.20% CMHC')

    const uninsured: UnderwritingInput = {
      ...toronto,
      product: {
        product: 'mortgage',
        purpose: 'purchase',
        requestedAmount: 680_000,
        downPayment: 170_000,
        contractAnnualRate: 0.0489,
        amortizationYears: 25,
      },
    }
    expect(matrixStartingPrincipal(uninsured, 30).cmhc30YrSurchargeApplied).toBe(false)
    expect(matrixStartingPrincipal(uninsured, 30).startingPrincipal).toBe(680_000)

    expect(matrixStartingPrincipal(altB, 30).cmhc30YrSurchargeApplied).toBe(false)
    expect(matrixStartingPrincipal(altB, 30).startingPrincipal).toBe(540_000)
  })
})

describe('computeAmortizationMatrix', () => {
  it('returns six mortgage rows and matches live GDS/TDS for the default 5-year fixed 25-year row', () => {
    const rows = computeAmortizationMatrix(toronto)
    expect(rows).toHaveLength(6)
    expect(rows.map((row) => row.id)).toEqual([
      'fixed_3yr_25',
      'fixed_3yr_30',
      'fixed_5yr_25',
      'fixed_5yr_30',
      'variable_5yr_25',
      'variable_5yr_30',
    ])

    const report = buildUnderwritingReport(toronto)
    const defaultRow = rows.find((row) => row.id === 'fixed_5yr_25')
    expect(defaultRow?.config.annualRate).toBe(0.0489)
    expect(defaultRow?.monthlyPayment).toBeCloseTo(report.stressTest.contractMonthlyPayment, 2)
    expect(defaultRow?.qualifyingPayment).toBeCloseTo(report.stressTest.qualifyingMonthlyPayment, 2)
    expect(defaultRow?.gdsPct).toBeCloseTo(report.ratios.gdsPercent, 4)
    expect(defaultRow?.tdsPct).toBeCloseTo(report.ratios.tdsPercent, 4)
    expect(rows.find((row) => row.id === 'fixed_5yr_30')?.cmhc30YrSurchargeApplied).toBe(true)
  })

  it('includes co-signer and rental income in matrix GDS/TDS and returns no rows for a HELOC', () => {
    const coSigned: UnderwritingInput = {
      ...toronto,
      borrower: {
        ...toronto.borrower,
        coSigner: disabledCoSigner({
          enabled: true,
          annualIncome: 40_000,
          creditScore: 760,
          monthlyHousingCost: 1_200,
          monthlyDebtObligations: 300,
        }),
      },
    }
    const base = computeAmortizationMatrix(toronto).find((row) => row.id === 'fixed_5yr_25')
    const helped = computeAmortizationMatrix(coSigned).find((row) => row.id === 'fixed_5yr_25')
    expect(helped?.gdsPct ?? 100).toBeLessThan(base?.gdsPct ?? 0)
    expect(helped?.tdsPct ?? 0).not.toBe(base?.tdsPct)

    const rentalRow = computeAmortizationMatrix(rental).find((row) => row.id === 'fixed_5yr_25')
    const rentalReport = buildUnderwritingReport(rental)
    expect(rentalRow?.gdsPct).toBeCloseTo(rentalReport.ratios.gdsPercent, 4)
    expect(rentalRow?.tdsPct).toBeCloseTo(rentalReport.ratios.tdsPercent, 4)

    expect(computeAmortizationMatrix(heloc)).toEqual([])
  })

  it('applies editable rate overrides instead of the illustrative spreads', () => {
    const configs = defaultRateTermConfigs(0.0489, { fixed_3yr: 0.051, variable_5yr: 0.0499 })
    expect(configs[0].annualRate).toBe(0.051)
    expect(configs[1].annualRate).toBe(0.0489)
    expect(configs[2].annualRate).toBe(0.0499)
    const rows = computeAmortizationMatrix(toronto, { fixed_5yr: 0.0449 })
    expect(rows.find((row) => row.id === 'fixed_5yr_25')?.config.annualRate).toBe(0.0449)
  })
})

describe('computeRenewalShock', () => {
  it('computes payment delta, percent change, and projected TDS from -1% through +3% and a custom rate', () => {
    const row = computeAmortizationMatrix(altB).find((item) => item.id === 'fixed_5yr_25')
    expect(row).toBeDefined()
    const shock = computeRenewalShock(row!, altB, [-1, 0, 1, 2, 3], 0.0799)
    expect(shock.remainingAmortizationYears).toBe(20)
    expect(shock.rows).toHaveLength(6)

    const unchanged = shock.rows.find((item) => item.rateDeltaPct === 0 && !item.custom)
    expect(unchanged?.renewalRate).toBeCloseTo(row!.config.annualRate, 8)
    expect(unchanged?.renewalMonthlyPayment).toBeCloseTo(
      mortgagePaymentForCompounding(row!.balanceAtRenewal, row!.config.annualRate, 20, 'semi_annual'),
      8,
    )

    const upTwo = shock.rows.find((item) => item.rateDeltaPct === 2 && !item.custom)
    expect(upTwo?.renewalRate).toBeCloseTo(row!.config.annualRate + 0.02, 8)
    expect(upTwo?.monthlyPaymentDelta).toBeCloseTo(upTwo!.renewalMonthlyPayment - row!.monthlyPayment, 8)
    expect(upTwo?.percentChange).toBeCloseTo((upTwo!.monthlyPaymentDelta / row!.monthlyPayment) * 100, 8)
    expect(upTwo?.projectedTdsPct ?? 0).toBeGreaterThan(unchanged?.projectedTdsPct ?? 0)

    const custom = shock.rows.find((item) => item.custom)
    expect(custom?.renewalRate).toBe(0.0799)
    expect(custom?.renewalMonthlyPayment).toBeCloseTo(
      mortgagePaymentForCompounding(row!.balanceAtRenewal, 0.0799, 20, 'semi_annual'),
      8,
    )
  })

  it('floors a deeply negative renewal rate at 0.50%', () => {
    const row = computeAmortizationMatrix(toronto).find((item) => item.id === 'fixed_5yr_25')
    const shock = computeRenewalShock(row!, toronto, [-10])
    expect(shock.rows[0].renewalRate).toBe(0.005)
  })
})
