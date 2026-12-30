import { CONDO_FEE_INCLUSION_RATE, RENTAL_ADD_BACK_RATE, RENTAL_OFFSET_RATE } from './constants'
import type {
  RentalIncomeMethod,
  RentalPortfolioImpact,
  RentalProperty,
  RentalPropertyImpact,
} from './types'

export function rentalCarryingCost(property: RentalProperty): number {
  return (
    Math.max(0, property.monthlyMortgagePayment) +
    Math.max(0, property.monthlyPropertyTax) +
    Math.max(0, property.monthlyHeating) +
    Math.max(0, property.monthlyCondoFees) * CONDO_FEE_INCLUSION_RATE
  )
}

export function computeRentalPropertyImpact(
  property: RentalProperty,
  method: RentalIncomeMethod,
): RentalPropertyImpact {
  const monthlyCarryingCost = rentalCarryingCost(property)
  const grossRent = Math.max(0, property.grossMonthlyRent)
  let monthlyIncomeAdd = 0
  let monthlyDebtAdd = 0

  if (method === 'add_back_50') {
    monthlyIncomeAdd = grossRent * RENTAL_ADD_BACK_RATE
    monthlyDebtAdd = monthlyCarryingCost
  } else {
    const net = grossRent * RENTAL_OFFSET_RATE - monthlyCarryingCost
    if (net >= 0) {
      monthlyIncomeAdd = net
    } else {
      monthlyDebtAdd = Math.abs(net)
    }
  }

  const equity = property.propertyValue - property.mortgageBalance
  return {
    id: property.id,
    label: property.label,
    monthlyCarryingCost,
    monthlyIncomeAdd,
    monthlyDebtAdd,
    netMonthlyImpact: monthlyIncomeAdd - monthlyDebtAdd,
    equity,
    ltvPercent: property.propertyValue > 0 ? (property.mortgageBalance / property.propertyValue) * 100 : null,
  }
}

export function computeRentalPortfolioImpact(
  properties: RentalProperty[],
  method: RentalIncomeMethod,
): RentalPortfolioImpact {
  const impacts = properties.map((property) => computeRentalPropertyImpact(property, method))
  return {
    method,
    properties: impacts,
    monthlyIncomeAdd: impacts.reduce((sum, item) => sum + item.monthlyIncomeAdd, 0),
    monthlyDebtAdd: impacts.reduce((sum, item) => sum + item.monthlyDebtAdd, 0),
    totalEquity: properties.reduce((sum, property) => sum + (property.propertyValue - property.mortgageBalance), 0),
    totalPropertyValue: properties.reduce((sum, property) => sum + property.propertyValue, 0),
    totalMortgageBalance: properties.reduce((sum, property) => sum + property.mortgageBalance, 0),
  }
}

export function createRentalProperty(index: number): RentalProperty {
  return {
    id: `rental-${index}-${Date.now()}`,
    label: `Rental property ${index}`,
    propertyValue: 0,
    mortgageBalance: 0,
    grossMonthlyRent: 0,
    monthlyMortgagePayment: 0,
    monthlyPropertyTax: 0,
    monthlyHeating: 0,
    monthlyCondoFees: 0,
  }
}
