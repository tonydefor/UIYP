import { describe, expect, it } from 'vitest'
import { cmhcPremiumAmount, cmhcPremiumRate, insuredPrincipal, isInsurableLtv } from './insurance'

describe('CMHC insurance premium tiers', () => {
  it('charges no premium at or below 80% LTV', () => {
    expect(cmhcPremiumRate(80)).toBe(0)
    expect(cmhcPremiumRate(75)).toBe(0)
  })

  it('uses 2.80% for 80.01–85% LTV', () => {
    expect(cmhcPremiumRate(80.01)).toBe(0.028)
    expect(cmhcPremiumRate(85)).toBe(0.028)
  })

  it('uses 3.10% for 85.01–90% LTV', () => {
    expect(cmhcPremiumRate(85.01)).toBe(0.031)
    expect(cmhcPremiumRate(90)).toBe(0.031)
  })

  it('uses 4.00% for 90.01–95% LTV', () => {
    expect(cmhcPremiumRate(90.01)).toBe(0.04)
    expect(cmhcPremiumRate(95)).toBe(0.04)
  })

  it('does not treat LTV above 95% as insurable', () => {
    expect(isInsurableLtv(95)).toBe(true)
    expect(isInsurableLtv(95.01)).toBe(false)
    expect(cmhcPremiumRate(95.01)).toBe(0)
  })

  it('adds the premium to mortgage principal', () => {
    expect(cmhcPremiumAmount(765_000, 90)).toBe(23_715)
    expect(insuredPrincipal(765_000, 90)).toBe(788_715)
  })
})
