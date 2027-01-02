import { describe, expect, it } from 'vitest'
import { SAMPLE_PRESETS } from './underwriting/presets'
import { buildUnderwritingReport } from './underwriting/report'
import { tierUnlockLevers } from './underwriting/whatIf'
import {
  borrowerCreditLabel,
  borrowerFitLevel,
  borrowerHeadlineCards,
  borrowerNextStepTip,
  creditBand,
  debtShareNote,
  housingShareNote,
  heroLevers,
  plainCriterionTitle,
  plainLeverPhrase,
  shareStatus,
  verdictCopy,
  verdictHeadlineFromFits,
  VERDICT_ALTERNATIVE,
  VERDICT_LIKELY,
  VERDICT_NOT_YET,
  VERDICT_PRIVATE,
} from './plainLanguage'

const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
const altB = SAMPLE_PRESETS.find((preset) => preset.id === 'alt-b-refi')!.input

describe('plain-language helpers', () => {
  it('maps credit scores to everyday bands', () => {
    expect(creditBand(590).label).toBe('Needs work')
    expect(creditBand(619).label).toBe('Needs work')
    expect(creditBand(620).label).toBe('Fair')
    expect(creditBand(679).label).toBe('Fair')
    expect(creditBand(680).label).toBe('Good')
    expect(creditBand(739).label).toBe('Good')
    expect(creditBand(740).label).toBe('Great')
  })

  it('labels borrower credit scores and result cards without ratio jargon', () => {
    expect(borrowerCreditLabel(600)).toBe('Building')
    expect(borrowerCreditLabel(640)).toBe('Fair')
    expect(borrowerCreditLabel(700)).toBe('Good')
    expect(borrowerCreditLabel(750)).toBe('Strong')
    expect(borrowerCreditLabel(800)).toBe('Excellent')

    const report = buildUnderwritingReport(toronto)
    const cards = borrowerHeadlineCards(report)
    expect(cards).toHaveLength(3)
    expect(cards.map((card) => card.label)).toEqual(['Loan amount', 'Estimated monthly payment', 'Cash needed'])
    expect(cards[0]?.value).toBe('$765,000')
    expect(cards.every((card) => !/GDS|TDS|LTV/.test(`${card.label} ${card.value}`))).toBe(true)
    expect(borrowerFitLevel(report)).toBe('Major Bank')
    expect(borrowerNextStepTip(report, tierUnlockLevers(toronto))).toContain('documents below')
  })

  it('explains housing and debt shares without replacing the ratios', () => {
    expect(housingShareNote(39)).toContain('under 39%')
    expect(debtShareNote(44)).toContain('under 44%')
    expect(shareStatus(32, 39)).toBe('Within the usual bank range')
    expect(shareStatus(42, 39)).toBe('A bit high for most banks')
    expect(shareStatus(50, 39)).toBe('Above what most banks allow')
    expect(shareStatus(Number.NaN, 39)).toContain('Add income')
  })

  it('writes a verdict from the existing tier fit', () => {
    expect(verdictHeadlineFromFits('strong_fit', 'unlikely', 'unlikely')).toBe(VERDICT_LIKELY)
    expect(verdictHeadlineFromFits('unlikely', 'strong_fit', 'unlikely')).toBe(VERDICT_ALTERNATIVE)
    expect(verdictHeadlineFromFits('borderline', 'unlikely', 'unlikely')).toBe(VERDICT_ALTERNATIVE)
    expect(verdictHeadlineFromFits('unlikely', 'borderline', 'not_applicable')).toBe(VERDICT_ALTERNATIVE)
    expect(verdictHeadlineFromFits('unlikely', 'unlikely', 'strong_fit')).toBe(VERDICT_PRIVATE)
    expect(verdictHeadlineFromFits('unlikely', 'unlikely', 'unlikely')).toBe(VERDICT_NOT_YET)

    const strong = verdictCopy(buildUnderwritingReport(toronto))
    expect(strong.headline).toBe(VERDICT_LIKELY)
    expect(strong.support).toContain('not a formal lender pre-approval')
    expect(strong.bestMatch.length).toBeGreaterThan(0)

    const alt = verdictCopy(buildUnderwritingReport(altB))
    expect([VERDICT_LIKELY, VERDICT_ALTERNATIVE, VERDICT_PRIVATE, VERDICT_NOT_YET]).toContain(alt.headline)
    expect(alt.headline).not.toBe('You look like a strong fit for major banks')
  })

  it('phrases unlock levers in everyday words while keeping the dollar amount', () => {
    const lever = tierUnlockLevers(altB).find((item) => item.kind === 'monthly_debt_paydown')
    expect(lever).toBeDefined()
    const phrase = plainLeverPhrase(lever!)
    expect(phrase).toContain('Pay down')
    expect(phrase).toContain('/mo in debt')
    expect(phrase.toLowerCase()).toContain('major banks')
  })

  it('does not suggest a weaker lender when major banks already fit', () => {
    const report = buildUnderwritingReport(toronto)
    const shown = heroLevers(report, tierUnlockLevers(toronto))
    expect(shown.every((lever) => lever.targetTier === 'A')).toBe(true)
    const alt = heroLevers(buildUnderwritingReport(altB), tierUnlockLevers(altB))
    expect(alt.some((lever) => lever.targetTier === 'A')).toBe(true)
  })

  it('turns ratio labels into everyday titles and keeps unknown labels', () => {
    expect(plainCriterionTitle('GDS')).toBe('Housing share of income')
    expect(plainCriterionTitle('TDS')).toBe('Total debt share of income')
    expect(plainCriterionTitle('Credit score')).toBe('Credit score')
    expect(plainCriterionTitle('Something new')).toBe('Something new')
  })
})
