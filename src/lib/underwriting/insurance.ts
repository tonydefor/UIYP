import {
  CMHC_AMORTIZATION_SURCHARGE_RATE,
  CMHC_LTV_80,
  CMHC_LTV_85,
  CMHC_LTV_90,
  CMHC_LTV_95,
  CMHC_PREMIUM_80_01_TO_85,
  CMHC_PREMIUM_85_01_TO_90,
  CMHC_PREMIUM_90_01_TO_95,
} from './constants'
import { roundCents } from './mortgageMath'

/**
 * Standard CMHC purchase premium tiers on loan-to-value:
 * 80.01–85% → 2.80%, 85.01–90% → 3.10%, 90.01–95% → 4.00%.
 * LTV at or below 80% is uninsured. LTV above 95% is not insurable.
 * Amortizations over 25 years add 0.20% when the loan is insured.
 */
export function cmhcPremiumRate(ltvPercent: number, amortizationYears = 25): number {
  let rate = 0
  if (ltvPercent <= CMHC_LTV_80) {
    rate = 0
  } else if (ltvPercent <= CMHC_LTV_85) {
    rate = CMHC_PREMIUM_80_01_TO_85
  } else if (ltvPercent <= CMHC_LTV_90) {
    rate = CMHC_PREMIUM_85_01_TO_90
  } else if (ltvPercent <= CMHC_LTV_95) {
    rate = CMHC_PREMIUM_90_01_TO_95
  }
  if (rate > 0 && amortizationYears > 25) {
    return rate + CMHC_AMORTIZATION_SURCHARGE_RATE
  }
  return rate
}

export function isInsurableLtv(ltvPercent: number): boolean {
  return ltvPercent > CMHC_LTV_80 && ltvPercent <= CMHC_LTV_95
}

export function insuredAmortizationAllowed(
  amortizationYears: number,
  isFirstTimeBuyer: boolean,
  isNewBuild: boolean,
): boolean {
  return amortizationYears <= 25 || isFirstTimeBuyer || isNewBuild
}

export function cmhcPremiumAmount(loanAmount: number, ltvPercent: number, amortizationYears = 25): number {
  return roundCents(loanAmount * cmhcPremiumRate(ltvPercent, amortizationYears))
}

export function insuredPrincipal(loanAmount: number, ltvPercent: number, amortizationYears = 25): number {
  return roundCents(loanAmount + cmhcPremiumAmount(loanAmount, ltvPercent, amortizationYears))
}
