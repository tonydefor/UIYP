import { SOLE_PROP_GROSS_UP_RATE } from './constants'
import type { SelfEmployedIncomeResult, SelfEmployedProfile } from './types'

export const EMPTY_SELF_EMPLOYED: SelfEmployedProfile = {
  noaYear1Net: 0,
  noaYear2Net: 0,
  addBacks: {
    ccaDepreciation: 0,
    businessUseOfHome: 0,
    applySolePropGrossUp15Pct: false,
  },
  bTierStatedIncome: 0,
}

/**
 * A-tier verified self-employed income:
 * declining-income rule uses the lower latest NOA; otherwise the 2-year average.
 * Eligible illustrative add-backs are CCA, business-use-of-home, and an optional 15% sole-prop gross-up.
 * B-tier uses max(A-tier verified, stated/BFS income) when stated income is greater than zero.
 */
export function computeSelfEmployedQualifyingIncome(profile: SelfEmployedProfile): SelfEmployedIncomeResult {
  const year1 = Math.max(0, profile.noaYear1Net)
  const year2 = Math.max(0, profile.noaYear2Net)
  const decliningIncome = year2 < year1
  const baseNoaIncome = decliningIncome ? year2 : (year1 + year2) / 2
  const ccaAddBack = Math.max(0, profile.addBacks.ccaDepreciation)
  const businessUseOfHomeAddBack = Math.max(0, profile.addBacks.businessUseOfHome)
  const solePropGrossUp = profile.addBacks.applySolePropGrossUp15Pct ? baseNoaIncome * SOLE_PROP_GROSS_UP_RATE : 0
  const aTierVerifiedIncome = baseNoaIncome + ccaAddBack + businessUseOfHomeAddBack + solePropGrossUp
  const bTierStatedIncome = Math.max(0, profile.bTierStatedIncome)
  const bTierQualifyingIncome =
    bTierStatedIncome > 0 ? Math.max(aTierVerifiedIncome, bTierStatedIncome) : aTierVerifiedIncome

  return {
    decliningIncome,
    baseNoaIncome,
    ccaAddBack,
    businessUseOfHomeAddBack,
    solePropGrossUp,
    aTierVerifiedIncome,
    bTierStatedIncome,
    bTierQualifyingIncome,
  }
}
