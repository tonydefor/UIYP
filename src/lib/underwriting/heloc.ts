import { COMBINED_SECURED_MAX_LTV, HELOC_STANDALONE_MAX_LTV } from './constants'

/**
 * Available HELOC room:
 * max(0, min(propertyValue × 65%, propertyValue × 80% − existing mortgage balance))
 */
export function availableHelocRoom(propertyValue: number, existingMortgageBalance: number): number {
  if (propertyValue <= 0) {
    return 0
  }

  const standaloneCap = propertyValue * HELOC_STANDALONE_MAX_LTV
  const combinedCap = propertyValue * COMBINED_SECURED_MAX_LTV - existingMortgageBalance
  return Math.max(0, Math.min(standaloneCap, combinedCap))
}

export function helocLtvPercent(requestedLimit: number, propertyValue: number): number | null {
  if (propertyValue <= 0) {
    return null
  }
  return (requestedLimit / propertyValue) * 100
}

export function combinedSecuredLtvPercent(
  existingMortgageBalance: number,
  revolvingAmount: number,
  propertyValue: number,
): number | null {
  if (propertyValue <= 0) {
    return null
  }
  return ((existingMortgageBalance + revolvingAmount) / propertyValue) * 100
}
