import { describe, expect, it } from 'vitest'
import {
  downPaymentMeetsMinimum,
  loanToValuePercent,
  maxPurchasePriceForDownPayment,
  minimumDownPayment,
} from './downPayment'

describe('Canadian minimum down payment', () => {
  it('requires 5% on purchases up to $500,000', () => {
    expect(minimumDownPayment(400_000)).toBe(20_000)
    expect(minimumDownPayment(500_000)).toBe(25_000)
  })

  it('requires 5% of the first $500,000 plus 10% of the remainder up to $1,500,000', () => {
    expect(minimumDownPayment(600_000)).toBe(35_000)
    expect(minimumDownPayment(850_000)).toBe(60_000)
    expect(minimumDownPayment(1_499_999)).toBeCloseTo(124_999.9, 6)
  })

  it('requires 20% when the purchase price is $1,500,000 or more', () => {
    expect(minimumDownPayment(1_500_000)).toBe(300_000)
    expect(minimumDownPayment(2_000_000)).toBe(400_000)
  })

  it('checks whether a down payment meets the minimum', () => {
    expect(downPaymentMeetsMinimum(850_000, 60_000)).toBe(true)
    expect(downPaymentMeetsMinimum(850_000, 59_999)).toBe(false)
  })

  it('inverts the minimum down payment schedule to a maximum purchase price', () => {
    expect(maxPurchasePriceForDownPayment(20_000)).toBe(400_000)
    expect(maxPurchasePriceForDownPayment(60_000)).toBe(850_000)
    expect(maxPurchasePriceForDownPayment(85_000)).toBe(1_100_000)
    expect(maxPurchasePriceForDownPayment(300_000)).toBe(1_500_000)
  })
})

describe('LTV', () => {
  it('computes loan-to-value as a percentage', () => {
    expect(loanToValuePercent(765_000, 850_000)).toBeCloseTo(90, 8)
  })

  it('returns null when property value is missing', () => {
    expect(loanToValuePercent(100_000, 0)).toBeNull()
  })
})
