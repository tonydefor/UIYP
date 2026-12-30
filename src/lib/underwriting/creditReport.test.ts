import { describe, expect, it } from 'vitest'
import {
  CREDIT_SAMPLE_DATA_LABEL,
  SAMPLE_CREDIT_REPORTS,
  applyCreditReportToProfile,
  parseCreditReportInput,
} from './creditReport'
import { SAMPLE_PRESETS } from './presets'
import {
  CREDIT_BUREAU_ADAPTERS,
  equifaxCanadaAdapter,
  transUnionCanadaAdapter,
} from './providers/creditBureau'
import { buildUnderwritingReport } from './report'

const toronto = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input

describe('CreditBureauAdapter', () => {
  it('exposes disconnected Equifax Canada and TransUnion Canada adapters', () => {
    expect(CREDIT_BUREAU_ADAPTERS).toHaveLength(2)
    expect(equifaxCanadaAdapter.status).toBe('not_connected')
    expect(transUnionCanadaAdapter.status).toBe('not_connected')
    expect(equifaxCanadaAdapter.requirementsSummary).toContain('PIPEDA')
    expect(transUnionCanadaAdapter.requirementsSummary).toContain('permissible purpose')
  })
})

describe('parseCreditReportInput', () => {
  it('parses the Equifax JSON sample with 18% utilization and a 3% estimated card payment', () => {
    const sample = SAMPLE_CREDIT_REPORTS.find((item) => item.id === 'equifax_prime')!
    expect(sample.label).toBe(CREDIT_SAMPLE_DATA_LABEL)
    const report = parseCreditReportInput(sample.rawText)
    expect(report.bureau).toBe('equifax_ca')
    expect(report.creditScore).toBe(742)
    expect(report.revolvingUtilizationPct).toBe(18)
    expect(report.derogatoryFlags).toEqual([])
    const estimated = report.tradelines.find((item) => item.lender === 'RBC Mastercard')
    expect(estimated?.paymentEstimated).toBe(true)
    expect(estimated?.monthlyPayment).toBe(27)
    expect(report.tradelines.find((item) => item.type === 'mortgage')?.selectedByDefault).toBe(false)
    expect(report.totalSelectedMonthlyDebt).toBe(466)
  })

  it('parses the TransUnion JSON sample with high utilization and a collection flag', () => {
    const report = parseCreditReportInput(SAMPLE_CREDIT_REPORTS[1].rawText)
    expect(report.bureau).toBe('transunion_ca')
    expect(report.creditScore).toBe(615)
    expect(report.revolvingUtilizationPct).toBe(68)
    expect(report.derogatoryFlags).toContain('Collection account reported')
    expect(report.derogatoryFlags).toContain('Revolving utilization above 50%')
    expect(report.tradelines.some((item) => item.type === 'student_loan')).toBe(true)
  })

  it('parses plain-text Equifax and TransUnion summaries', () => {
    const equifax = parseCreditReportInput(
      [
        'Equifax Canada',
        'Report date: 2026-03-01',
        'Credit score: 742',
        'TD Cash Back Visa | credit_card | balance 1800 | limit 10000 | payment 54 | current',
        'RBC Mastercard | credit_card | balance 900 | limit 5000 | current',
        'Toyota Financial | auto_loan | balance 14200 | payment 385 | current',
      ].join('\n'),
    )
    expect(equifax.bureau).toBe('equifax_ca')
    expect(equifax.creditScore).toBe(742)
    expect(equifax.revolvingUtilizationPct).toBe(18)
    expect(equifax.tradelines.find((item) => item.lender.startsWith('RBC'))?.monthlyPayment).toBe(27)

    const transunion = parseCreditReportInput(
      [
        'TransUnion Canada',
        'Credit score: 615',
        'Capital One Mastercard | credit_card | balance 4200 | limit 5000 | payment 126 | current',
        'Canadian Tire Mastercard | credit_card | balance 2600 | limit 5000 | late_30',
        'NSLSC student loan | student_loan | balance 18400 | payment 210 | current',
        'Past collection account reported',
        'History includes a 60+ late payment',
      ].join('\n'),
    )
    expect(transunion.bureau).toBe('transunion_ca')
    expect(transunion.creditScore).toBe(615)
    expect(transunion.revolvingUtilizationPct).toBe(68)
    expect(transunion.derogatoryFlags).toContain('Collection account reported')
    expect(transunion.derogatoryFlags).toContain('60+ day late payment reported')
    expect(transunion.tradelines.find((item) => item.lender.startsWith('Canadian Tire'))?.status).toBe('late_30')
  })

  it('warns on malformed input without throwing', () => {
    const empty = parseCreditReportInput('   ')
    expect(empty.warnings.length).toBeGreaterThan(0)
    expect(empty.tradelines).toEqual([])

    const brokenJson = parseCreditReportInput('{not json')
    expect(brokenJson.warnings[0]).toContain('could not be parsed')

    const noisy = parseCreditReportInput('Equifax Canada\nCredit score: 700\nthis line is not a tradeline\nVisa | credit_card | balance nope')
    expect(noisy.warnings.length).toBeGreaterThan(0)
  })
})

describe('applyCreditReportToProfile', () => {
  it('updates the primary borrower without mutating the base profile', () => {
    const report = parseCreditReportInput(SAMPLE_CREDIT_REPORTS[1].rawText)
    const selected = report.tradelines.filter((item) => item.type !== 'student_loan').map((item) => item.id)
    const next = applyCreditReportToProfile(toronto, report, selected, 'borrower')
    expect(toronto.borrower.creditScore).toBe(740)
    expect(toronto.borrower.monthlyOtherDebts).toBe(400)
    expect(next).not.toBe(toronto)
    expect(next.borrower.creditScore).toBe(615)
    expect(next.borrower.monthlyOtherDebts).toBe(204)
    expect(buildUnderwritingReport(next).tiers[0].fit).not.toBe(buildUnderwritingReport(toronto).tiers[0].fit)
  })

  it('enables the co-signer and writes co-signer score and debts', () => {
    const report = parseCreditReportInput(SAMPLE_CREDIT_REPORTS[0].rawText)
    const selected = report.tradelines.filter((item) => item.selectedByDefault).map((item) => item.id)
    const next = applyCreditReportToProfile(toronto, report, selected, 'co_signer')
    expect(toronto.borrower.coSigner.enabled).toBe(false)
    expect(next.borrower.creditScore).toBe(740)
    expect(next.borrower.monthlyOtherDebts).toBe(400)
    expect(next.borrower.coSigner.enabled).toBe(true)
    expect(next.borrower.coSigner.creditScore).toBe(742)
    expect(next.borrower.coSigner.monthlyDebtObligations).toBe(466)
  })
})
