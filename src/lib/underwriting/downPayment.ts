import {
  MIN_DOWN_PAYMENT_FIRST_TIER_CAP,
  MIN_DOWN_PAYMENT_FIRST_TIER_RATE,
  MIN_DOWN_PAYMENT_HIGH_RATIO_PRICE,
  MIN_DOWN_PAYMENT_HIGH_RATIO_RATE,
  MIN_DOWN_PAYMENT_SECOND_TIER_RATE,
} from './constants'

/**
 * Canadian minimum down payment:
 * - 5% of the first $500,000
 * - 10% of the portion from $500,000 to $1,500,000
 * - 20% when the purchase price is $1,500,000 or more
 */
export function minimumDownPayment(purchasePrice: number): number {
  if (purchasePrice <= 0) {
    return 0
  }

  if (purchasePrice >= MIN_DOWN_PAYMENT_HIGH_RATIO_PRICE) {
    return purchasePrice * MIN_DOWN_PAYMENT_HIGH_RATIO_RATE
  }

  if (purchasePrice <= MIN_DOWN_PAYMENT_FIRST_TIER_CAP) {
    return purchasePrice * MIN_DOWN_PAYMENT_FIRST_TIER_RATE
  }

  const firstTier = MIN_DOWN_PAYMENT_FIRST_TIER_CAP * MIN_DOWN_PAYMENT_FIRST_TIER_RATE
  const secondTier = (purchasePrice - MIN_DOWN_PAYMENT_FIRST_TIER_CAP) * MIN_DOWN_PAYMENT_SECOND_TIER_RATE
  return firstTier + secondTier
}

export function downPaymentMeetsMinimum(purchasePrice: number, downPayment: number): boolean {
  return downPayment + 1e-9 >= minimumDownPayment(purchasePrice)
}

/**
 * Largest purchase price whose Canadian minimum down payment is covered by `downPayment`.
 * Prices of $1,500,000 or more need 20% down, so a smaller down payment tops out just below that cap.
 */
export function maxPurchasePriceForDownPayment(downPayment: number): number {
  if (downPayment <= 0) {
    return 0
  }

  if (downPayment >= 300_000) {
    return downPayment / MIN_DOWN_PAYMENT_HIGH_RATIO_RATE
  }

  if (downPayment <= MIN_DOWN_PAYMENT_FIRST_TIER_CAP * MIN_DOWN_PAYMENT_FIRST_TIER_RATE) {
    return downPayment / MIN_DOWN_PAYMENT_FIRST_TIER_RATE
  }

  const midPrice =
    MIN_DOWN_PAYMENT_FIRST_TIER_CAP +
    (downPayment - MIN_DOWN_PAYMENT_FIRST_TIER_CAP * MIN_DOWN_PAYMENT_FIRST_TIER_RATE) /
      MIN_DOWN_PAYMENT_SECOND_TIER_RATE

  return Math.min(midPrice, MIN_DOWN_PAYMENT_HIGH_RATIO_PRICE - 0.01)
}

export function loanToValuePercent(loanAmount: number, propertyValue: number): number | null {
  if (propertyValue <= 0) {
    return null
  }
  return (loanAmount / propertyValue) * 100
}
