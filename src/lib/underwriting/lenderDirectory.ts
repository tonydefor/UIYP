import type { FitStatus, LenderTierId } from './types'

export type IllustrativeLender = {
  id: string
  name: string
  monogram: string
}

export const LENDER_AFFILIATION_NOTE =
  'Example institutions in this tier based on public Canadian benchmark guidelines — not an official lender approval or affiliation.'

export const LENDER_DIRECTORY: Record<LenderTierId, readonly IllustrativeLender[]> = {
  A: [
    { id: 'rbc', name: 'RBC Royal Bank', monogram: 'RBC' },
    { id: 'td', name: 'TD Canada Trust', monogram: 'TD' },
    { id: 'bns', name: 'Scotiabank', monogram: 'BNS' },
    { id: 'bmo', name: 'BMO', monogram: 'BMO' },
    { id: 'cibc', name: 'CIBC', monogram: 'CIBC' },
    { id: 'nbc', name: 'National Bank', monogram: 'NBC' },
    { id: 'meridian', name: 'Meridian Credit Union', monogram: 'CU' },
    { id: 'firstontario', name: 'FirstOntario Credit Union', monogram: 'CU' },
    { id: 'vancity', name: 'Vancity', monogram: 'CU' },
  ],
  B: [
    { id: 'eq', name: 'Equitable Bank', monogram: 'EQ' },
    { id: 'ht', name: 'Home Trust', monogram: 'HT' },
    { id: 'b2b', name: 'B2B Bank', monogram: 'B2B' },
    { id: 'haven', name: 'Haventree Bank', monogram: 'HB' },
    { id: 'rfa', name: 'RFA / Community Trust', monogram: 'RFA' },
  ],
  C: [
    { id: 'mic', name: 'Mortgage Investment Corporations (MICs)', monogram: 'MIC' },
    { id: 'private', name: 'Private equity lenders (broker channel)', monogram: 'PVT' },
  ],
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
