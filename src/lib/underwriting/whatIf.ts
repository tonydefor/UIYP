import { formatCad, formatCadExact } from './format'
import { publicCanadianBenchmarkProvider } from './providers'
import type { LenderCriteriaProvider } from './providers'
import { effectiveCreditScore, mortgagePrimaryCreditCaveat } from './coSigner'
import { isConsumerProduct } from './consumerCredit'
import { buildUnderwritingReport } from './report'
import type {
  FitStatus,
  LenderTierId,
  TierUnlockLever,
  UnderwritingInput,
  WhatIfAdjustments,
} from './types'

export const EMPTY_WHAT_IF: WhatIfAdjustments = {
  monthlyDebtReduction: 0,
  extraDownPayment: 0,
  annualIncomeIncrease: 0,
  creditScoreIncrease: 0,
}

function cloneInput(input: UnderwritingInput): UnderwritingInput {
  return {
    borrower: { ...input.borrower, coSigner: { ...input.borrower.coSigner } },
    property: { ...input.property },
    product: { ...input.product },
    selfEmployed: {
      ...input.selfEmployed,
      addBacks: { ...input.selfEmployed.addBacks },
    },
    rentalProperties: input.rentalProperties.map((property) => ({ ...property })),
    rentalIncomeMethod: input.rentalIncomeMethod,
    closingCosts: { ...input.closingCosts },
    personal: input.personal ? { ...input.personal } : undefined,
  }
}

export function applyWhatIf(input: UnderwritingInput, adjustments: WhatIfAdjustments): UnderwritingInput {
  const next = cloneInput(input)
  const debtReduction = Math.max(0, adjustments.monthlyDebtReduction)
  const extraDown = Math.max(0, adjustments.extraDownPayment)
  const incomeIncrease = Math.max(0, adjustments.annualIncomeIncrease)
  const creditIncrease = Math.max(0, adjustments.creditScoreIncrease)

  next.borrower.monthlyOtherDebts = Math.max(0, next.borrower.monthlyOtherDebts - debtReduction)
  next.borrower.primaryGrossAnnualIncome = Math.max(0, next.borrower.primaryGrossAnnualIncome + incomeIncrease)
  next.borrower.creditScore = Math.min(900, Math.max(300, next.borrower.creditScore + creditIncrease))

  if (next.borrower.employmentStatus === 'self_employed' && incomeIncrease > 0) {
    next.selfEmployed.noaYear2Net = Math.max(0, next.selfEmployed.noaYear2Net + incomeIncrease)
    if (next.selfEmployed.bTierStatedIncome > 0) {
      next.selfEmployed.bTierStatedIncome = next.selfEmployed.bTierStatedIncome + incomeIncrease
    }
  }

  if (next.product.product === 'mortgage' && next.product.purpose === 'purchase') {
    const downPayment = Math.min(next.property.propertyValue, next.product.downPayment + extraDown)
    next.product.downPayment = downPayment
    next.product.requestedAmount = Math.max(0, next.property.propertyValue - downPayment)
  } else if (next.product.product === 'mortgage' && next.product.purpose === 'refinance') {
    next.product.requestedAmount = Math.max(0, next.product.requestedAmount - extraDown)
  } else if (next.product.product === 'vehicle_loan') {
    next.product.downPaymentOrTradeIn = Math.min(
      Math.max(0, next.product.vehiclePrice),
      Math.max(0, next.product.downPaymentOrTradeIn) + extraDown,
    )
  }

  return next
}

function tierPassCredit(
  input: UnderwritingInput,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): number | null {
  if (tier === 'C') {
    return null
  }
  return provider.getTierPolicy(input.product.product, tier).minCreditScore
}

function tierRatioCaps(
  input: UnderwritingInput,
  tier: LenderTierId,
  provider: LenderCriteriaProvider,
): { gds: number; tds: number } | null {
  if (tier === 'C') {
    return null
  }
  const policy = provider.getTierPolicy(input.product.product, tier)
  return { gds: policy.maxGdsPct ?? policy.maxTdsPct, tds: policy.maxTdsPct }
}

function nextTargetTier(fits: Record<LenderTierId, FitStatus>): LenderTierId | null {
  if (fits.A !== 'strong_fit' && fits.A !== 'not_applicable') {
    return 'A'
  }
  if (fits.B !== 'strong_fit' && fits.B !== 'not_applicable') {
    return 'B'
  }
  if (fits.C !== 'strong_fit' && fits.C !== 'not_applicable') {
    return 'C'
  }
  return null
}

function clearsTarget(input: UnderwritingInput, target: LenderTierId, provider: LenderCriteriaProvider): boolean {
  const report = buildUnderwritingReport(input, provider)
  return report.tiers.find((tier) => tier.tier === target)?.fit === 'strong_fit'
}

function minimumAmountToClear(
  target: LenderTierId,
  apply: (amount: number) => UnderwritingInput,
  high: number,
  provider: LenderCriteriaProvider,
): number | null {
  if (high <= 0) {
    return clearsTarget(apply(0), target, provider) ? 0 : null
  }
  if (!clearsTarget(apply(high), target, provider)) {
    return null
  }

  let low = 0
  let upper = high
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + upper) / 2
    if (clearsTarget(apply(mid), target, provider)) {
      upper = mid
    } else {
      low = mid
    }
  }

  let amount = Math.round(upper * 100) / 100
  if (!clearsTarget(apply(amount), target, provider)) {
    amount = Math.round((amount + 0.01) * 100) / 100
  }
  while (amount >= 0.01 && clearsTarget(apply(Math.round((amount - 0.01) * 100) / 100), target, provider)) {
    amount = Math.round((amount - 0.01) * 100) / 100
  }
  return amount
}

export function tierUnlockLevers(
  input: UnderwritingInput,
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
): TierUnlockLever[] {
  const report = buildUnderwritingReport(input, provider)
  const fits = {
    A: report.tiers[0].fit,
    B: report.tiers[1].fit,
    C: report.tiers[2].fit,
  }
  const target = nextTargetTier(fits)
  if (target === null) {
    return []
  }

  const levers: TierUnlockLever[] = []
  const caps = tierRatioCaps(input, target, provider)
  const targetRatios = target === 'A' ? report.ratios : report.bTierRatios
  const income = targetRatios.grossMonthlyIncome
  const housing = report.ratios.monthlyHousingCosts
  const debts = targetRatios.monthlyQualifyingDebtPayments
  const useBinaryIncome =
    input.borrower.employmentStatus === 'self_employed' || input.rentalProperties.length > 0

  const creditPass = tierPassCredit(input, target, provider)
  const creditScore = effectiveCreditScore(input)
  const caveat = target === 'A' && mortgagePrimaryCreditCaveat(input)
  if (caveat) {
    const points = Math.ceil(650 - input.borrower.creditScore)
    const adjusted = applyWhatIf(input, { ...EMPTY_WHAT_IF, creditScoreIncrease: points })
    levers.push({
      kind: 'credit_score_points',
      amount: points,
      targetTier: target,
      label: `Improve primary credit score by ${points} pts to clear the A-tier mortgage caveat`,
      detail: `Primary score ${Math.round(input.borrower.creditScore)}. A-tier mortgage files stay borderline while the primary score is below 650.`,
      clearsTargetAlone: clearsTarget(adjusted, target, provider),
    })
  } else if (creditPass !== null && creditScore < creditPass) {
    const points = Math.ceil(creditPass - creditScore)
    const adjusted = applyWhatIf(input, { ...EMPTY_WHAT_IF, creditScoreIncrease: points })
    levers.push({
      kind: 'credit_score_points',
      amount: points,
      targetTier: target,
      label: `Improve credit score by ${points} pts to reach ${target}-tier ${creditPass}`,
      detail: `Current score ${Math.round(creditScore)}. ${target}-tier strong fit needs ${creditPass}.`,
      clearsTargetAlone: clearsTarget(adjusted, target, provider),
    })
  }

  if (caps && income > 0) {
    const maxDebts = Math.max(0, (caps.tds / 100) * income - housing)
    const paydown = Math.max(0, debts - maxDebts)
    if (paydown > 0.005) {
      const amount = Math.ceil(paydown * 100) / 100
      const adjusted = applyWhatIf(input, { ...EMPTY_WHAT_IF, monthlyDebtReduction: amount })
      levers.push({
        kind: 'monthly_debt_paydown',
        amount,
        targetTier: target,
        label: `Pay down ${formatCadExact(amount)}/mo debt to clear ${target}-tier TDS`,
        detail: `TDS is ${targetRatios.tdsPercent.toFixed(2)}%. ${target}-tier needs ≤ ${caps.tds}%.`,
        clearsTargetAlone: clearsTarget(adjusted, target, provider),
      })
    }

    const requiredForGds = isConsumerProduct(input.product) ? 0 : (housing / (caps.gds / 100)) * 12
    const requiredForTds = ((housing + debts) / (caps.tds / 100)) * 12
    const vehiclePayment = report.consumerCredit?.contractMonthlyPayment ?? 0
    const requiredForPti =
      input.product.product === 'vehicle_loan'
        ? (vehiclePayment / ((target === 'A' ? 15 : 20) / 100)) * 12
        : 0
    const requiredIncome = Math.max(requiredForGds, requiredForTds, requiredForPti)
    const currentAnnual = targetRatios.grossAnnualIncome
    const closedFormIncrease = Math.max(0, requiredIncome - currentAnnual)
    const searchedIncrease = useBinaryIncome
      ? minimumAmountToClear(
          target,
          (amount) => applyWhatIf(input, { ...EMPTY_WHAT_IF, annualIncomeIncrease: amount }),
          Math.max(closedFormIncrease * 3, 50_000),
          provider,
        )
      : null
    const incomeIncrease = useBinaryIncome ? (searchedIncrease ?? 0) : closedFormIncrease
    if (incomeIncrease > 0.5) {
      const amount = useBinaryIncome ? incomeIncrease : Math.ceil(incomeIncrease)
      const adjusted = applyWhatIf(input, { ...EMPTY_WHAT_IF, annualIncomeIncrease: amount })
      levers.push({
        kind: 'annual_income_increase',
        amount,
        targetTier: target,
        label: `Increase annual income by ${formatCad(amount)} to clear ${target}-tier GDS/TDS`,
        detail: `${target}-tier needs GDS ≤ ${caps.gds}% and TDS ≤ ${caps.tds}%.`,
        clearsTargetAlone: clearsTarget(adjusted, target, provider),
      })
    }
  }

  if (input.product.product === 'vehicle_loan') {
    const high = Math.max(0, input.product.vehiclePrice - input.product.downPaymentOrTradeIn)
    const extraDown = minimumAmountToClear(
      target,
      (amount) => applyWhatIf(input, { ...EMPTY_WHAT_IF, extraDownPayment: amount }),
      high,
      provider,
    )
    if (extraDown !== null && extraDown > 0.5) {
      levers.push({
        kind: 'extra_down_payment',
        amount: extraDown,
        targetTier: target,
        label: `Add ${formatCad(extraDown)} down payment or trade-in to clear ${target}-tier`,
        detail: 'This is the smallest extra vehicle down payment or trade-in that clears the target tier.',
        clearsTargetAlone: true,
      })
    }
  }

  if (input.product.product === 'mortgage') {
    const high =
      input.product.purpose === 'purchase'
        ? Math.max(0, input.property.propertyValue - input.product.downPayment)
        : Math.max(0, input.product.requestedAmount)
    const extraDown = minimumAmountToClear(
      target,
      (amount) => applyWhatIf(input, { ...EMPTY_WHAT_IF, extraDownPayment: amount }),
        high,
      provider,
    )
    if (extraDown !== null && extraDown > 0.5) {
      levers.push({
        kind: 'extra_down_payment',
        amount: extraDown,
        targetTier: target,
        label:
          input.product.purpose === 'purchase'
            ? `Add ${formatCad(extraDown)} down payment to clear ${target}-tier`
            : `Reduce the refinance amount by ${formatCad(extraDown)} to clear ${target}-tier`,
        detail: 'This is the smallest extra equity that clears the target tier while other inputs stay the same.',
        clearsTargetAlone: true,
      })
    }
  }

  if (
    input.borrower.employmentStatus === 'self_employed' &&
    target === 'A' &&
    (input.selfEmployed.noaYear1Net <= 0 || input.selfEmployed.noaYear2Net <= 0)
  ) {
    levers.push({
      kind: 'annual_income_increase',
      amount: 0,
      targetTier: 'A',
      label: 'A-tier still expects a 2-year NOA average for self-employed income',
      detail: 'The listed dollar levers cannot clear the A-tier income-verification warning by themselves.',
      clearsTargetAlone: false,
    })
  }

  return levers
}

export function whatIfSummary(
  base: UnderwritingInput,
  adjustments: WhatIfAdjustments,
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
) {
  const before = buildUnderwritingReport(base, provider)
  const afterInput = applyWhatIf(base, adjustments)
  const after = buildUnderwritingReport(afterInput, provider)
  return { before, after, afterInput }
}
