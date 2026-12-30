import { disabledCoSigner } from './coSigner'
import { EMPTY_SELF_EMPLOYED } from './selfEmployed'
import type { RentalIncomeMethod, RentalProperty, SelfEmployedProfile } from './types'

export { disabledCoSigner }

export const EMPTY_RENTAL_PROPERTIES: RentalProperty[] = []
export const DEFAULT_RENTAL_INCOME_METHOD: RentalIncomeMethod = 'add_back_50'

export function salariedSelfEmployedProfile(): SelfEmployedProfile {
  return {
    ...EMPTY_SELF_EMPLOYED,
    addBacks: { ...EMPTY_SELF_EMPLOYED.addBacks },
  }
}

export function verifiedNoaProfile(annualIncome: number): SelfEmployedProfile {
  return {
    noaYear1Net: annualIncome,
    noaYear2Net: annualIncome,
    addBacks: {
      ccaDepreciation: 0,
      businessUseOfHome: 0,
      applySolePropGrossUp15Pct: false,
    },
    bTierStatedIncome: 0,
  }
}
