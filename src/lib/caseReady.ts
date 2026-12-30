import { defaultClosingCosts, withProductClosingFeeDefaults } from './underwriting/closingCostDefaults'
import type { ProductKind, UnderwritingInput } from './underwriting/types'

/** True when the file has enough borrower figures to show an estimate. */
export function caseReady(input: UnderwritingInput): boolean {
  if (input.borrower.primaryGrossAnnualIncome <= 0) {
    return false
  }
  if (input.borrower.creditScore < 300 || input.borrower.creditScore > 900) {
    return false
  }
  const product = input.product
  if (product.product === 'mortgage') {
    if (input.property.propertyValue <= 0) return false
    if (product.purpose === 'purchase' && product.downPayment <= 0) return false
    if (product.purpose === 'refinance' && product.requestedAmount <= 0) return false
    if (input.property.monthlyPropertyTax <= 0 || input.property.monthlyHeating <= 0) return false
    return true
  }
  if (product.product === 'heloc') {
    return input.property.propertyValue > 0 && product.requestedLimit > 0
  }
  if (product.product === 'line_of_credit' || product.product === 'student_loc') {
    return product.requestedLimit > 0
  }
  if (product.product === 'unsecured_loan') {
    return product.loanAmount > 0
  }
  return product.vehiclePrice > 0
}

const EXAMPLE_RATES: Record<ProductKind, number> = {
  mortgage: 0.0489,
  heloc: 0.0645,
  line_of_credit: 0.0999,
  unsecured_loan: 0.0999,
  student_loc: 0.0745,
  vehicle_loan: 0.0749,
}

/** Switch products on a fresh file without inventing prices, income, or debts. */
export function emptyProductSwitch(kind: ProductKind, current: UnderwritingInput): UnderwritingInput {
  const rate = EXAMPLE_RATES[kind]
  const product =
    kind === 'mortgage'
      ? { product: 'mortgage' as const, purpose: 'purchase' as const, requestedAmount: 0, downPayment: 0, contractAnnualRate: rate, amortizationYears: 25 }
      : kind === 'heloc'
        ? { product: 'heloc' as const, requestedLimit: 0, contractAnnualRate: rate, existingMortgageBalance: 0, existingMortgageContractRate: rate, existingMortgageAmortizationYears: 25 }
        : kind === 'line_of_credit'
          ? { product: 'line_of_credit' as const, security: 'unsecured' as const, requestedLimit: 0, contractAnnualRate: rate, existingMortgageBalance: 0, existingMortgageContractRate: 0, existingMortgageAmortizationYears: 25 }
          : kind === 'unsecured_loan'
            ? { product: 'unsecured_loan' as const, loanAmount: 0, termMonths: 60, contractRate: rate }
            : kind === 'student_loc'
              ? { product: 'student_loc' as const, requestedLimit: 0, programType: 'undergraduate' as const, contractRate: rate }
              : { product: 'vehicle_loan' as const, vehiclePrice: 0, downPaymentOrTradeIn: 0, vehicleCondition: 'used' as const, vehicleAgeYears: 4, termMonths: 60, contractRate: rate }
  return {
    ...current,
    property: {
      propertyValue: 0,
      monthlyPropertyTax: 0,
      monthlyHeating: 0,
      monthlyCondoFees: 0,
      monthlyOccupancyCost: 0,
    },
    product,
    closingCosts: withProductClosingFeeDefaults(current.closingCosts ?? defaultClosingCosts(product), current.product, product),
  }
}

export function isBlankCase(input: UnderwritingInput): boolean {
  return input.borrower.primaryGrossAnnualIncome <= 0 && input.borrower.creditScore <= 0
}

export function detailsMissingMessage(input: UnderwritingInput, debtsEntered: boolean): string | null {
  const missing: string[] = []
  const product = input.product
  if (product.product === 'mortgage') {
    if (input.property.propertyValue <= 0) missing.push('the home price or value')
    if (product.purpose === 'purchase' && product.downPayment <= 0) missing.push('the down payment')
    if (product.purpose === 'refinance' && product.requestedAmount <= 0) missing.push('the new mortgage amount')
    if (input.property.monthlyPropertyTax <= 0) missing.push('property tax')
    if (input.property.monthlyHeating <= 0) missing.push('heating')
  } else if (product.product === 'heloc') {
    if (input.property.propertyValue <= 0) missing.push('the home value')
    if (product.requestedLimit <= 0) missing.push('how much you want available')
  } else if (product.product === 'line_of_credit' || product.product === 'student_loc') {
    if (product.requestedLimit <= 0) missing.push('how much credit you want')
  } else if (product.product === 'unsecured_loan') {
    if (product.loanAmount <= 0) missing.push('the loan amount')
  } else if (product.vehiclePrice <= 0) {
    missing.push('the vehicle price')
  }
  if (input.borrower.primaryGrossAnnualIncome <= 0) missing.push('yearly income')
  if (input.borrower.creditScore < 300 || input.borrower.creditScore > 900) missing.push('a credit score from 300 to 900')
  if (!debtsEntered) missing.push('monthly debt payments, or 0 if you have none')
  if (missing.length === 0) return null
  return `Enter ${missing.join(', ')} before continuing.`
}
