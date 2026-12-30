import { OSFI_QUALIFYING_FLOOR, OSFI_STRESS_BUFFER } from './constants'

function roundRate(rate: number): number {
  return Math.round(rate * 1_000_000) / 1_000_000
}

/** OSFI B-20 qualifying rate: the greater of 5.25% and contract rate plus 2.00%. */
export function qualifyingAnnualRate(contractAnnualRate: number): number {
  return roundRate(Math.max(OSFI_QUALIFYING_FLOOR, contractAnnualRate + OSFI_STRESS_BUFFER))
}

export function stressTestFloorApplied(contractAnnualRate: number): boolean {
  return roundRate(contractAnnualRate + OSFI_STRESS_BUFFER) <= OSFI_QUALIFYING_FLOOR
}

/**
 * Canadian fixed-rate mortgages compound semi-annually, not in advance.
 * Effective monthly rate = (1 + annualRate / 2) ** (1 / 6) - 1
 */
export function canadianMonthlyRate(annualRate: number): number {
  if (annualRate === 0) {
    return 0
  }
  return (1 + annualRate / 2) ** (1 / 6) - 1
}
