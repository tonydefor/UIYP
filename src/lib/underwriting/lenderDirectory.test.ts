import { describe, expect, it } from 'vitest'
import { exampleTierForFits, LENDER_AFFILIATION_NOTE, LENDER_DIRECTORY, lendersForTier } from './lenderDirectory'
import { formatPersonalDetailsLines } from './personalDetails'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import { formatBrokerSummaryText } from './scenarios'

describe('lender directory', () => {
  it('maps each tier to illustrative Canadian institutions from the registry', () => {
    expect(lendersForTier('A').map((lender) => lender.fallbackInitials)).toEqual(
      expect.arrayContaining(['RBC', 'TD', 'BNS', 'BMO', 'CIBC', 'NBC']),
    )
    expect(lendersForTier('A').map((lender) => lender.name)).toEqual(
      expect.arrayContaining(['RBC Royal Bank', 'TD Canada Trust', 'Scotiabank', 'BMO', 'CIBC', 'National Bank', 'Vancity']),
    )
    expect(lendersForTier('B').map((lender) => lender.name)).toEqual(
      expect.arrayContaining(['Equitable Bank', 'Home Trust', 'B2B Bank', 'Haventree Bank', 'RFA / Community Trust']),
    )
    expect(lendersForTier('C').map((lender) => lender.monogram)).toEqual(expect.arrayContaining(['MIC', 'PVT']))
    expect(LENDER_AFFILIATION_NOTE).toContain("isn't affiliated")
    for (const tier of ['A', 'B', 'C'] as const) {
      expect(LENDER_DIRECTORY[tier].length).toBeGreaterThan(0)
      for (const lender of LENDER_DIRECTORY[tier]) {
        expect(lender.monogram.length).toBeGreaterThan(1)
        expect(lender.name.length).toBeGreaterThan(2)
        expect(lender.displayName).toBe(lender.name)
      }
    }
  })

  it('picks a strong fit before a borderline fit', () => {
    expect(exampleTierForFits({ A: 'strong_fit', B: 'strong_fit', C: 'unlikely' })).toBe('A')
    expect(exampleTierForFits({ A: 'unlikely', B: 'strong_fit', C: 'borderline' })).toBe('B')
    expect(exampleTierForFits({ A: 'borderline', B: 'unlikely', C: 'strong_fit' })).toBe('C')
    expect(exampleTierForFits({ A: 'borderline', B: 'unlikely', C: 'unlikely' })).toBe('A')
    expect(exampleTierForFits({ A: 'unlikely', B: 'unlikely', C: 'unlikely' })).toBeNull()
  })
})

describe('personal details in the summary', () => {
  it('omits blank fields and a completely empty profile', () => {
    expect(formatPersonalDetailsLines(undefined)).toEqual([])
    expect(
      formatPersonalDetailsLines({
        fullName: '  ',
        dateOfBirth: '',
        streetAddress: '',
        city: '',
        postalCode: '',
        maritalStatus: '',
      }),
    ).toEqual([])
    expect(
      formatPersonalDetailsLines({
        fullName: 'Priya Shah (sample)',
        dateOfBirth: '1991-04-12',
        streetAddress: '',
        city: 'Toronto',
        postalCode: 'M5V 2T6',
        maritalStatus: 'married',
        email: '',
        phone: '416-555-0148',
      }),
    ).toEqual([
      { label: 'Name', value: 'Priya Shah (sample)' },
      { label: 'Date of birth', value: '1991-04-12' },
      { label: 'City', value: 'Toronto M5V 2T6' },
      { label: 'Marital status', value: 'Married' },
      { label: 'Phone', value: '416-555-0148' },
    ])
  })

  it('prints filled sample details and skips them when the profile is cleared', () => {
    const toronto = SAMPLE_PRESETS[0].input
    const filled = formatBrokerSummaryText('Story', toronto, buildUnderwritingReport(toronto), '2026-12-19T18:00:00.000Z')
    expect(filled).toContain('## Personal details')
    expect(filled).toContain('Name: Priya Shah (sample)')
    expect(filled).not.toContain('SIN')

    const cleared = formatBrokerSummaryText(
      'Story',
      { ...toronto, personal: undefined },
      buildUnderwritingReport(toronto),
      '2026-12-19T18:00:00.000Z',
    )
    expect(cleared).not.toContain('## Personal details')
    expect(cleared).not.toContain('Priya Shah')
  })
})
