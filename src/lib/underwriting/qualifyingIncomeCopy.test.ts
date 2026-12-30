import { describe, expect, it } from 'vitest'
import { disabledCoSigner } from './coSigner'
import { SAMPLE_PRESETS } from './presets'
import { qualifyingIncomeCopy } from './qualifyingIncomeCopy'
import { buildUnderwritingReport } from './report'
import { formatBrokerSummaryText } from './scenarios'

const condo = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
const rental = SAMPLE_PRESETS.find((preset) => preset.id === 'self-employed-rental')!.input

describe('qualifying income copy', () => {
  it('uses partner income in the condo sample total and breaks the sources out', () => {
    const report = buildUnderwritingReport(condo)
    const copy = qualifyingIncomeCopy(report)

    expect(report.ratios.grossMonthlyIncome * 12).toBe(220_000)
    expect(copy.annualUsedInRatios).toBe(220_000)
    expect(copy.headline).toBe('$220,000 qualifying income')
    expect(copy.breakdown).toBe('$128,000 yours + $92,000 partner')
    expect(copy.bTierNote).toBeNull()

    const summary = formatBrokerSummaryText('Condo', condo, report, '2026-12-19T18:00:00.000Z')
    expect(summary).toContain('Qualifying income used in the ratios: $220,000')
    expect(summary).toContain('Income sources: $128,000 yours + $92,000 partner')
    expect(summary).not.toContain('Qualifying income used in the ratios: $128,000')
  })

  it('includes co-signer and rental income in the total the ratios use', () => {
    const withCoSigner = {
      ...condo,
      borrower: {
        ...condo.borrower,
        coSigner: disabledCoSigner({
          enabled: true,
          annualIncome: 40_000,
          creditScore: 760,
          monthlyHousingCost: 1_200,
          monthlyDebtObligations: 200,
        }),
      },
    }
    const coSigned = qualifyingIncomeCopy(buildUnderwritingReport(withCoSigner))
    expect(coSigned.annualUsedInRatios).toBe(260_000)
    expect(coSigned.breakdown).toContain('$40,000 co-signer')

    const rentalReport = buildUnderwritingReport(rental)
    const rentalCopy = qualifyingIncomeCopy(rentalReport)
    expect(rentalCopy.annualUsedInRatios).toBe(rentalReport.ratios.grossMonthlyIncome * 12)
    expect(rentalCopy.annualUsedInRatios).toBe(121_400)
    expect(rentalCopy.breakdown).toContain('self-employed')
    expect(rentalCopy.breakdown).toContain('rental')
    expect(rentalCopy.bTierNote).toContain('B-tier ratios use')
  })
})
