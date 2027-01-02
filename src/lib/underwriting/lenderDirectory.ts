import type { FitStatus, LenderTierId } from './types'
import { institutionsForTier, LOGO_DISCLAIMER, type Institution } from './institutions'

export type IllustrativeLender = Institution & {
  name: string
  monogram: string
}

export const LENDER_AFFILIATION_NOTE = LOGO_DISCLAIMER

function asIllustrative(institution: Institution): IllustrativeLender {
  return {
    ...institution,
    name: institution.displayName,
    monogram: institution.fallbackInitials,
  }
}

export const LENDER_DIRECTORY: Record<LenderTierId, readonly IllustrativeLender[]> = {
  A: institutionsForTier('A').map(asIllustrative),
  B: institutionsForTier('B').map(asIllustrative),
  C: institutionsForTier('C').map(asIllustrative),
}

export function lendersForTier(tier: LenderTierId): readonly IllustrativeLender[] {
  return LENDER_DIRECTORY[tier]
}

/** Best illustrative tier to show: a strong fit first, then a borderline fit. */
export function exampleTierForFits(
  fits: Record<LenderTierId, FitStatus>,
): LenderTierId | null {
  const order: LenderTierId[] = ['A', 'B', 'C']
  const strong = order.find((tier) => fits[tier] === 'strong_fit')
  if (strong) {
    return strong
  }
  return order.find((tier) => fits[tier] === 'borderline') ?? null
}
