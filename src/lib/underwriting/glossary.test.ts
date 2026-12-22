import { describe, expect, it } from 'vitest'
import { placeTooltip } from '../tooltipPlacement'
import {
  filterGlossaryTerms,
  GLOSSARY,
  glossaryIdsForLabel,
  type GlossaryTermId,
} from './glossary'

const REQUIRED: GlossaryTermId[] = [
  'gds',
  'tds',
  'ltv',
  'heloc',
  'loc',
  'osfi',
  'cmhc',
  'noa',
  't1',
  't4',
  'loe',
  'ltt',
  'apr',
  'prime',
  'a_tier',
  'b_tier',
  'c_tier',
  'equifax',
  'transunion',
  'stress_test',
  'amortization',
  'co_signer',
  'equity',
  'stated_income',
  'pti',
  'pst',
  'fintrac',
  'pad',
  'ppsa',
  'cra',
]

describe('glossary', () => {
  it('includes every required term once, with a plain explanation', () => {
    const ids = GLOSSARY.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of REQUIRED) {
      const entry = GLOSSARY.find((item) => item.id === id)
      expect(entry, id).toBeDefined()
      expect(entry!.fullName.length).toBeGreaterThan(3)
      expect(entry!.shortExplanation.length).toBeGreaterThan(40)
      expect(entry!.shortExplanation).not.toMatch(/undefined/)
    }
  })

  it('filters by acronym, full name, explanation, and category', () => {
    expect(filterGlossaryTerms('').length).toBe(GLOSSARY.length)
    expect(filterGlossaryTerms('  gds ').map((entry) => entry.id)).toEqual(['gds'])
    expect(filterGlossaryTerms('gross debt').map((entry) => entry.id)).toContain('gds')
    expect(filterGlossaryTerms('paycheque').map((entry) => entry.id)).toContain('gds')
    expect(filterGlossaryTerms('gds', 'documents')).toEqual([])
    expect(filterGlossaryTerms('', 'credit').every((entry) => entry.category === 'credit')).toBe(true)
    expect(filterGlossaryTerms('equifax', 'credit').map((entry) => entry.id)).toEqual(['equifax'])
  })

  it('finds acronyms in labels and mapped document names', () => {
    expect(glossaryIdsForLabel('GDS')).toEqual(['gds'])
    expect(glossaryIdsForLabel('HELOC')).toEqual(['heloc'])
    expect(glossaryIdsForLabel('Letter of Employment')).toEqual(['loe'])
    expect(glossaryIdsForLabel('Most Recent T4(s) and Notice of Assessment (NOA)')).toEqual(
      expect.arrayContaining(['t4', 'noa']),
    )
    expect(glossaryIdsForLabel('Primary income')).not.toContain('prime')
    expect(glossaryIdsForLabel('HELOC')).not.toContain('loc')
  })
})

describe('placeTooltip', () => {
  const anchor = { top: 100, left: 20, width: 80, height: 24 }

  it('places the popover below the trigger when there is room', () => {
    const placed = placeTooltip({
      anchor,
      popoverWidth: 200,
      popoverHeight: 120,
      viewportWidth: 800,
      viewportHeight: 600,
    })
    expect(placed.placement).toBe('bottom')
    expect(placed.top).toBeGreaterThan(anchor.top)
    expect(placed.left).toBeGreaterThanOrEqual(8)
    expect(placed.left + 200).toBeLessThanOrEqual(800 - 8)
  })

  it('flips above and clamps to the viewport edges', () => {
    const placed = placeTooltip({
      anchor: { top: 520, left: 760, width: 40, height: 20 },
      popoverWidth: 280,
      popoverHeight: 160,
      viewportWidth: 390,
      viewportHeight: 600,
    })
    expect(placed.placement).toBe('top')
    expect(placed.top).toBeGreaterThanOrEqual(8)
    expect(placed.top + 160).toBeLessThanOrEqual(600 - 8)
    expect(placed.left).toBeGreaterThanOrEqual(8)
    expect(placed.left + 280).toBeLessThanOrEqual(390 - 8)
  })
})
