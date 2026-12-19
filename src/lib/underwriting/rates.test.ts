import { describe, expect, it } from 'vitest'
import { canadianMonthlyRate, qualifyingAnnualRate, stressTestFloorApplied } from './rates'

describe('OSFI B-20 stress test', () => {
  it('uses the 5.25% floor when contract rate plus 2% is lower', () => {
    expect(qualifyingAnnualRate(0.03)).toBe(0.0525)
    expect(stressTestFloorApplied(0.03)).toBe(true)
  })

  it('uses the 5.25% floor when contract rate plus 2% equals the floor', () => {
    expect(qualifyingAnnualRate(0.0325)).toBe(0.0525)
    expect(stressTestFloorApplied(0.0325)).toBe(true)
  })

  it('uses contract rate plus 2% when that is above the floor', () => {
    expect(qualifyingAnnualRate(0.04)).toBe(0.06)
    expect(qualifyingAnnualRate(0.0326)).toBe(0.0526)
    expect(stressTestFloorApplied(0.04)).toBe(false)
  })
})

describe('Canadian semi-annual compounding', () => {
  it('converts a nominal annual rate to the effective monthly rate', () => {
    const monthly = canadianMonthlyRate(0.05)
    expect(monthly).toBeCloseTo((1 + 0.05 / 2) ** (1 / 6) - 1, 12)
    expect(monthly).toBeCloseTo(0.0041239154651442345, 12)
  })

  it('returns a zero monthly rate when the annual rate is zero', () => {
    expect(canadianMonthlyRate(0)).toBe(0)
  })

  it('is lower than simple annual/12 compounding at the same nominal rate', () => {
    expect(canadianMonthlyRate(0.05)).toBeLessThan(0.05 / 12)
  })
})
