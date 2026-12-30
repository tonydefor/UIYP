import { describe, expect, it } from 'vitest'
import { availableHelocRoom, combinedSecuredLtvPercent, helocLtvPercent } from './heloc'

describe('HELOC 65% / 80% LTV caps', () => {
  it('caps standalone HELOC room at 65% of property value', () => {
    expect(availableHelocRoom(1_000_000, 0)).toBe(650_000)
  })

  it('caps combined mortgage plus HELOC at 80% of property value', () => {
    expect(availableHelocRoom(1_000_000, 500_000)).toBe(300_000)
    expect(availableHelocRoom(1_200_000, 620_000)).toBe(340_000)
  })

  it('returns zero room when the existing mortgage already exceeds 80% LTV', () => {
    expect(availableHelocRoom(1_000_000, 850_000)).toBe(0)
  })

  it('computes standalone and combined LTV percentages', () => {
    expect(helocLtvPercent(150_000, 1_200_000)).toBeCloseTo(12.5, 8)
    expect(combinedSecuredLtvPercent(620_000, 150_000, 1_200_000)).toBeCloseTo(64.166666, 5)
  })
})
