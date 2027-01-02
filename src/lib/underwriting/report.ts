import {
  DEFAULT_AMORTIZATION_YEARS,
  HELOC_ILLUSTRATIVE_AMORTIZATION_YEARS,
  INSURED_PURCHASE_MAX_LTV,
  INSURED_PURCHASE_PRICE_CAP,
  REFINANCE_MAX_LTV,
  SECURED_LOC_ILLUSTRATIVE_AMORTIZATION_YEARS,
} from './constants'
import { downPaymentMeetsMinimum, loanToValuePercent, minimumDownPayment } from './downPayment'
import { availableHelocRoom, combinedSecuredLtvPercent, helocLtvPercent } from './heloc'
import { employmentBenchmarkNote } from './income'
import {
  cmhcPremiumAmount,
  cmhcPremiumRate,
  insuredAmortizationAllowed,
  insuredPrincipal,
  isInsurableLtv,
} from './insurance'
import { monthlyMortgagePayment, roundCents } from './mortgageMath'
import { qualifyingAnnualRate, stressTestFloorApplied } from './rates'
import {
  gdsPercent,
  includedCondoFees,
  monthlyHousingCosts,
  tdsPercent,
  unsecuredLocMonthlyPayment,
} from './ratios'
import { borrowingPowerByTier } from './borrowingPower'
import { qualifyingIncomeBreakdown, tierMonthlyDebts, tierMonthlyIncome } from './qualifying'
import {
  creditScoreReason,
  effectiveCreditScore,
  mortgagePrimaryCreditCaveat,
  mortgagePrimaryCreditCaveatNote,
} from './coSigner'
import { computeClosingCosts } from './closingCosts'
import {
  consumerContractPayment,
  consumerLoanAmount,
  consumerQualifyingPayment,
  isConsumerProduct,
  paymentToIncomePercent,
  productContractRate,
  studentProgramCap,
  vehicleAgeYears,
  vehicleLtvPercent,
} from './consumerCredit'
import { scoreConsumerTiers } from './consumerScoring'
import { computeRentalPortfolioImpact } from './rental'
import { summarizeCollateral } from './collateral'
import { debtPayoutSummary, paidOutHousingReduction } from './debts'
import type { RatioSnapshot } from './types'
import { publicCanadianBenchmarkProvider } from './providers'
import type { LenderCriteriaProvider } from './providers'
import { scoreLenderTiers } from './scoring'
import type {
  EquityBreakdown,
  RatioBreakdown,
  StressTestSummary,
  TierRatioSnapshot,
  UnderwritingInput,
  UnderwritingReport,
} from './types'

function purchaseLoanAmount(propertyValue: number, downPayment: number): number {
  return Math.max(0, propertyValue - Math.max(0, downPayment))
}

function creditFileReasons(input: UnderwritingInput): string[] {
  const flags = input.creditFileFlags
  const reasons = [...(flags?.reasons ?? [])]
  const openCollection =
    flags?.openCollection === true || (input.creditCollections ?? []).some((item) => (item.balance ?? 0) > 0)
  if (openCollection && !reasons.some((reason) => /collection/i.test(reason))) {
    reasons.push('There is an open collection on the credit file.')
  }
  if (flags?.severeRating && !reasons.some((reason) => /rated 7, 8, or 9/i.test(reason))) {
    reasons.push('An account is rated 7, 8, or 9, which is outside major bank guidelines.')
  }
  if (flags?.pastDue && !reasons.some((reason) => /past-due/i.test(reason))) {
    reasons.push('An account has a past-due amount.')
  }
  if (flags?.late90Last24Months && !reasons.some((reason) => /90/.test(reason))) {
    reasons.push('There is a 90-day or worse late payment in the last 24 months.')
  }
  return reasons
}

function existingMortgageQualifyingPayment(
  balance: number,
  contractRate: number,
  amortizationYears: number,
): number {
  if (balance <= 0) {
    return 0
  }
  return monthlyMortgagePayment(balance, qualifyingAnnualRate(contractRate), amortizationYears)
}

function buildWarnings(input: UnderwritingInput, equity: EquityBreakdown, ratios: RatioBreakdown): string[] {
  const warnings: string[] = []
  const { borrower, property, product } = input

  if (ratios.grossMonthlyIncome <= 0) {
    warnings.push('Gross income is zero, so GDS and TDS cannot be scored as finite ratios.')
  }
  if (borrower.creditScore < 300 || borrower.creditScore > 900) {
    warnings.push('Credit score is outside the usual 300–900 range used by Canadian bureaus.')
  }
  if (!Number.isFinite(ratios.gdsPercent) || !Number.isFinite(ratios.tdsPercent)) {
    warnings.push('Debt-service ratios are undefined until gross income is greater than zero.')
  }

  if (product.product === 'mortgage' && product.purpose === 'purchase') {
    if (equity.minimumDownPaymentMet === false) {
      warnings.push('Down payment is below the illustrative Canadian minimum for this purchase price.')
    }
    if ((equity.ltvPercent ?? 0) > INSURED_PURCHASE_MAX_LTV * 100) {
      warnings.push('Purchase LTV is above 95%, which is outside standard insured high-ratio limits.')
    }
    if (property.propertyValue >= INSURED_PURCHASE_PRICE_CAP && (equity.ltvPercent ?? 0) > 80) {
      warnings.push('Purchases of $1,500,000 or more need at least 20% down and are treated as uninsured.')
    }
    if (
      product.amortizationYears > 25 &&
      (equity.ltvPercent ?? 0) > 80 &&
      !insuredAmortizationAllowed(
        product.amortizationYears,
        input.closingCosts.isFirstTimeBuyer,
        input.closingCosts.isNewBuild === true,
      )
    ) {
      warnings.push(
        'A 30-year insured mortgage is only available to a first-time buyer or for a new build. This file is treated as uninsured.',
      )
    }
  }

  if (product.product === 'mortgage' && product.purpose === 'refinance' && (equity.ltvPercent ?? 0) > REFINANCE_MAX_LTV * 100) {
    warnings.push('Refinance LTV is above the 80% conventional cap used in this tool.')
  }

  if (product.product === 'heloc' && equity.availableHelocRoom !== null && product.requestedLimit > equity.availableHelocRoom) {
    warnings.push('Requested HELOC limit exceeds illustrative available room under the 65% / 80% caps.')
  }

  return warnings
}

export function buildUnderwritingReport(
  input: UnderwritingInput,
  provider: LenderCriteriaProvider = publicCanadianBenchmarkProvider,
): UnderwritingReport {
  const { borrower, property, product } = input
  const incomeBreakdown = qualifyingIncomeBreakdown(input)
  const rentalPortfolio = computeRentalPortfolioImpact(input.rentalProperties, input.rentalIncomeMethod)
  const annualIncome = incomeBreakdown.aTierAnnualIncome
  const monthlyIncome = tierMonthlyIncome(input, 'A')
  const bTierMonthlyIncome = tierMonthlyIncome(input, 'B')
  const qualifyingDebtsBase = tierMonthlyDebts(input)

  let loanAmount = 0
  let existingMortgageBalance = 0
  let revolvingAmount = 0
  let downPayment = 0
  let contractAnnualRate = productContractRate(product)
  let amortizationYears = DEFAULT_AMORTIZATION_YEARS
  let existingQualifyingPayment = 0
  let revolvingQualifyingPayment = 0
  let contractMonthlyPayment = 0
  let qualifyingMonthlyPayment = 0
  let occupancyCost = 0
  let cmhcRate = 0
  let cmhcAmount = 0
  let principalForPayment = 0
  let ltvPercent: number | null = null
  let combinedLtvPercent: number | null = null
  let minDown: number | null = null
  let minDownMet: boolean | null = null
  let helocRoom: number | null = null
  let maxEstimatedMortgageATier: number | null = null
  const borrowingPower = borrowingPowerByTier(input, provider)

  if (product.product === 'mortgage') {
    downPayment = product.purpose === 'purchase' ? Math.max(0, product.downPayment) : 0
    loanAmount =
      product.purpose === 'purchase'
        ? purchaseLoanAmount(property.propertyValue, downPayment)
        : Math.max(0, product.requestedAmount)
    amortizationYears = product.amortizationYears
    ltvPercent = loanToValuePercent(loanAmount, property.propertyValue)
    combinedLtvPercent = ltvPercent

    if (product.purpose === 'purchase') {
      minDown = minimumDownPayment(property.propertyValue)
      minDownMet = downPaymentMeetsMinimum(property.propertyValue, downPayment)
      const canInsure =
        ltvPercent !== null &&
        isInsurableLtv(ltvPercent) &&
        property.propertyValue < INSURED_PURCHASE_PRICE_CAP &&
        minDownMet &&
        insuredAmortizationAllowed(
          amortizationYears,
          input.closingCosts.isFirstTimeBuyer,
          input.closingCosts.isNewBuild === true,
        )
      if (canInsure && ltvPercent !== null) {
        cmhcRate = cmhcPremiumRate(ltvPercent, amortizationYears)
        cmhcAmount = cmhcPremiumAmount(loanAmount, ltvPercent, amortizationYears)
        principalForPayment = insuredPrincipal(loanAmount, ltvPercent, amortizationYears)
      } else {
        principalForPayment = loanAmount
      }
    } else {
      principalForPayment = loanAmount
    }

    contractMonthlyPayment = monthlyMortgagePayment(
      principalForPayment,
      product.contractAnnualRate,
      amortizationYears,
    )
    qualifyingMonthlyPayment = monthlyMortgagePayment(
      principalForPayment,
      qualifyingAnnualRate(product.contractAnnualRate),
      amortizationYears,
    )
  } else if (product.product === 'heloc') {
    existingMortgageBalance = Math.max(0, product.existingMortgageBalance)
    revolvingAmount = Math.max(0, product.requestedLimit)
    loanAmount = existingMortgageBalance
    helocRoom = availableHelocRoom(property.propertyValue, existingMortgageBalance)
    ltvPercent = helocLtvPercent(revolvingAmount, property.propertyValue)
    combinedLtvPercent = combinedSecuredLtvPercent(
      existingMortgageBalance,
      revolvingAmount,
      property.propertyValue,
    )
    existingQualifyingPayment = existingMortgageQualifyingPayment(
      existingMortgageBalance,
      product.existingMortgageContractRate,
      product.existingMortgageAmortizationYears,
    )
    contractMonthlyPayment =
      revolvingAmount * product.contractAnnualRate / 12
    qualifyingMonthlyPayment = monthlyMortgagePayment(
      revolvingAmount,
      qualifyingAnnualRate(product.contractAnnualRate),
      HELOC_ILLUSTRATIVE_AMORTIZATION_YEARS,
    )
    revolvingQualifyingPayment = qualifyingMonthlyPayment
  } else if (product.product === 'line_of_credit') {
    revolvingAmount = Math.max(0, product.requestedLimit)
    existingMortgageBalance = product.security === 'secured' ? Math.max(0, product.existingMortgageBalance) : 0
    loanAmount = existingMortgageBalance
    occupancyCost = product.security === 'unsecured' ? Math.max(0, property.monthlyOccupancyCost) : 0

    if (product.security === 'secured') {
      ltvPercent = helocLtvPercent(revolvingAmount, property.propertyValue)
      combinedLtvPercent = combinedSecuredLtvPercent(
        existingMortgageBalance,
        revolvingAmount,
        property.propertyValue,
      )
      existingQualifyingPayment = existingMortgageQualifyingPayment(
        existingMortgageBalance,
        product.existingMortgageContractRate,
        product.existingMortgageAmortizationYears,
      )
      contractMonthlyPayment = monthlyMortgagePayment(
        revolvingAmount,
        product.contractAnnualRate,
        SECURED_LOC_ILLUSTRATIVE_AMORTIZATION_YEARS,
      )
      qualifyingMonthlyPayment = monthlyMortgagePayment(
        revolvingAmount,
        qualifyingAnnualRate(product.contractAnnualRate),
        SECURED_LOC_ILLUSTRATIVE_AMORTIZATION_YEARS,
      )
    } else {
      contractMonthlyPayment = unsecuredLocMonthlyPayment(revolvingAmount)
      qualifyingMonthlyPayment = contractMonthlyPayment
    }
    revolvingQualifyingPayment = qualifyingMonthlyPayment
  } else if (isConsumerProduct(product)) {
    loanAmount = consumerLoanAmount(product)
    occupancyCost = Math.max(0, property.monthlyOccupancyCost)
    contractMonthlyPayment = consumerContractPayment(product)
    qualifyingMonthlyPayment = consumerQualifyingPayment(product)
    if (product.product === 'vehicle_loan') {
      downPayment = Math.max(0, product.downPaymentOrTradeIn)
      ltvPercent = vehicleLtvPercent(product)
      combinedLtvPercent = ltvPercent
    }
  }

  const qualifyingRate = isConsumerProduct(product) ? contractAnnualRate : qualifyingAnnualRate(contractAnnualRate)
  const housing = monthlyHousingCosts({
    qualifyingMortgagePayment:
      product.product === 'mortgage' ? qualifyingMonthlyPayment : existingQualifyingPayment,
    qualifyingHelocPayment:
      product.product === 'mortgage' ||
      isConsumerProduct(product) ||
      (product.product === 'line_of_credit' && product.security === 'unsecured')
        ? 0
        : revolvingQualifyingPayment,
    monthlyPropertyTax:
      isConsumerProduct(product) || (product.product === 'line_of_credit' && product.security === 'unsecured')
        ? 0
        : property.monthlyPropertyTax,
    monthlyHeating:
      isConsumerProduct(product) || (product.product === 'line_of_credit' && product.security === 'unsecured')
        ? 0
        : property.monthlyHeating,
    monthlyCondoFees:
      isConsumerProduct(product) || (product.product === 'line_of_credit' && product.security === 'unsecured')
        ? 0
        : property.monthlyCondoFees,
    monthlyOccupancyCost: occupancyCost,
  })

  const consumerDebtPayment = isConsumerProduct(product) ? qualifyingMonthlyPayment : 0
  const unsecuredLocPayment =
    product.product === 'line_of_credit' && product.security === 'unsecured'
      ? revolvingQualifyingPayment
      : 0
  const housingBeforePayout = housing
  const housingAfterPayout = Math.max(0, housing - paidOutHousingReduction(input, existingQualifyingPayment))
  const qualifyingDebtPayments = qualifyingDebtsBase + unsecuredLocPayment + consumerDebtPayment
  const housingForRatios = housingAfterPayout

  const ratios: RatioBreakdown = {
    grossAnnualIncome: annualIncome,
    grossMonthlyIncome: monthlyIncome,
    contractMonthlyPayment: roundCents(contractMonthlyPayment),
    qualifyingMonthlyPayment: roundCents(qualifyingMonthlyPayment),
    existingMortgageQualifyingPayment: roundCents(existingQualifyingPayment),
    revolvingQualifyingPayment: roundCents(revolvingQualifyingPayment),
    monthlyPropertyTax:
      isConsumerProduct(product) || (product.product === 'line_of_credit' && product.security === 'unsecured')
        ? 0
        : property.monthlyPropertyTax,
    monthlyHeating:
      isConsumerProduct(product) || (product.product === 'line_of_credit' && product.security === 'unsecured')
        ? 0
        : property.monthlyHeating,
    condoFeesIncluded:
      isConsumerProduct(product) || (product.product === 'line_of_credit' && product.security === 'unsecured')
        ? 0
        : includedCondoFees(property.monthlyCondoFees),
    monthlyHousingCosts: roundCents(housingForRatios),
    monthlyOtherDebts: qualifyingDebtsBase,
    monthlyQualifyingDebtPayments: roundCents(qualifyingDebtPayments),
    gdsPercent: gdsPercent(housingForRatios, monthlyIncome),
    tdsPercent: tdsPercent(housingForRatios, qualifyingDebtPayments, monthlyIncome),
  }

  const bTierRatios: TierRatioSnapshot = {
    tier: 'B',
    grossAnnualIncome: incomeBreakdown.bTierAnnualIncome,
    grossMonthlyIncome: bTierMonthlyIncome,
    monthlyQualifyingDebtPayments: roundCents(qualifyingDebtPayments),
    gdsPercent: gdsPercent(housingForRatios, bTierMonthlyIncome),
    tdsPercent: tdsPercent(housingForRatios, qualifyingDebtPayments, bTierMonthlyIncome),
  }

  const securedDrawn =
    product.product === 'mortgage'
      ? loanAmount
      : product.product === 'vehicle_loan'
        ? loanAmount
        : isConsumerProduct(product) || (product.product === 'line_of_credit' && product.security === 'unsecured')
          ? 0
          : existingMortgageBalance + revolvingAmount
  const collateralValue = product.product === 'vehicle_loan' ? product.vehiclePrice : property.propertyValue
  const equityAmount = collateralValue > 0 && (product.product === 'vehicle_loan' || property.propertyValue > 0)
    ? collateralValue - securedDrawn
    : null
  const equity: EquityBreakdown = {
    propertyValue: collateralValue,
    loanAmount,
    existingMortgageBalance,
    revolvingAmount,
    downPayment,
    ltvPercent,
    combinedLtvPercent,
    equityAmount: equityAmount === null ? null : roundCents(Math.max(0, equityAmount)),
    equityPercent: collateralValue > 0 && combinedLtvPercent !== null ? 100 - combinedLtvPercent : null,
    cmhcPremiumRate: cmhcRate,
    cmhcPremiumAmount: cmhcAmount,
    insuredPrincipal: principalForPayment || revolvingAmount || loanAmount,
    minimumDownPayment: minDown,
    minimumDownPaymentMet: minDownMet,
    availableHelocRoom: helocRoom,
  }

  if (product.product === 'mortgage') {
    maxEstimatedMortgageATier = borrowingPower[0]?.maxBorrowingAmount ?? null
  }

  const stressTest: StressTestSummary = {
    contractAnnualRate,
    qualifyingAnnualRate: qualifyingRate,
    floorApplied: isConsumerProduct(product) ? false : stressTestFloorApplied(contractAnnualRate),
    contractMonthlyPayment: ratios.contractMonthlyPayment,
    qualifyingMonthlyPayment: ratios.qualifyingMonthlyPayment,
  }

  const closingCostsBase = computeClosingCosts({
    product,
    propertyValue: property.propertyValue,
    closingCosts: input.closingCosts,
    mortgageAmount:
      product.product === 'mortgage' && product.purpose === 'purchase'
        ? equity.insuredPrincipal || loanAmount
        : loanAmount,
    downPayment,
    cmhcPremiumAmount: equity.cmhcPremiumAmount,
  })

  const consumerCredit = isConsumerProduct(product)
    ? {
        product: product.product,
        loanAmount,
        termMonths: product.product === 'student_loc' ? null : product.termMonths,
        contractMonthlyPayment: ratios.contractMonthlyPayment,
        qualifyingMonthlyPayment: ratios.qualifyingMonthlyPayment,
        inSchoolInterestOnlyPayment: product.product === 'student_loc' ? ratios.contractMonthlyPayment : null,
        ptiPercent:
          product.product === 'vehicle_loan'
            ? paymentToIncomePercent(ratios.contractMonthlyPayment, monthlyIncome)
            : null,
        vehicleLtvPercent: product.product === 'vehicle_loan' ? vehicleLtvPercent(product) : null,
        vehicleAgeYears: product.product === 'vehicle_loan' ? vehicleAgeYears(product) : null,
        programCap: product.product === 'student_loc' ? studentProgramCap(product.programType) : null,
        effectiveCreditScore: effectiveCreditScore(input),
        coSignerApplied: borrower.coSigner.enabled,
        note:
          product.product === 'student_loc'
            ? 'In-school interest-only payment is informational. TDS uses 3% of the requested limit.'
            : product.product === 'vehicle_loan'
              ? 'Vehicle payment-to-income uses the amortized monthly payment divided by gross monthly income.'
              : 'Unsecured personal loan payments use monthly compounding and flow into TDS.',
      }
    : null

  const tiers = isConsumerProduct(product)
    ? scoreConsumerTiers({
        product,
        effectiveCreditScore: effectiveCreditScore(input),
        coSignerEnabled: borrower.coSigner.enabled,
        creditReason: creditScoreReason(input),
        tdsPercent: ratios.tdsPercent,
        bTierTdsPercent: bTierRatios.tdsPercent,
        ptiPercent: consumerCredit?.ptiPercent ?? null,
        bTierPtiPercent:
          product.product === 'vehicle_loan'
            ? paymentToIncomePercent(ratios.contractMonthlyPayment, bTierMonthlyIncome)
            : null,
        loanAmount,
        vehicleLtvPercent: consumerCredit?.vehicleLtvPercent ?? null,
        vehicleAgeYears: consumerCredit?.vehicleAgeYears ?? null,
        standaloneAnnualIncome: incomeBreakdown.aTierAnnualIncome - incomeBreakdown.coSignerIncome,
        programCap: consumerCredit?.programCap ?? null,
        creditFileReasons: creditFileReasons(input),
      }, provider)
    : scoreLenderTiers({
    product,
    employmentStatus: borrower.employmentStatus,
    creditScore: effectiveCreditScore(input),
    creditReason: creditScoreReason(input),
    mortgagePrimaryCreditCaveat: mortgagePrimaryCreditCaveat(input),
    mortgagePrimaryCreditCaveatNote: mortgagePrimaryCreditCaveatNote(input),
    gdsPercent: ratios.gdsPercent,
    tdsPercent: ratios.tdsPercent,
    ltvPercent: equity.ltvPercent,
    combinedLtvPercent: equity.combinedLtvPercent,
    minimumDownPaymentMet: equity.minimumDownPaymentMet,
    purchasePrice: property.propertyValue,
    requestedRevolving: revolvingAmount,
    availableHelocRoom: equity.availableHelocRoom,
    monthlyOtherDebts: ratios.monthlyQualifyingDebtPayments,
    monthlyHousingCosts: ratios.monthlyHousingCosts,
    grossMonthlyIncome: monthlyIncome,
    propertyValue: property.propertyValue,
    downPayment,
    bTierGdsPercent: bTierRatios.gdsPercent,
    bTierTdsPercent: bTierRatios.tdsPercent,
    bTierMonthlyOtherDebts: bTierRatios.monthlyQualifyingDebtPayments,
    bTierGrossMonthlyIncome: bTierRatios.grossMonthlyIncome,
    selfEmployedDocumented:
      borrower.employmentStatus === 'self_employed' &&
      input.selfEmployed.noaYear1Net > 0 &&
      input.selfEmployed.noaYear2Net > 0,
    creditFileReasons: creditFileReasons(input),
    amortizationYears: product.product === 'mortgage' ? product.amortizationYears : 25,
    insuredAmortizationAllowed:
      product.product !== 'mortgage' ||
      insuredAmortizationAllowed(
        product.amortizationYears,
        input.closingCosts.isFirstTimeBuyer,
        input.closingCosts.isNewBuild === true,
      ),
  }, provider)

  const beforeDebts = (input.debts ?? []).map((item) => ({ ...item, paidOut: false, payoutFunding: null }))
  const beforeInput = { ...input, debts: input.debts ? beforeDebts : input.debts, borrower: { ...input.borrower } }
  const beforeOther = input.debts && input.debts.length > 0
    ? tierMonthlyDebts(beforeInput)
    : qualifyingDebtsBase
  const beforeSnapshot: RatioSnapshot = {
    gdsPercent: gdsPercent(housingBeforePayout, monthlyIncome),
    tdsPercent: tdsPercent(housingBeforePayout, beforeOther + unsecuredLocPayment + consumerDebtPayment, monthlyIncome),
    monthlyHousingCosts: roundCents(housingBeforePayout),
    monthlyOtherDebts: beforeOther,
  }
  const afterSnapshot: RatioSnapshot = {
    gdsPercent: ratios.gdsPercent,
    tdsPercent: ratios.tdsPercent,
    monthlyHousingCosts: ratios.monthlyHousingCosts,
    monthlyOtherDebts: ratios.monthlyOtherDebts,
  }
  const debtPayout = debtPayoutSummary(input, beforeSnapshot, afterSnapshot)
  const closingCosts = {
    ...closingCostsBase,
    totalCashToClose: closingCostsBase.applicable
      ? roundCents(closingCostsBase.totalCashToClose + debtPayout.borrowerFundedPayoutBalance)
      : closingCostsBase.totalCashToClose,
  }
  const collateral = summarizeCollateral(
    input,
    product.product === 'mortgage' || product.product === 'vehicle_loan' ? loanAmount : revolvingAmount || loanAmount,
  )
  const warnings = buildWarnings(input, equity, ratios)
  if (debtPayout.proceedsShortfall > 0) {
    warnings.push(
      `The requested amount is short by ${debtPayout.proceedsShortfall.toFixed(2)} for debts paid out from this loan.`,
    )
  }
  if (debtPayout.items.some((item) => item.balance === null)) {
    warnings.push('A debt marked paid out has no balance, so the payout total does not include it.')
  }

  return {
    input,
    employmentNote: employmentBenchmarkNote(borrower.employmentStatus),
    stressTest,
    equity,
    ratios,
    bTierRatios,
    incomeBreakdown,
    rentalPortfolio,
    closingCosts,
    consumerCredit,
    maxEstimatedMortgageATier,
    borrowingPower,
    tiers,
    warnings,
    debtPayout,
    collateral,
  }
}
