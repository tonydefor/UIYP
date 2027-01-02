import type { LenderTierId } from './types'

export type InstitutionLogo = {
  path: string
  alt: string
}

export type Institution = {
  id: string
  displayName: string
  tiers: readonly LenderTierId[]
  products: readonly string[]
  /** Primary local asset. Null when this row is a category, or when no clean logo was sourced. */
  logoPath: string | null
  /** One mark for a named institution. Two marks when the displayed name covers two institutions. */
  logos: readonly InstitutionLogo[]
  brandColour: string
  fallbackInitials: string
  /** True for a named institution that keeps the monogram because no clean logo was sourced. */
  logoFallback: boolean
}

export const LOGO_DISCLAIMER =
  "Logos are trademarks of their owners and are shown only to identify example lenders. Ratio isn't affiliated with, endorsed by, or partnered with any of them, and this isn't an approval."

const MORTGAGE = ['mortgage'] as const

export const INSTITUTIONS: readonly Institution[] = [
  {
    id: 'rbc',
    displayName: 'RBC Royal Bank',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/rbc.svg',
    logos: [{ path: '/institutions/rbc.svg', alt: 'RBC Royal Bank logo' }],
    brandColour: '#0059B3',
    fallbackInitials: 'RBC',
    logoFallback: false,
  },
  {
    id: 'td',
    displayName: 'TD Canada Trust',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/td.svg',
    logos: [{ path: '/institutions/td.svg', alt: 'TD Canada Trust logo' }],
    brandColour: '#008A00',
    fallbackInitials: 'TD',
    logoFallback: false,
  },
  {
    id: 'bns',
    displayName: 'Scotiabank',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/scotiabank.svg',
    logos: [{ path: '/institutions/scotiabank.svg', alt: 'Scotiabank logo' }],
    brandColour: '#EC111A',
    fallbackInitials: 'BNS',
    logoFallback: false,
  },
  {
    id: 'bmo',
    displayName: 'BMO',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/bmo.svg',
    logos: [{ path: '/institutions/bmo.svg', alt: 'BMO logo' }],
    brandColour: '#0079C1',
    fallbackInitials: 'BMO',
    logoFallback: false,
  },
  {
    id: 'cibc',
    displayName: 'CIBC',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/cibc.svg',
    logos: [{ path: '/institutions/cibc.svg', alt: 'CIBC logo' }],
    brandColour: '#C41F3E',
    fallbackInitials: 'CIBC',
    logoFallback: false,
  },
  {
    id: 'nbc',
    displayName: 'National Bank',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/national-bank.svg',
    logos: [{ path: '/institutions/national-bank.svg', alt: 'National Bank logo' }],
    brandColour: '#E1251B',
    fallbackInitials: 'NBC',
    logoFallback: false,
  },
  {
    id: 'meridian',
    displayName: 'Meridian Credit Union',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/meridian.svg',
    logos: [{ path: '/institutions/meridian.svg', alt: 'Meridian Credit Union logo' }],
    brandColour: '#00567D',
    fallbackInitials: 'MER',
    logoFallback: false,
  },
  {
    id: 'firstontario',
    displayName: 'FirstOntario Credit Union',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/firstontario.svg',
    logos: [{ path: '/institutions/firstontario.svg', alt: 'FirstOntario Credit Union logo' }],
    brandColour: '#002D72',
    fallbackInitials: 'FOC',
    logoFallback: false,
  },
  {
    id: 'vancity',
    displayName: 'Vancity',
    tiers: ['A'],
    products: MORTGAGE,
    logoPath: '/institutions/vancity.svg',
    logos: [{ path: '/institutions/vancity.svg', alt: 'Vancity logo' }],
    brandColour: '#E31C23',
    fallbackInitials: 'VAN',
    logoFallback: false,
  },
  {
    id: 'eq',
    displayName: 'Equitable Bank',
    tiers: ['B'],
    products: MORTGAGE,
    logoPath: '/institutions/equitable-bank.svg',
    logos: [{ path: '/institutions/equitable-bank.svg', alt: 'Equitable Bank logo' }],
    brandColour: '#FFCB05',
    fallbackInitials: 'EQ',
    logoFallback: false,
  },
  {
    id: 'ht',
    displayName: 'Home Trust',
    tiers: ['B'],
    products: MORTGAGE,
    logoPath: '/institutions/home-trust.png',
    logos: [{ path: '/institutions/home-trust.png', alt: 'Home Trust logo' }],
    brandColour: '#004677',
    fallbackInitials: 'HT',
    logoFallback: false,
  },
  {
    id: 'b2b',
    displayName: 'B2B Bank',
    tiers: ['B'],
    products: MORTGAGE,
    logoPath: '/institutions/b2b-bank.svg',
    logos: [{ path: '/institutions/b2b-bank.svg', alt: 'B2B Bank logo' }],
    brandColour: '#1B365D',
    fallbackInitials: 'B2B',
    logoFallback: false,
  },
  {
    id: 'haven',
    displayName: 'Haventree Bank',
    tiers: ['B'],
    products: MORTGAGE,
    logoPath: '/institutions/haventree-bank.png',
    logos: [{ path: '/institutions/haventree-bank.png', alt: 'Haventree Bank logo' }],
    brandColour: '#1F4D32',
    fallbackInitials: 'HB',
    logoFallback: false,
  },
  {
    id: 'rfa',
    displayName: 'RFA / Community Trust',
    tiers: ['B'],
    products: MORTGAGE,
    logoPath: '/institutions/rfa.svg',
    logos: [
      { path: '/institutions/rfa.svg', alt: 'RFA logo' },
      { path: '/institutions/community-trust.png', alt: 'Community Trust logo' },
    ],
    brandColour: '#00BFB3',
    fallbackInitials: 'RFA',
    logoFallback: false,
  },
  {
    id: 'mic',
    displayName: 'Mortgage Investment Corporations (MICs)',
    tiers: ['C'],
    products: MORTGAGE,
    logoPath: null,
    logos: [],
    brandColour: '#0F2D5C',
    fallbackInitials: 'MIC',
    logoFallback: false,
  },
  {
    id: 'private',
    displayName: 'Private equity lenders (broker channel)',
    tiers: ['C'],
    products: MORTGAGE,
    logoPath: null,
    logos: [],
    brandColour: '#0F2D5C',
    fallbackInitials: 'PVT',
    logoFallback: false,
  },
]

export function institutionById(id: string): Institution | undefined {
  return INSTITUTIONS.find((institution) => institution.id === id)
}

export function institutionsForTier(tier: LenderTierId): readonly Institution[] {
  return INSTITUTIONS.filter((institution) => institution.tiers.includes(tier))
}
