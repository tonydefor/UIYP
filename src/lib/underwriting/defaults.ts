import { withProductClosingFeeDefaults } from './closingCostDefaults'
import type { ProductKind, PropertyProfile, UnderwritingInput } from './types'

function securedProperty(property: PropertyProfile, fallbackValue: number): PropertyProfile {
  const missingProperty = property.propertyValue <= 0
  return {
    propertyValue: missingProperty ? fallbackValue : property.propertyValue,
    monthlyPropertyTax: property.monthlyPropertyTax > 0 ? property.monthlyPropertyTax : 450,
    monthlyHeating: property.monthlyHeating > 0 ? property.monthlyHeating : 150,
    monthlyCondoFees: property.monthlyCondoFees,
    monthlyOccupancyCost: property.monthlyOccupancyCost,
  }
}

export function defaultProduct(kind: ProductKind, current: UnderwritingInput): UnderwritingInput {
  if (kind === 'mortgage') {
    const property = securedProperty(current.property, 850_000)
    const downPayment = Math.round(property.propertyValue * 0.1)
    const product = {
      product: 'mortgage' as const,
      purpose: 'purchase' as const,
      downPayment,
      requestedAmount: Math.max(0, property.propertyValue - downPayment),
      contractAnnualRate: 0.0489,
      amortizationYears: 25,
    }
    return {
      ...current,
      property,
      product,
      closingCosts: withProductClosingFeeDefaults(current.closingCosts, current.product, product),
    }
  }

  if (kind === 'heloc') {
    const product = {
      product: 'heloc' as const,
      requestedLimit: 150_000,
      contractAnnualRate: 0.0645,
      existingMortgageBalance: 400_000,
      existingMortgageContractRate: 0.0499,
      existingMortgageAmortizationYears: 25,
    }
    return {
      ...current,
      property: securedProperty(current.property, 1_200_000),
      product,
      closingCosts: withProductClosingFeeDefaults(current.closingCosts, current.product, product),
    }
  }

  if (kind === 'unsecured_loan') {
    const product = {
      product: 'unsecured_loan' as const,
      loanAmount: 25_000,
      termMonths: 60,
      contractRate: 0.0999,
    }
    return consumerDefaults(current, product)
  }

  if (kind === 'student_loc') {
    const product = {
      product: 'student_loc' as const,
      requestedLimit: 40_000,
      programType: 'undergraduate' as const,
      contractRate: 0.0745,
    }
    return consumerDefaults(current, product)
  }

  if (kind === 'vehicle_loan') {
    const product = {
      product: 'vehicle_loan' as const,
      vehiclePrice: 28_000,
      downPaymentOrTradeIn: 3_000,
      vehicleCondition: 'used' as const,
      vehicleAgeYears: 4,
      termMonths: 60,
      contractRate: 0.0749,
    }
    return consumerDefaults(current, product)
  }

  const product = {
    product: 'line_of_credit' as const,
    security: 'unsecured' as const,
    requestedLimit: 25_000,
    contractAnnualRate: 0.0999,
    existingMortgageBalance: 0,
    existingMortgageContractRate: 0,
    existingMortgageAmortizationYears: 25,
  }
  return consumerDefaults(current, product)
}

function consumerDefaults(current: UnderwritingInput, product: UnderwritingInput['product']): UnderwritingInput {
  return {
    ...current,
    property: {
      ...current.property,
      monthlyOccupancyCost: current.property.monthlyOccupancyCost || 1_850,
    },
    product,
    closingCosts: withProductClosingFeeDefaults(current.closingCosts, current.product, product),
  }
}
