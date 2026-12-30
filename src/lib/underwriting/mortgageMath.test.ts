import { describe, expect, it } from 'vitest'
import { monthlyMortgagePayment, principalFromMonthlyPayment } from './mortgageMath'
import { qualifyingAnnualRate } from './rates'

describe('Canadian fixed-rate mortgage payments', () => {
  it('computes the contract payment for $500,000 at 5% over 25 years', () => {
    expect(monthlyMortgagePayment(500_000, 0.05, 25)).toBeCloseTo(2908.0249251850773, 6)
  })

  it('computes the stress-tested qualifying payment at the OSFI floor', () => {
    const qualifying = qualifyingAnnualRate(0.03)
    expect(qualifying).toBe(0.0525)
    expect(monthlyMortgagePayment(500_000, qualifying, 25)).toBeCloseTo(2979.5900914902636, 6)
  })

  it('computes the stress-tested payment when contract plus 2% exceeds the floor', () => {
    const qualifying = qualifyingAnnualRate(0.04)
    expect(qualifying).toBe(0.06)
    expect(monthlyMortgagePayment(500_000, qualifying, 25)).toBeCloseTo(3199.0331183836706, 6)
  })

  it('uses straight-line principal when the rate is zero', () => {
    expect(monthlyMortgagePayment(120_000, 0, 10)).toBeCloseTo(1000, 8)
  })

  it('inverts the payment formula back to principal', () => {
    const payment = monthlyMortgagePayment(425_000, 0.0499, 25)
    expect(principalFromMonthlyPayment(payment, 0.0499, 25)).toBeCloseTo(425_000, 6)
  })
})
