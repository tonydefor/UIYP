import { describe, expect, it } from 'vitest'
import { computeSelfEmployedQualifyingIncome } from './selfEmployed'
import type { SelfEmployedProfile } from './types'

function profile(overrides: Partial<SelfEmployedProfile> = {}): SelfEmployedProfile {
  return {
    noaYear1Net: overrides.noaYear1Net ?? 120_000,
    noaYear2Net: overrides.noaYear2Net ?? 140_000,
    bTierStatedIncome: overrides.bTierStatedIncome ?? 0,
    addBacks: {
      ccaDepreciation: 0,
      businessUseOfHome: 0,
      applySolePropGrossUp15Pct: false,
      ...overrides.addBacks,
    },
  }
}

describe('Self-employed qualifying income', () => {
  it('averages two stable or rising NOA years', () => {
    const result = computeSelfEmployedQualifyingIncome(profile())
    expect(result.decliningIncome).toBe(false)
    expect(result.baseNoaIncome).toBe(130_000)
    expect(result.aTierVerifiedIncome).toBe(130_000)
  })

  it('uses the latest NOA year when income declined', () => {
    const result = computeSelfEmployedQualifyingIncome(profile({ noaYear1Net: 120_000, noaYear2Net: 95_000 }))
    expect(result.decliningIncome).toBe(true)
    expect(result.baseNoaIncome).toBe(95_000)
    expect(result.aTierVerifiedIncome).toBe(95_000)
  })

  it('adds CCA and business-use-of-home to verified income', () => {
    const result = computeSelfEmployedQualifyingIncome(
      profile({
        noaYear1Net: 120_000,
        noaYear2Net: 95_000,
        addBacks: { ccaDepreciation: 8_000, businessUseOfHome: 4_000, applySolePropGrossUp15Pct: false },
      }),
    )
    expect(result.ccaAddBack).toBe(8_000)
    expect(result.businessUseOfHomeAddBack).toBe(4_000)
    expect(result.aTierVerifiedIncome).toBe(107_000)
  })

  it('applies the 15% sole-prop gross-up to base NOA income when toggled', () => {
    const result = computeSelfEmployedQualifyingIncome(
      profile({
        noaYear1Net: 100_000,
        noaYear2Net: 100_000,
        addBacks: { ccaDepreciation: 0, businessUseOfHome: 0, applySolePropGrossUp15Pct: true },
      }),
    )
    expect(result.solePropGrossUp).toBe(15_000)
    expect(result.aTierVerifiedIncome).toBe(115_000)
  })

  it('uses the higher of verified and stated income for B-tier when stated income is present', () => {
    const result = computeSelfEmployedQualifyingIncome(
      profile({
        noaYear1Net: 120_000,
        noaYear2Net: 95_000,
        addBacks: { ccaDepreciation: 8_000, businessUseOfHome: 4_000, applySolePropGrossUp15Pct: false },
        bTierStatedIncome: 145_000,
      }),
    )
    expect(result.aTierVerifiedIncome).toBe(107_000)
    expect(result.bTierQualifyingIncome).toBe(145_000)
  })

  it('keeps B-tier on verified income when stated income is zero or lower', () => {
    const zeroStated = computeSelfEmployedQualifyingIncome(profile({ bTierStatedIncome: 0 }))
    const lowerStated = computeSelfEmployedQualifyingIncome(profile({ bTierStatedIncome: 90_000 }))
    expect(zeroStated.bTierQualifyingIncome).toBe(130_000)
    expect(lowerStated.bTierQualifyingIncome).toBe(130_000)
  })
})
