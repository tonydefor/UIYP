import { describe, expect, it } from 'vitest'
import { disabledCoSigner } from './coSigner'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'
import {
  BROKER_SUMMARY_DISCLAIMER,
  MAX_SAVED_SCENARIOS,
  SAVED_SCENARIOS_STORAGE_KEY,
  compareScenarios,
  createSavedScenario,
  formatBrokerSummaryText,
  formatSignedCad,
  formatSignedPercent,
  loadSavedScenarios,
  parseSavedScenarios,
  persistSavedScenarios,
  serializeScenarioExport,
  type SavedScenario,
  type ScenarioStorage,
} from './scenarios'

const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
const altB = SAMPLE_PRESETS.find((preset) => preset.id === 'alt-b-refi')!.input
const vehicle = SAMPLE_PRESETS.find((preset) => preset.id === 'vehicle-loan')!.input
const rental = SAMPLE_PRESETS.find((preset) => preset.id === 'self-employed-rental')!.input
const student = SAMPLE_PRESETS.find((preset) => preset.id === 'student-loc')!.input

function memoryStorage(initial: Record<string, string> = {}): ScenarioStorage & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem(key: string) {
      return data[key] ?? null
    },
    setItem(key: string, value: string) {
      data[key] = value
    },
  }
}

describe('createSavedScenario', () => {
  it('deep-clones the input so later mutations cannot change the snapshot', () => {
    const live = structuredClone(toronto)
    const saved = createSavedScenario('  Toronto purchase  ', live, {
      id: 'scenario-1',
      savedAt: '2026-12-19T18:00:00.000Z',
    })

    expect(saved.name).toBe('Toronto purchase')
    expect(saved.id).toBe('scenario-1')
    live.borrower.primaryGrossAnnualIncome = 1
    live.borrower.coSigner.annualIncome = 99_000
    if (live.product.product === 'mortgage') {
      live.product.downPayment = 1
    }
    expect(saved.input.borrower.primaryGrossAnnualIncome).toBe(128_000)
    expect(saved.input.borrower.coSigner.annualIncome).toBe(0)
    expect(saved.input.product.product === 'mortgage' ? saved.input.product.downPayment : 0).toBe(85_000)

    saved.input.borrower.creditScore = 500
    expect(live.borrower.creditScore).toBe(740)
  })

  it('defaults a blank name from the product and co-signer flag', () => {
    const saved = createSavedScenario('   ', {
      ...altB,
      borrower: {
        ...altB.borrower,
        coSigner: disabledCoSigner({ enabled: true, annualIncome: 80_000, creditScore: 740 }),
      },
    })
    expect(saved.name).toBe('Mortgage · Refinance + co-signer')
  })
})

describe('compareScenarios', () => {
  it('computes baseline deltas for a larger down payment on the Toronto purchase', () => {
    const baseline = createSavedScenario('Toronto first-time buyer', toronto, { id: 'base' })
    const largerDown = createSavedScenario(
      'Toronto 20% down',
      {
        ...toronto,
        product: {
          product: 'mortgage',
          purpose: 'purchase',
          requestedAmount: 680_000,
          downPayment: 170_000,
          contractAnnualRate: 0.0489,
          amortizationYears: 25,
        },
      },
      { id: 'down' },
    )

    const comparison = compareScenarios([baseline, largerDown])
    const baseReport = buildUnderwritingReport(toronto)
    const nextReport = buildUnderwritingReport(largerDown.input)
    const delta = comparison.entries[1].deltas

    expect(comparison.baselineId).toBe('base')
    expect(comparison.entries[0].isBaseline).toBe(true)
    expect(comparison.entries[0].deltas).toBeNull()
    expect(delta?.monthlyPayment).toBeCloseTo(
      nextReport.stressTest.contractMonthlyPayment - baseReport.stressTest.contractMonthlyPayment,
      2,
    )
    expect(delta?.gdsPercent).toBeCloseTo(nextReport.ratios.gdsPercent - baseReport.ratios.gdsPercent, 4)
    expect(delta?.tdsPercent).toBeCloseTo(nextReport.ratios.tdsPercent - baseReport.ratios.tdsPercent, 4)
    expect(delta?.ltvPercent).toBeCloseTo(
      (nextReport.equity.ltvPercent ?? 0) - (baseReport.equity.ltvPercent ?? 0),
      4,
    )
    expect(delta?.cashToClose).toBeCloseTo(
      nextReport.closingCosts.totalCashToClose - baseReport.closingCosts.totalCashToClose,
      2,
    )
    expect(delta?.monthlyPayment ?? 0).toBeLessThan(0)
    expect(delta?.cashToClose ?? 0).toBeGreaterThan(0)
  })

  it('shows co-signer income, TDS, and borrowing-power deltas on an Alt-B refinance', () => {
    const baseline = createSavedScenario('Alt-B refinance', altB, { id: 'altb' })
    const coSigned = createSavedScenario(
      'Alt-B refinance + co-signer',
      {
        ...altB,
        borrower: {
          ...altB.borrower,
          coSigner: disabledCoSigner({
            enabled: true,
            annualIncome: 80_000,
            creditScore: 740,
            monthlyHousingCost: 1_800,
            monthlyDebtObligations: 400,
          }),
        },
      },
      { id: 'altb-cosigner' },
    )

    const comparison = compareScenarios([baseline, coSigned])
    const delta = comparison.entries[1].deltas
    expect(comparison.entries[1].metrics.coSignerEnabled).toBe(true)
    expect(comparison.entries[1].metrics.aTierAnnualIncome).toBe(220_000)
    expect(delta?.aTierAnnualIncome).toBe(80_000)
    expect(delta?.tdsPercent ?? 0).toBeLessThan(0)
    expect(comparison.entries[1].metrics.tdsPercent).toBeCloseTo(43.02, 2)
    expect(delta?.maxBorrowing.A ?? 0).toBeGreaterThan(0)
  })

  it('compares a vehicle loan PTI change and leaves cash to close inapplicable', () => {
    const baseline = createSavedScenario('Used vehicle loan', vehicle, { id: 'vehicle' })
    const coSigned = createSavedScenario(
      'Used vehicle loan + co-signer',
      {
        ...vehicle,
        borrower: {
          ...vehicle.borrower,
          coSigner: disabledCoSigner({
            enabled: true,
            annualIncome: 50_000,
            creditScore: 750,
            monthlyHousingCost: 1_200,
            monthlyDebtObligations: 200,
          }),
        },
      },
      { id: 'vehicle-cosigner' },
    )

    const comparison = compareScenarios([baseline, coSigned])
    expect(comparison.entries[0].metrics.cashToClose).toBeNull()
    expect(comparison.entries[1].deltas?.cashToClose).toBeNull()
    expect(comparison.entries[1].metrics.ptiPercent ?? 100).toBeLessThan(comparison.entries[0].metrics.ptiPercent ?? 0)
    expect(comparison.entries[1].deltas?.ptiPercent ?? 0).toBeLessThan(0)
  })
})

describe('formatBrokerSummaryText', () => {
  it('includes key ratios, tier fits, co-signer and rental details, and the disclaimer', () => {
    const coSignedAltB = {
      ...altB,
      borrower: {
        ...altB.borrower,
        coSigner: disabledCoSigner({
          enabled: true,
          annualIncome: 80_000,
          creditScore: 740,
          monthlyHousingCost: 1_800,
          monthlyDebtObligations: 400,
        }),
      },
    }
    const altBText = formatBrokerSummaryText(
      'Alt-B refinance + co-signer',
      coSignedAltB,
      buildUnderwritingReport(coSignedAltB),
      '2026-12-19T18:00:00.000Z',
    )
    expect(altBText).toContain('Ratio — Your Underwriter in Your Pocket — Pre-Qualification Summary')
    expect(altBText).toContain('Scenario: Alt-B refinance + co-signer')
    expect(altBText).toContain('Generated: Dec 19, 2026')
    expect(altBText).toContain('UTC')
    expect(altBText).toContain('Product: Mortgage · Refinance')
    expect(altBText).toContain('GDS: 27.20%')
    expect(altBText).toContain('TDS: 43.02%')
    expect(altBText).toContain('Co-signer: enabled')
    expect(altBText).toContain('Co-signer income: $80,000')
    expect(altBText).toContain('A-tier: Borderline')
    expect(altBText).toContain(BROKER_SUMMARY_DISCLAIMER)

    const rentalText = formatBrokerSummaryText(
      'Self-employed + rental',
      rental,
      buildUnderwritingReport(rental),
      '2026-12-19T18:00:00.000Z',
    )
    expect(rentalText).toContain('Employment: Self-employed')
    expect(rentalText).toContain('NOA year 1:')
    expect(rentalText).toContain('Rental portfolio: 1 property')
    expect(rentalText).toContain('Hamilton rental')

    const studentText = formatBrokerSummaryText(
      'Student LOC (Medical)',
      student,
      buildUnderwritingReport(student),
      '2026-12-19T18:00:00.000Z',
    )
    expect(studentText).toContain('Co-signer income: $146,000')
    expect(studentText).toContain('TDS: 43.90%')
    expect(studentText).toContain('A-tier: Strong fit')
  })
})

describe('saved scenario storage', () => {
  it('round-trips scenarios and falls back when JSON is malformed or storage is unavailable', () => {
    const storage = memoryStorage()
    const saved = createSavedScenario('Toronto first-time buyer', toronto, {
      id: 'toronto',
      savedAt: '2026-12-19T18:00:00.000Z',
    })
    expect(persistSavedScenarios([saved], storage)).toBe(true)
    expect(storage.data[SAVED_SCENARIOS_STORAGE_KEY]).toContain('"version":1')
    expect(loadSavedScenarios(storage)).toEqual([saved])

    storage.data[SAVED_SCENARIOS_STORAGE_KEY] = '{not-json'
    expect(loadSavedScenarios(storage)).toEqual([])
    expect(parseSavedScenarios('{"version":1,"scenarios":[{"id":1}]}')).toEqual([])
    expect(loadSavedScenarios(null)).toEqual([])
    expect(persistSavedScenarios([saved], null)).toBe(false)

    const throwing: ScenarioStorage = {
      getItem() {
        throw new Error('blocked')
      },
      setItem() {
        throw new Error('blocked')
      },
    }
    expect(loadSavedScenarios(throwing)).toEqual([])
    expect(persistSavedScenarios([saved], throwing)).toBe(false)
  })

  it('caps persisted scenarios at four and serializes an export payload', () => {
    const scenarios: SavedScenario[] = Array.from({ length: 5 }, (_, index) =>
      createSavedScenario(`Scenario ${index + 1}`, toronto, { id: `s${index + 1}` }),
    )
    const storage = memoryStorage()
    persistSavedScenarios(scenarios, storage)
    expect(loadSavedScenarios(storage)).toHaveLength(MAX_SAVED_SCENARIOS)

    const exported = JSON.parse(serializeScenarioExport(toronto, scenarios.slice(0, 2), '2026-12-19T18:00:00.000Z')) as {
      current: { borrower: { primaryGrossAnnualIncome: number } }
      saved: SavedScenario[]
    }
    expect(exported.current.borrower.primaryGrossAnnualIncome).toBe(128_000)
    expect(exported.saved).toHaveLength(2)
  })
})

describe('delta formatters', () => {
  it('formats signed currency and percent deltas', () => {
    expect(formatSignedCad(95_000)).toBe('+$95,000')
    expect(formatSignedCad(-8_475)).toBe('-$8,475')
    expect(formatSignedPercent(-5.2, 1)).toBe('-5.2%')
  })
})
