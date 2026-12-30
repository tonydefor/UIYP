import { describe, expect, it } from 'vitest'
import { SAMPLE_PRESETS } from './presets'
import { buildUnderwritingReport } from './report'

describe('Sample presets', () => {
  it('builds a three-tier report for every preset', () => {
    expect(SAMPLE_PRESETS).toHaveLength(8)
    for (const preset of SAMPLE_PRESETS) {
      const report = buildUnderwritingReport(preset.input)
      expect(report.tiers).toHaveLength(3)
      expect(Number.isFinite(report.ratios.gdsPercent)).toBe(true)
      expect(Number.isFinite(report.ratios.tdsPercent)).toBe(true)
    }
  })
})
