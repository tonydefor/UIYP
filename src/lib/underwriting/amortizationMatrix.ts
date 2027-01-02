import { INSURED_PURCHASE_PRICE_CAP } from './constants'
import { downPaymentMeetsMinimum, loanToValuePercent } from './downPayment'
import { cmhcPremiumRate, insuredAmortizationAllowed, isInsurableLtv } from './insurance'
import { amortizationMonths, roundCents } from './mortgageMath'
import { tierMonthlyDebts, tierMonthlyIncome } from './qualifying'
import { canadianMonthlyRate, qualifyingAnnualRate } from './rates'
import { gdsPercent, monthlyHousingCosts, tdsPercent } from './ratios'
import type { UnderwritingInput } from './types'

export const FIXED_3YR_SPREAD = 0.0015
export const VARIABLE_5YR_SPREAD = 0.0035
export { CMHC_AMORTIZATION_SURCHARGE_RATE as CMHC_30YR_SURCHARGE_RATE } from './constants'
export const RENEWAL_RATE_FLOOR = 0.005
export const DEFAULT_RENEWAL_RATE_DELTAS_PCT = [-1, 0, 1, 2, 3] as const

export type RateTermId = 'fixed_3yr' | 'fixed_5yr' | 'variable_5yr'
export type RateCompounding = 'semi_annual' | 'monthly'
export type MatrixAmortizationYears = 25 | 30

export type RateTermConfig = {
  id: RateTermId
  label: string
  termYears: 3 | 5
  rateType: 'fixed' | 'variable'
  annualRate: number
  compounding: RateCompounding
}

export type RateTermOverrides = Partial<Record<RateTermId, number>>

export type TermSimulation = {
  monthlyPayment: number
  principalPaid: number
  interestPaid: number
  endingBalance: number
  totalPaid: number
}

export type TermMatrixRow = {
  id: string
  config: RateTermConfig
  amortizationYears: MatrixAmortizationYears
  startingPrincipal: number
  qualifyingRate: number
  monthlyPayment: number
  qualifyingPayment: number
  principalPaidOverTerm: number
  interestPaidOverTerm: number
  balanceAtRenewal: number
  remainingAmortizationYears: number
  gdsPct: number
  tdsPct: number
  cmhc30YrSurchargeApplied: boolean
  cmhc30YrSurchargeNote: string | null
}

export type RenewalShockRow = {
  rateDeltaPct: number
  renewalRate: number
  renewalMonthlyPayment: number
  monthlyPaymentDelta: number
  percentChange: number
  projectedTdsPct: number
  custom: boolean
}

export type RenewalShockResult = {
  rowId: string
  balanceAtRenewal: number
  remainingAmortizationYears: number
  initialMonthlyPayment: number
  rows: RenewalShockRow[]
}

export const CMHC_30YR_SURCHARGE_NOTE =
  'Illustrative +0.20% CMHC premium surcharge for a 30-year insured amortization, used here as the public first-time buyer / new-build benchmark.'

export function monthlyRateForCompounding(annualRate: number, compounding: RateCompounding): number {
  if (annualRate === 0) {
    return 0
  }
  if (compounding === 'monthly') {
    return annualRate / 12
  }
  return canadianMonthlyRate(annualRate)
}

export function mortgagePaymentForCompounding(
  principal: number,
  annualRate: number,
  amortizationYears: number,
  compounding: RateCompounding,
): number {
  if (principal <= 0 || amortizationYears <= 0) {
    return 0
  }

  const months = amortizationMonths(amortizationYears)
  const monthlyRate = monthlyRateForCompounding(annualRate, compounding)
  if (monthlyRate === 0) {
    return principal / months
  }

  const growth = (1 + monthlyRate) ** months
  return (principal * monthlyRate * growth) / (growth - 1)
}

export function simulateMortgageTerm(
  principal: number,
  annualRate: number,
  amortizationYears: number,
  termYears: number,
  compounding: RateCompounding,
): TermSimulation {
  const monthlyPayment = mortgagePaymentForCompounding(principal, annualRate, amortizationYears, compounding)
  const monthlyRate = monthlyRateForCompounding(annualRate, compounding)
  const termMonths = Math.max(0, Math.round(termYears * 12))
  let balance = Math.max(0, principal)
  let principalPaid = 0
  let interestPaid = 0

  for (let month = 0; month < termMonths && balance > 0; month += 1) {
    const interest = balance * monthlyRate
    const principalPortion = Math.min(balance, Math.max(0, monthlyPayment - interest))
    balance -= principalPortion
    principalPaid += principalPortion
    interestPaid += interest
  }

  return {
    monthlyPayment,
    principalPaid,
    interestPaid,
    endingBalance: balance,
    totalPaid: principalPaid + interestPaid,
  }
}

export function defaultRateTermConfigs(contractRate: number, overrides: RateTermOverrides = {}): RateTermConfig[] {
  const base = Math.max(0, contractRate)
  return [
    {
      id: 'fixed_3yr',
      label: '3-Yr Fixed',
      termYears: 3,
      rateType: 'fixed',
      annualRate: overrides.fixed_3yr ?? base + FIXED_3YR_SPREAD,
      compounding: 'semi_annual',
    },
    {
      id: 'fixed_5yr',
      label: '5-Yr Fixed',
      termYears: 5,
      rateType: 'fixed',
      annualRate: overrides.fixed_5yr ?? base,
      compounding: 'semi_annual',
    },
    {
      id: 'variable_5yr',
      label: '5-Yr Variable',
      termYears: 5,
      rateType: 'variable',
      annualRate: overrides.variable_5yr ?? base + VARIABLE_5YR_SPREAD,
      compounding: 'monthly',
    },
  ]
}

function mortgageLoanAmount(input: UnderwritingInput): number {
  if (input.product.product !== 'mortgage') {
    return 0
  }
  if (input.product.purpose === 'purchase') {
    return Math.max(0, input.property.propertyValue - Math.max(0, input.product.downPayment))
  }
  return Math.max(0, input.product.requestedAmount)
}

function insuredPurchase(input: UnderwritingInput, loanAmount: number, amortizationYears: number): boolean {
  if (input.product.product !== 'mortgage' || input.product.purpose !== 'purchase') {
    return false
  }
  const ltv = loanToValuePercent(loanAmount, input.property.propertyValue)
  return (
    ltv !== null &&
    isInsurableLtv(ltv) &&
    input.property.propertyValue < INSURED_PURCHASE_PRICE_CAP &&
    downPaymentMeetsMinimum(input.property.propertyValue, input.product.downPayment) &&
    insuredAmortizationAllowed(
      amortizationYears,
      input.closingCosts.isFirstTimeBuyer,
      input.closingCosts.isNewBuild === true,
    )
  )
}

export function matrixStartingPrincipal(
  input: UnderwritingInput,
  amortizationYears: MatrixAmortizationYears,
): { startingPrincipal: number; cmhc30YrSurchargeApplied: boolean; cmhc30YrSurchargeNote: string | null } {
  const loanAmount = mortgageLoanAmount(input)
  if (!insuredPurchase(input, loanAmount, amortizationYears)) {
    return {
      startingPrincipal: roundCents(loanAmount),
      cmhc30YrSurchargeApplied: false,
      cmhc30YrSurchargeNote: null,
    }
  }

  const ltv = loanToValuePercent(loanAmount, input.property.propertyValue) ?? 0
  const surchargeApplied = amortizationYears === 30
  const premiumRate = cmhcPremiumRate(ltv, amortizationYears)
  return {
    startingPrincipal: roundCents(loanAmount + roundCents(loanAmount * premiumRate)),
    cmhc30YrSurchargeApplied: surchargeApplied,
    cmhc30YrSurchargeNote: surchargeApplied ? CMHC_30YR_SURCHARGE_NOTE : null,
  }
}

function mortgageHousingAndDebts(input: UnderwritingInput, mortgagePayment: number): {
  housing: number
  debts: number
  income: number
} {
  return {
    housing: monthlyHousingCosts({
      qualifyingMortgagePayment: mortgagePayment,
      qualifyingHelocPayment: 0,
      monthlyPropertyTax: input.property.monthlyPropertyTax,
      monthlyHeating: input.property.monthlyHeating,
      monthlyCondoFees: input.property.monthlyCondoFees,
    }),
    debts: tierMonthlyDebts(input),
    income: tierMonthlyIncome(input, 'A'),
  }
}

function matrixRatios(input: UnderwritingInput, qualifyingPayment: number): { gdsPct: number; tdsPct: number } {
  const { housing, debts, income } = mortgageHousingAndDebts(input, qualifyingPayment)
  return {
    gdsPct: gdsPercent(housing, income),
    tdsPct: tdsPercent(housing, debts, income),
  }
}

export function computeAmortizationMatrix(
  input: UnderwritingInput,
  rateOverrides: RateTermOverrides = {},
): TermMatrixRow[] {
  if (input.product.product !== 'mortgage') {
    return []
  }

  const configs = defaultRateTermConfigs(input.product.contractAnnualRate, rateOverrides)
  const amortizations: MatrixAmortizationYears[] = [25, 30]
  const rows: TermMatrixRow[] = []

  for (const config of configs) {
    for (const amortizationYears of amortizations) {
      const principal = matrixStartingPrincipal(input, amortizationYears)
      const qualifyingRate = qualifyingAnnualRate(config.annualRate)
      const simulation = simulateMortgageTerm(
        principal.startingPrincipal,
        config.annualRate,
        amortizationYears,
        config.termYears,
        config.compounding,
      )
      const qualifyingPayment = mortgagePaymentForCompounding(
        principal.startingPrincipal,
        qualifyingRate,
        amortizationYears,
        config.compounding,
      )
      const ratios = matrixRatios(input, qualifyingPayment)

      rows.push({
        id: `${config.id}_${amortizationYears}`,
        config,
        amortizationYears,
        startingPrincipal: principal.startingPrincipal,
        qualifyingRate,
        monthlyPayment: simulation.monthlyPayment,
        qualifyingPayment,
        principalPaidOverTerm: simulation.principalPaid,
        interestPaidOverTerm: simulation.interestPaid,
        balanceAtRenewal: simulation.endingBalance,
        remainingAmortizationYears: amortizationYears - config.termYears,
        gdsPct: ratios.gdsPct,
        tdsPct: ratios.tdsPct,
        cmhc30YrSurchargeApplied: principal.cmhc30YrSurchargeApplied,
        cmhc30YrSurchargeNote: principal.cmhc30YrSurchargeNote,
      })
    }
  }

  return rows
}

function renewalRateFromDelta(baseRate: number, rateDeltaPct: number): number {
  return Math.max(RENEWAL_RATE_FLOOR, baseRate + rateDeltaPct / 100)
}

function shockRow(
  row: TermMatrixRow,
  input: UnderwritingInput,
  renewalRate: number,
  rateDeltaPct: number,
  custom: boolean,
): RenewalShockRow {
  const renewalMonthlyPayment = mortgagePaymentForCompounding(
    row.balanceAtRenewal,
    renewalRate,
    row.remainingAmortizationYears,
    row.config.compounding,
  )
  const monthlyPaymentDelta = renewalMonthlyPayment - row.monthlyPayment
  const { housing, debts, income } = mortgageHousingAndDebts(input, renewalMonthlyPayment)

  return {
    rateDeltaPct,
    renewalRate,
    renewalMonthlyPayment,
    monthlyPaymentDelta,
    percentChange: row.monthlyPayment > 0 ? (monthlyPaymentDelta / row.monthlyPayment) * 100 : 0,
    projectedTdsPct: tdsPercent(housing, debts, income),
    custom,
  }
}

export function computeRenewalShock(
  row: TermMatrixRow,
  input: UnderwritingInput,
  rateDeltas: readonly number[] = DEFAULT_RENEWAL_RATE_DELTAS_PCT,
  customRenewalRate?: number,
): RenewalShockResult {
  const rows = rateDeltas.map((rateDeltaPct) =>
    shockRow(row, input, renewalRateFromDelta(row.config.annualRate, rateDeltaPct), rateDeltaPct, false),
  )

  if (customRenewalRate !== undefined) {
    const renewalRate = Math.max(RENEWAL_RATE_FLOOR, customRenewalRate)
    rows.push(shockRow(row, input, renewalRate, (renewalRate - row.config.annualRate) * 100, true))
  }

  return {
    rowId: row.id,
    balanceAtRenewal: row.balanceAtRenewal,
    remainingAmortizationYears: row.remainingAmortizationYears,
    initialMonthlyPayment: row.monthlyPayment,
    rows,
  }
}
