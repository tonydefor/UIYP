import { describe, expect, it } from 'vitest'
import { INSTITUTIONS, LOGO_DISCLAIMER } from './institutions'
import { LENDER_DIRECTORY, lendersForTier } from './lenderDirectory'

const CATEGORY_IDS = new Set(['mic', 'private'])
const LOGO_FILES = import.meta.glob('../../../public/institutions/*', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

describe('institution registry', () => {
  it('gives every displayed lender a local logo or an intentional monogram fallback', () => {
    const displayed = (['A', 'B', 'C'] as const).flatMap((tier) => lendersForTier(tier))
    expect(displayed.map((lender) => lender.id)).toEqual(INSTITUTIONS.map((institution) => institution.id))

    for (const institution of INSTITUTIONS) {
      expect(institution.displayName.length).toBeGreaterThan(2)
      expect(institution.fallbackInitials.length).toBeGreaterThan(1)
      expect(institution.brandColour).toMatch(/^#[0-9A-F]{6}$/i)
      expect(institution.tiers.length).toBeGreaterThan(0)
      expect(institution.products.length).toBeGreaterThan(0)

      if (CATEGORY_IDS.has(institution.id)) {
        expect(institution.logoPath).toBeNull()
        expect(institution.logos).toEqual([])
        expect(institution.logoFallback).toBe(false)
        continue
      }

      if (institution.logoFallback) {
        expect(institution.logoPath).toBeNull()
        expect(institution.logos).toEqual([])
        continue
      }

      expect(institution.logos.length).toBeGreaterThan(0)
      expect(institution.logoPath).toBe(institution.logos[0]?.path)
      for (const logo of institution.logos) {
        expect(logo.path.startsWith('/institutions/')).toBe(true)
        expect(logo.path.startsWith('http')).toBe(false)
        const fileName = logo.path.slice('/institutions/'.length)
        const bundled = Object.entries(LOGO_FILES).find(([key]) => key.endsWith(`/${fileName}`))
        expect(bundled, `${institution.displayName} is missing ${logo.path}`).toBeTruthy()
      }
    }
  })

  it('keeps category rows on the monogram and names every logo', () => {
    expect(LENDER_DIRECTORY.C.every((lender) => lender.logos.length === 0)).toBe(true)
    expect(LOGO_DISCLAIMER).toContain('trademarks of their owners')
    expect(LOGO_DISCLAIMER).toContain("isn't an approval")
    const named = INSTITUTIONS.filter((institution) => !CATEGORY_IDS.has(institution.id))
    expect(named.every((institution) => institution.logos.length > 0 || institution.logoFallback)).toBe(true)
  })
})
