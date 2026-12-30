import {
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
 */
export function cmhcPremiumRate(ltvPercent: number): number {
  if (ltvPercent <= CMHC_LTV_80) {
    return 0
  }
  if (ltvPercent <= CMHC_LTV_85) {
    return CMHC_PREMIUM_80_01_TO_85
  }
  if (ltvPercent <= CMHC_LTV_90) {
    return CMHC_PREMIUM_85_01_TO_90
  }
  if (ltvPercent <= CMHC_LTV_95) {
    return CMHC_PREMIUM_90_01_TO_95
  }
  return 0
}

export function isInsurableLtv(ltvPercent: number): boolean {
  return ltvPercent > CMHC_LTV_80 && ltvPercent <= CMHC_LTV_95
}

export function cmhcPremiumAmount(loanAmount: number, ltvPercent: number): number {
  return roundCents(loanAmount * cmhcPremiumRate(ltvPercent))
}

export function insuredPrincipal(loanAmount: number, ltvPercent: number): number {
  return roundCents(loanAmount + cmhcPremiumAmount(loanAmount, ltvPercent))
}
