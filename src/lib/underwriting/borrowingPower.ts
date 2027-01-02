import {
  HELOC_ILLUSTRATIVE_AMORTIZATION_YEARS,
  INSURED_PURCHASE_MAX_LTV,
  INSURED_PURCHASE_PRICE_CAP,
  LOC_UNSECURED_PAYMENT_RATE,
  SECURED_LOC_ILLUSTRATIVE_AMORTIZATION_YEARS,
  UNINSURED_MAX_LTV,
} from './constants'
import { publicCanadianBenchmarkProvider } from './providers'
import type { LenderCriteriaProvider } from './providers'
import {
  downPaymentMeetsMinimum,
  maxPurchasePriceForDownPayment,
  minimumDownPayment,
} from './downPayment'
import { availableHelocRoom } from './heloc'
import { insuredAmortizationAllowed, insuredPrincipal, isInsurableLtv } from './insurance'
import { monthlyMortgagePayment, principalFromMonthlyPayment, roundCents } from './mortgageMath'
import { qualifyingAnnualRate } from './rates'
import { effectiveCreditScore, mortgagePrimaryCreditCaveat, mortgagePrimaryCreditCaveatNote } from './coSigner'
import {
  isConsumerProduct,
  studentProgramCap,
  vehicleAgeYears,
} from './consumerCredit'
import { principalFromMonthlyInstallment } from './installmentMath'
import { tierMonthlyDebts, tierMonthlyIncome } from './qualifying'
import {
  STUDENT_LOC_PAYMENT_RATE,
  VEHICLE_A_MAX_AGE,
  VEHICLE_B_MAX_AGE,
  VEHICLE_C_MAX_AGE,
} from './constants'
import { includedCondoFees } from './ratios'
import type {
  BindingConstraint,
  LenderTierId,
  TierBorrowingPower,
  UnderwritingInput,
} from './types'

type RatioCaps = {
  gdsMax: number | null
  tdsMax: number | null
  ltvMax: number
  creditPass: number | null
}

function tierCaps(
  input: UnderwritingInput,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): RatioCaps {
  const policy = provider.getTierPolicy(input.product.product, tier)
  if (tier === 'C') {
    return {
      gdsMax: null,
      tdsMax: null,
      ltvMax: (policy.maxLtvPct ?? 75) / 100,
      creditPass: null,
    }
  }
  return {
    gdsMax: policy.maxGdsPct ?? null,
    tdsMax: policy.maxTdsPct,
    ltvMax: (policy.maxLtvPct ?? UNINSURED_MAX_LTV * 100) / 100,
    creditPass: policy.minCreditScore,
  }
}

function shelterCosts(input: UnderwritingInput): number {
  return (
    input.property.monthlyPropertyTax +
    input.property.monthlyHeating +
    includedCondoFees(input.property.monthlyCondoFees)
  )
}

function monthlyIncome(input: UnderwritingInput, tier: LenderTierId): number {
  return tierMonthlyIncome(input, tier)
}

function monthlyDebts(input: UnderwritingInput): number {
  return tierMonthlyDebts(input)
}

function maxPaymentFromRatios(params: {
  monthlyIncome: number
  monthlyOtherDebts: number
  fixedHousing: number
  gdsMax: number | null
  tdsMax: number | null
}): { maxPayment: number; binding: BindingConstraint } {
  if (params.gdsMax === null || params.tdsMax === null) {
    return { maxPayment: Number.POSITIVE_INFINITY, binding: 'ltv' }
  }
  if (params.monthlyIncome <= 0) {
    return { maxPayment: 0, binding: 'gds' }
  }

  const gdsPayment = (params.gdsMax / 100) * params.monthlyIncome - params.fixedHousing
  const tdsPayment = (params.tdsMax / 100) * params.monthlyIncome - params.fixedHousing - params.monthlyOtherDebts
  if (gdsPayment <= tdsPayment) {
    return { maxPayment: Math.max(0, gdsPayment), binding: 'gds' }
  }
  return { maxPayment: Math.max(0, tdsPayment), binding: 'tds' }
}

function creditGate(
  tier: LenderTierId,
  creditScore: number,
  caps: RatioCaps,
): { eligible: boolean; constraint: BindingConstraint | null; reason: string | null } {
  if (caps.creditPass === null) {
    return { eligible: true, constraint: null, reason: null }
  }
  if (creditScore + 1e-9 >= caps.creditPass) {
    return { eligible: true, constraint: null, reason: null }
  }
  return {
    eligible: false,
    constraint: 'credit_score',
    reason: `Credit score ${Math.round(creditScore)} is below the ${tier}-tier ${caps.creditPass} pass mark.`,
  }
}

function withCreditGate(
  result: TierBorrowingPower,
  creditScore: number,
  caps: RatioCaps,
): TierBorrowingPower {
  const gate = creditGate(result.tier, creditScore, caps)
  if (gate.eligible || !result.applicable) {
    return { ...result, eligible: result.applicable && gate.eligible }
  }
  return {
    ...result,
    eligible: false,
    bindingConstraint: 'credit_score',
    reason: `${gate.reason} Dollar capacity shown is limited by income, equity, and down payment only.`,
  }
}

function notApplicable(tier: LenderTierId, reason: string): TierBorrowingPower {
  return {
    tier,
    applicable: false,
    eligible: false,
    maxBorrowingAmount: 0,
    maxPurchasePrice: null,
    bindingConstraint: 'not_applicable',
    reason,
  }
}

function purchaseInsuredAllowed(input: UnderwritingInput): boolean {
  if (input.product.product !== 'mortgage') {
    return false
  }
  return insuredAmortizationAllowed(
    input.product.amortizationYears,
    input.closingCosts.isFirstTimeBuyer,
    input.closingCosts.isNewBuild === true,
  )
}

function purchasePrincipal(loanAmount: number, price: number, allowInsured: boolean, input: UnderwritingInput): number {
  if (loanAmount <= 0 || price <= 0) {
    return 0
  }
  const ltv = (loanAmount / price) * 100
  const amortizationYears = input.product.product === 'mortgage' ? input.product.amortizationYears : 25
  if (allowInsured && purchaseInsuredAllowed(input) && isInsurableLtv(ltv) && price < INSURED_PURCHASE_PRICE_CAP) {
    return insuredPrincipal(loanAmount, ltv, amortizationYears)
  }
  return loanAmount
}

function purchaseFitsIncome(
  price: number,
  downPayment: number,
  input: UnderwritingInput,
  tier: LenderTierId,
  caps: RatioCaps,
  allowInsured: boolean,
): { fits: boolean; gdsFail: boolean; tdsFail: boolean } {
  if (caps.gdsMax === null || caps.tdsMax === null) {
    return { fits: true, gdsFail: false, tdsFail: false }
  }

  const loan = Math.max(0, price - downPayment)
  const principal = purchasePrincipal(loan, price, allowInsured, input)
  const payment = monthlyMortgagePayment(
    principal,
    qualifyingAnnualRate(input.product.product === 'mortgage' ? input.product.contractAnnualRate : 0),
    input.product.product === 'mortgage' ? input.product.amortizationYears : 25,
  )
  const housing = payment + shelterCosts(input)
  const income = monthlyIncome(input, tier)
  if (income <= 0) {
    return { fits: false, gdsFail: true, tdsFail: true }
  }
  const gds = (housing / income) * 100
  const tds = ((housing + monthlyDebts(input)) / income) * 100
  return {
    fits: gds <= caps.gdsMax + 1e-9 && tds <= caps.tdsMax + 1e-9,
    gdsFail: gds > caps.gdsMax + 1e-9,
    tdsFail: tds > caps.tdsMax + 1e-9,
  }
}

function purchasePriceAllowed(
  price: number,
  downPayment: number,
  tier: LenderTierId,
  caps: RatioCaps,
  input: UnderwritingInput,
): boolean {
  if (price <= 0 || downPayment <= 0 || downPayment > price) {
    return false
  }
  if (!downPaymentMeetsMinimum(price, downPayment)) {
    return false
  }
  const ltv = (price - downPayment) / price
  if (tier === 'A') {
    const insuredOk =
      purchaseInsuredAllowed(input) &&
      price < INSURED_PURCHASE_PRICE_CAP &&
      ltv <= INSURED_PURCHASE_MAX_LTV + 1e-12
    const uninsuredOk = ltv <= UNINSURED_MAX_LTV + 1e-12
    return insuredOk || uninsuredOk
  }
  return ltv <= caps.ltvMax + 1e-12
}

function maxPurchasePriceForTier(input: UnderwritingInput, tier: LenderTierId, caps: RatioCaps): {
  maxPrice: number
  maxLoan: number
  binding: BindingConstraint
} {
  const downPayment = input.product.product === 'mortgage' ? Math.max(0, input.product.downPayment) : 0
  if (downPayment <= 0) {
    return { maxPrice: 0, maxLoan: 0, binding: 'down_payment' }
  }

  const structuralCap = Math.min(
    maxPurchasePriceForDownPayment(downPayment),
    tier === 'A'
      ? Math.max(
          purchaseInsuredAllowed(input)
            ? Math.min(downPayment / (1 - INSURED_PURCHASE_MAX_LTV), INSURED_PURCHASE_PRICE_CAP - 0.01)
            : 0,
          downPayment / (1 - UNINSURED_MAX_LTV),
        )
      : downPayment / (1 - caps.ltvMax),
  )

  let low = downPayment
  let high = Math.max(downPayment, structuralCap)
  const allowInsured = tier === 'A' && purchaseInsuredAllowed(input)

  if (!purchasePriceAllowed(Math.min(high, downPayment + 1), downPayment, tier, caps, input) && high > downPayment) {
    // Keep searching; a higher price can still be valid once LTV falls.
  }

  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2
    const allowed = purchasePriceAllowed(mid, downPayment, tier, caps, input)
    const income = purchaseFitsIncome(mid, downPayment, input, tier, caps, allowInsured && mid < INSURED_PURCHASE_PRICE_CAP)
    if (allowed && income.fits) {
      low = mid
    } else {
      high = mid
    }
  }

  const maxPrice = roundCents(low)
  const maxLoan = roundCents(Math.max(0, maxPrice - downPayment))
  const probe = maxPrice + 1
  let binding: BindingConstraint = 'ltv'

  if (!downPaymentMeetsMinimum(probe, downPayment) || probe > maxPurchasePriceForDownPayment(downPayment) + 0.02) {
    binding = 'down_payment'
  } else if (!purchasePriceAllowed(probe, downPayment, tier, caps, input)) {
    binding = 'ltv'
  } else {
    const income = purchaseFitsIncome(probe, downPayment, input, tier, caps, allowInsured)
    binding = income.gdsFail && (!income.tdsFail || income.gdsFail) ? 'gds' : 'tds'
    if (income.gdsFail && income.tdsFail) {
      const housingProbe = purchaseFitsIncome(maxPrice, downPayment, input, tier, caps, allowInsured)
      binding = housingProbe.gdsFail ? 'gds' : 'tds'
      if (!housingProbe.gdsFail && !housingProbe.tdsFail) {
        const next = purchaseFitsIncome(probe, downPayment, input, tier, caps, allowInsured)
        binding = next.tdsFail && !next.gdsFail ? 'tds' : 'gds'
      }
    } else if (income.tdsFail) {
      binding = 'tds'
    } else if (income.gdsFail) {
      binding = 'gds'
    }
  }

  if (maxPrice <= downPayment + 0.01) {
    const incomeAtDown = purchaseFitsIncome(downPayment, downPayment, input, tier, caps, false)
    if (!incomeAtDown.fits) {
      binding = incomeAtDown.gdsFail ? 'gds' : 'tds'
    }
  }

  return { maxPrice, maxLoan, binding }
}

function refinancePower(input: UnderwritingInput, tier: LenderTierId, caps: RatioCaps): TierBorrowingPower {
  const value = input.property.propertyValue
  const ltvAmount = Math.max(0, value * caps.ltvMax)
  const ratio = maxPaymentFromRatios({
    monthlyIncome: monthlyIncome(input, tier),
    monthlyOtherDebts: monthlyDebts(input),
    fixedHousing: shelterCosts(input),
    gdsMax: caps.gdsMax,
    tdsMax: caps.tdsMax,
  })
  const incomeAmount =
    caps.gdsMax === null
      ? Number.POSITIVE_INFINITY
      : principalFromMonthlyPayment(
          ratio.maxPayment,
          qualifyingAnnualRate(input.product.product === 'mortgage' ? input.product.contractAnnualRate : 0),
          input.product.product === 'mortgage' ? input.product.amortizationYears : 25,
        )

  const maxBorrowingAmount = roundCents(Math.max(0, Math.min(ltvAmount, incomeAmount)))
  let binding: BindingConstraint = 'ltv'
  let reason = `Capped by the ${Math.round(caps.ltvMax * 100)}% ${tier}-tier refinance LTV limit.`

  if (incomeAmount + 0.01 < ltvAmount) {
    binding = ratio.binding
    reason =
      binding === 'gds'
        ? `Capped by the ${caps.gdsMax}% ${tier}-tier GDS limit at the OSFI qualifying rate.`
        : `Capped by the ${caps.tdsMax}% ${tier}-tier TDS limit at the OSFI qualifying rate.`
  }

  return {
    tier,
    applicable: true,
    eligible: true,
    maxBorrowingAmount,
    maxPurchasePrice: null,
    bindingConstraint: binding,
    reason,
  }
}

function helocEquityRoom(input: UnderwritingInput, tier: LenderTierId, cLtvMax: number): number {
  if (input.product.product !== 'heloc' && !(input.product.product === 'line_of_credit' && input.product.security === 'secured')) {
    return 0
  }
  const balance = input.product.existingMortgageBalance
  if (tier === 'C') {
    return Math.max(0, input.property.propertyValue * cLtvMax - balance)
  }
  if (input.product.product === 'heloc') {
    return availableHelocRoom(input.property.propertyValue, balance)
  }
  return Math.max(0, input.property.propertyValue * UNINSURED_MAX_LTV - balance)
}

function revolvingPower(
  input: UnderwritingInput,
  tier: LenderTierId,
  caps: RatioCaps,
  kind: 'heloc' | 'secured_loc',
): TierBorrowingPower {
  const equityRoom = helocEquityRoom(input, tier, caps.ltvMax)
  const existingPayment =
    input.product.product === 'heloc' || input.product.product === 'line_of_credit'
      ? monthlyMortgagePayment(
          Math.max(0, input.product.existingMortgageBalance),
          qualifyingAnnualRate(input.product.existingMortgageContractRate),
          input.product.existingMortgageAmortizationYears,
        )
      : 0

  const ratio = maxPaymentFromRatios({
    monthlyIncome: monthlyIncome(input, tier),
    monthlyOtherDebts: monthlyDebts(input),
    fixedHousing: shelterCosts(input) + existingPayment,
    gdsMax: caps.gdsMax,
    tdsMax: caps.tdsMax,
  })

  const amortYears = kind === 'heloc' ? HELOC_ILLUSTRATIVE_AMORTIZATION_YEARS : SECURED_LOC_ILLUSTRATIVE_AMORTIZATION_YEARS
  const incomeAmount =
    caps.gdsMax === null
      ? Number.POSITIVE_INFINITY
      : principalFromMonthlyPayment(
          ratio.maxPayment,
          qualifyingAnnualRate(
            input.product.product === 'heloc' || input.product.product === 'line_of_credit'
              ? input.product.contractAnnualRate
              : 0,
          ),
          amortYears,
        )

  const maxBorrowingAmount = roundCents(Math.max(0, Math.min(equityRoom, incomeAmount)))
  let binding: BindingConstraint = 'ltv'
  let reason =
    tier === 'C'
      ? `Capped by the ${Math.round(caps.ltvMax * 100)}% C-tier combined equity limit.`
      : kind === 'heloc'
        ? 'Capped by the 65% standalone / 80% combined HELOC equity room.'
        : 'Capped by the 80% combined secured LTV limit.'

  if (incomeAmount + 0.01 < equityRoom) {
    binding = ratio.binding
    reason =
      binding === 'gds'
        ? `Capped by the ${caps.gdsMax}% ${tier}-tier GDS limit after the stress-tested payment.`
        : `Capped by the ${caps.tdsMax}% ${tier}-tier TDS limit after the stress-tested payment.`
  }

  return {
    tier,
    applicable: true,
    eligible: true,
    maxBorrowingAmount,
    maxPurchasePrice: null,
    bindingConstraint: binding,
    reason,
  }
}

function unsecuredLocPower(input: UnderwritingInput, tier: LenderTierId, caps: RatioCaps): TierBorrowingPower {
  if (tier === 'C') {
    return notApplicable(tier, 'C-tier private lenders are equity-secured, so an unsecured line of credit is not applicable.')
  }

  const income = monthlyIncome(input, tier)
  if (caps.gdsMax !== null && income > 0) {
    const gds = (input.property.monthlyOccupancyCost / income) * 100
    if (gds > caps.gdsMax + 1e-9) {
      return {
        tier,
        applicable: true,
        eligible: true,
        maxBorrowingAmount: 0,
        maxPurchasePrice: null,
        bindingConstraint: 'gds',
        reason: `Housing costs already exceed the ${caps.gdsMax}% ${tier}-tier GDS limit, so no unsecured limit clears that tier.`,
      }
    }
  }

  const ratio = maxPaymentFromRatios({
    monthlyIncome: income,
    monthlyOtherDebts: monthlyDebts(input),
    fixedHousing: input.property.monthlyOccupancyCost,
    gdsMax: caps.tdsMax,
    tdsMax: caps.tdsMax,
  })
  const maxBorrowingAmount = roundCents(Math.max(0, ratio.maxPayment / LOC_UNSECURED_PAYMENT_RATE))

  return {
    tier,
    applicable: true,
    eligible: true,
    maxBorrowingAmount,
    maxPurchasePrice: null,
    bindingConstraint: 'tds',
    reason: `Capped by the ${caps.tdsMax}% ${tier}-tier TDS limit using the 3% monthly payment rule.`,
  }
}

function purchasePower(input: UnderwritingInput, tier: LenderTierId, caps: RatioCaps): TierBorrowingPower {
  const solved = maxPurchasePriceForTier(input, tier, caps)
  const minDown = solved.maxPrice > 0 ? minimumDownPayment(solved.maxPrice) : 0
  const reasonByConstraint: Record<BindingConstraint, string> = {
    gds: `Capped by the ${caps.gdsMax}% ${tier}-tier GDS limit at the OSFI qualifying rate.`,
    tds: `Capped by the ${caps.tdsMax}% ${tier}-tier TDS limit at the OSFI qualifying rate.`,
    ltv: `Capped by the ${tier}-tier loan-to-value limit for this purchase.`,
    down_payment: `Capped by the current down payment and the Canadian minimum down payment schedule${
      minDown > 0 ? ` (minimum ${roundCents(minDown).toLocaleString('en-CA')} at this price)` : ''
    }.`,
    credit_score: `Credit score is below the ${tier}-tier pass mark.`,
    loan_cap: `Capped by the ${tier}-tier loan or program limit.`,
    pti: `Capped by the ${tier}-tier payment-to-income limit.`,
    vehicle_age: `Capped by the ${tier}-tier vehicle age limit.`,
    not_applicable: 'Not applicable.',
  }

  return {
    tier,
    applicable: true,
    eligible: true,
    maxBorrowingAmount: solved.maxLoan,
    maxPurchasePrice: solved.maxPrice,
    bindingConstraint: solved.binding,
    reason: reasonByConstraint[solved.binding],
  }
}

function consumerTdsMax(
  product: UnderwritingInput['product'],
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): number {
  return provider.getTierPolicy(product.product, tier).maxTdsPct
}

function consumerCreditPass(
  product: UnderwritingInput['product'],
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): number | null {
  if (tier === 'C' && product.product !== 'unsecured_loan') {
    return null
  }
  return provider.getTierPolicy(product.product, tier).minCreditScore
}

function tdsHeadroomPayment(input: UnderwritingInput, tier: LenderTierId, tdsMax: number): number {
  const income = monthlyIncome(input, tier)
  if (income <= 0) {
    return 0
  }
  return Math.max(0, (tdsMax / 100) * income - input.property.monthlyOccupancyCost - monthlyDebts(input))
}

function unsecuredLoanPower(
  input: UnderwritingInput,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): TierBorrowingPower {
  if (input.product.product !== 'unsecured_loan') {
    return notApplicable(tier, 'Unsecured loan borrowing power requires an unsecured loan request.')
  }
  const policy = provider.getTierPolicy('unsecured_loan', tier)
  const cap = policy.maxLoanCap ?? 0
  const tdsMax = consumerTdsMax(input.product, tier, provider)
  const payment = tdsHeadroomPayment(input, tier, tdsMax)
  const incomeAmount = principalFromMonthlyInstallment(payment, input.product.contractRate, input.product.termMonths)
  const maxBorrowingAmount = roundCents(Math.max(0, Math.min(incomeAmount, cap)))
  const binding: BindingConstraint = incomeAmount + 0.01 < cap ? 'tds' : 'loan_cap'
  return {
    tier,
    applicable: true,
    eligible: true,
    maxBorrowingAmount,
    maxPurchasePrice: null,
    bindingConstraint: binding,
    reason:
      binding === 'tds'
        ? `Capped by the ${tdsMax}% ${tier}-tier TDS limit using the monthly installment payment.`
        : `Capped by the ${tier}-tier unsecured loan limit of ${formatCap(cap)}.`,
  }
}

function formatCap(amount: number): string {
  return `$${amount.toLocaleString('en-CA')}`
}

function studentLocPower(
  input: UnderwritingInput,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): TierBorrowingPower {
  if (input.product.product !== 'student_loc') {
    return notApplicable(tier, 'Student line of credit borrowing power requires a student LOC request.')
  }
  if (tier === 'C') {
    return notApplicable(
      tier,
      'C-tier private lenders do not offer unsecured student lines of credit. Government student aid is separate.',
    )
  }
  const cap = studentProgramCap(input.product.programType)
  const tdsMax = consumerTdsMax(input.product, tier, provider)
  const payment = tdsHeadroomPayment(input, tier, tdsMax)
  const incomeAmount = payment / STUDENT_LOC_PAYMENT_RATE
  const maxBorrowingAmount = roundCents(Math.max(0, Math.min(incomeAmount, cap)))
  const binding: BindingConstraint = incomeAmount + 0.01 < cap ? 'tds' : 'loan_cap'
  return {
    tier,
    applicable: true,
    eligible: true,
    maxBorrowingAmount,
    maxPurchasePrice: null,
    bindingConstraint: binding,
    reason:
      binding === 'tds'
        ? `Capped by the ${tdsMax}% ${tier}-tier TDS limit using the 3% of limit payment rule.`
        : `Capped by the ${input.product.programType} program limit of ${formatCap(cap)}.`,
  }
}

function vehiclePower(
  input: UnderwritingInput,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): TierBorrowingPower {
  if (input.product.product !== 'vehicle_loan') {
    return notApplicable(tier, 'Vehicle loan borrowing power requires a vehicle loan request.')
  }
  const ageMax = tier === 'A' ? VEHICLE_A_MAX_AGE : tier === 'B' ? VEHICLE_B_MAX_AGE : VEHICLE_C_MAX_AGE
  const age = vehicleAgeYears(input.product)
  if (age > ageMax) {
    return {
      tier,
      applicable: true,
      eligible: false,
      maxBorrowingAmount: 0,
      maxPurchasePrice: null,
      bindingConstraint: 'vehicle_age',
      reason: `Vehicle age ${age} years exceeds the ${tier}-tier ${ageMax}-year limit.`,
    }
  }

  const policy = provider.getTierPolicy('vehicle_loan', tier)
  const tdsMax = consumerTdsMax(input.product, tier, provider)
  const ptiMax = policy.maxPtiPct ?? 15
  const ltvMax = policy.maxLtvPct ?? 110
  const income = monthlyIncome(input, tier)
  const tdsPayment = tdsHeadroomPayment(input, tier, tdsMax)
  const ptiPayment = income > 0 ? (ptiMax / 100) * income : 0
  const maxPayment = Math.min(tdsPayment, ptiPayment)
  const incomeAmount = principalFromMonthlyInstallment(maxPayment, input.product.contractRate, input.product.termMonths)
  const downPayment = Math.max(0, input.product.downPaymentOrTradeIn)
  const ltvAmount =
    input.product.vehiclePrice > 0 ? (ltvMax / 100) * input.product.vehiclePrice : Number.POSITIVE_INFINITY
  const maxBorrowingAmount = roundCents(Math.max(0, Math.min(incomeAmount, ltvAmount)))
  let binding: BindingConstraint = tdsPayment <= ptiPayment ? 'tds' : 'pti'
  let reason =
    binding === 'tds'
      ? `Capped by the ${tdsMax}% ${tier}-tier TDS limit.`
      : `Capped by the ${ptiMax}% ${tier}-tier payment-to-income limit.`
  if (ltvAmount + 0.01 < incomeAmount) {
    binding = 'ltv'
    reason = `Capped by the ${ltvMax}% ${tier}-tier vehicle LTV limit.`
  }

  return {
    tier,
    applicable: true,
    eligible: true,
    maxBorrowingAmount,
    maxPurchasePrice: roundCents(maxBorrowingAmount + downPayment),
    bindingConstraint: binding,
    reason,
  }
}

function withConsumerCreditGate(
  result: TierBorrowingPower,
  input: UnderwritingInput,
  provider: LenderCriteriaProvider,
): TierBorrowingPower {
  const passAt = consumerCreditPass(input.product, result.tier, provider)
  const score = effectiveCreditScore(input)
  // Consumer products use the shared effective credit score.
  if (passAt === null || !result.applicable || score + 1e-9 >= passAt) {
    return { ...result, eligible: result.applicable && result.eligible }
  }
  return {
    ...result,
    eligible: false,
    bindingConstraint: 'credit_score',
    reason: `Credit score ${Math.round(score)} is below the ${result.tier}-tier ${passAt} pass mark. Dollar capacity shown is limited by income and product caps only.`,
  }
}

export function borrowingPowerForTier(
  input: UnderwritingInput,
  tier: LenderTierId,
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
): TierBorrowingPower {
  const caps = tierCaps(input, tier, provider)
  const { product } = input

  if (isConsumerProduct(product)) {
    const result =
      product.product === 'unsecured_loan'
        ? unsecuredLoanPower(input, tier, provider)
        : product.product === 'student_loc'
          ? studentLocPower(input, tier, provider)
          : vehiclePower(input, tier, provider)
    return withConsumerCreditGate(result, input, provider)
  }

  let result: TierBorrowingPower
  if (product.product === 'mortgage' && product.purpose === 'purchase') {
    result = purchasePower(input, tier, caps)
  } else if (product.product === 'mortgage') {
    result = refinancePower(input, tier, caps)
  } else if (product.product === 'heloc') {
    result = revolvingPower(input, tier, caps, 'heloc')
  } else if (product.product === 'line_of_credit' && product.security === 'secured') {
    result = revolvingPower(input, tier, caps, 'secured_loc')
  } else {
    result = unsecuredLocPower(input, tier, caps)
  }

  const gated = withCreditGate(result, effectiveCreditScore(input), caps)
  if (tier === 'A' && mortgagePrimaryCreditCaveat(input) && gated.applicable) {
    return {
      ...gated,
      eligible: false,
      bindingConstraint: 'credit_score',
      reason: mortgagePrimaryCreditCaveatNote(input),
    }
  }
  return gated
}

export function borrowingPowerByTier(
  input: UnderwritingInput,
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
): TierBorrowingPower[] {
  return [
    borrowingPowerForTier(input, 'A', provider),
    borrowingPowerForTier(input, 'B', provider),
    borrowingPowerForTier(input, 'C', provider),
  ]
}
