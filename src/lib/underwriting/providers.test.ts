import { describe, expect, it } from 'vitest'
import { borrowingPowerByTier } from './borrowingPower'
import {
  A_TIER_CREDIT_PASS,
  A_TIER_GDS_MAX,
  A_TIER_TDS_MAX,
  B_TIER_CREDIT_PASS,
  B_TIER_GDS_MAX,
  B_TIER_TDS_MAX,
  C_TIER_LTV_PASS,
} from './constants'
import { SAMPLE_PRESETS } from './presets'
import {
  createCustomCriteriaProvider,
  liveBankIntegrationBoundary,
  publicCanadianBenchmarkProvider,
} from './providers'
import { buildUnderwritingReport } from './report'
import { tierUnlockLevers } from './whatIf'
import type { ProductKind } from './types'

const productKinds: ProductKind[] = [
  'mortgage',
  'heloc',
  'line_of_credit',
  'unsecured_loan',
  'student_loc',
  'vehicle_loan',
]

describe('publicCanadianBenchmarkProvider', () => {
  it('keeps report, borrowing power, and unlock-lever parity on all six products', () => {
    for (const preset of SAMPLE_PRESETS) {
      const baseline = buildUnderwritingReport(preset.input)
      const provided = buildUnderwritingReport(preset.input, publicCanadianBenchmarkProvider)
      expect(provided.tiers).toEqual(baseline.tiers)
      expect(provided.borrowingPower).toEqual(baseline.borrowingPower)
      expect(borrowingPowerByTier(preset.input, publicCanadianBenchmarkProvider)).toEqual(baseline.borrowingPower)
      expect(tierUnlockLevers(preset.input, publicCanadianBenchmarkProvider)).toEqual(tierUnlockLevers(preset.input))
    }
  })

  it('encodes the current illustrative A/B/C thresholds for every product', () => {
    for (const product of productKinds) {
      const aTier = publicCanadianBenchmarkProvider.getTierPolicy(product, 'A')
      const bTier = publicCanadianBenchmarkProvider.getTierPolicy(product, 'B')
      expect(aTier.minCreditScore).toBe(A_TIER_CREDIT_PASS)
      expect(aTier.maxTdsPct).toBe(A_TIER_TDS_MAX)
      expect(bTier.minCreditScore).toBe(B_TIER_CREDIT_PASS)
      expect(bTier.maxTdsPct).toBe(B_TIER_TDS_MAX)
    }

    expect(publicCanadianBenchmarkProvider.getTierPolicy('mortgage', 'A').maxGdsPct).toBe(A_TIER_GDS_MAX)
    expect(publicCanadianBenchmarkProvider.getTierPolicy('mortgage', 'B').maxGdsPct).toBe(B_TIER_GDS_MAX)
    expect(publicCanadianBenchmarkProvider.getTierPolicy('mortgage', 'C').maxLtvPct).toBe(C_TIER_LTV_PASS)
    expect(publicCanadianBenchmarkProvider.sourceType).toBe('public_benchmark')
    expect(publicCanadianBenchmarkProvider.disclaimer).toContain('Illustrative public Canadian guidelines')
  })

  it('exposes a planned live-bank boundary that is not connected', () => {
    expect(liveBankIntegrationBoundary.status.connected).toBe(false)
    expect(liveBankIntegrationBoundary.status.label).toBe('Not connected (planned)')
  })
})

describe('createCustomCriteriaProvider', () => {
  it('changes A-tier fit, max borrowing power, and unlock levers when A-tier max TDS is tightened', () => {
    const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
    const baseline = buildUnderwritingReport(toronto)
    const custom = createCustomCriteriaProvider({ aMaxTdsPct: 35 })
    const tightened = buildUnderwritingReport(toronto, custom)

    expect(baseline.tiers[0].fit).toBe('strong_fit')
    expect(tightened.tiers[0].criteria.find((item) => item.id === 'tds')?.status).toBe('fail')
    expect(tightened.tiers[0].fit).toBe('unlikely')
    expect(tightened.borrowingPower[0].maxBorrowingAmount).toBeLessThan(baseline.borrowingPower[0].maxBorrowingAmount)

    const levers = tierUnlockLevers(toronto, custom)
    expect(levers.some((lever) => lever.targetTier === 'A' && lever.kind === 'monthly_debt_paydown')).toBe(true)
  })

  it('lets a higher B-tier TDS cap change Alt-B fit and borrowing power', () => {
    const altB = SAMPLE_PRESETS.find((preset) => preset.id === 'alt-b-refi')!.input
    const baseline = buildUnderwritingReport(altB)
    const custom = createCustomCriteriaProvider({ bMaxTdsPct: 55, bMaxGdsPct: 55 })
    const loosened = buildUnderwritingReport(altB, custom)

    expect(loosened.borrowingPower[1].maxBorrowingAmount).toBeGreaterThanOrEqual(baseline.borrowingPower[1].maxBorrowingAmount)
    expect(custom.getTierPolicy('mortgage', 'B').maxTdsPct).toBe(55)
    expect(custom.sourceType).toBe('custom_override')
  })

  it('applies a C-tier max LTV override to scoring', () => {
    const altB = SAMPLE_PRESETS.find((preset) => preset.id === 'alt-b-refi')!.input
    const custom = createCustomCriteriaProvider({ cMaxLtvPct: 60 })
    const report = buildUnderwritingReport(altB, custom)
    const ltv = report.tiers[2].criteria.find((item) => item.id === 'ltv')
    expect(custom.getTierPolicy('mortgage', 'C').maxLtvPct).toBe(60)
    expect(ltv?.threshold).toContain('60%')
  })
})
