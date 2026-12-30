import { formatCad } from './format'
import type { UnderwritingReport } from './types'

export type QualifyingIncomeCopy = {
  annualUsedInRatios: number
  headline: string
  breakdown: string | null
  bTierNote: string | null
}

function sourceParts(report: UnderwritingReport): string[] {
  const breakdown = report.incomeBreakdown
  const parts: string[] = []
  if (breakdown.employmentStatus === 'self_employed' && breakdown.selfEmployed) {
    parts.push(`${formatCad(breakdown.selfEmployed.aTierVerifiedIncome)} self-employed`)
  } else if (breakdown.salariedPrimaryIncome > 0) {
    parts.push(`${formatCad(breakdown.salariedPrimaryIncome)} yours`)
  }
  if (breakdown.coBorrowerIncome > 0) {
    parts.push(`${formatCad(breakdown.coBorrowerIncome)} partner`)
  }
  if (breakdown.coSignerIncome > 0) {
    parts.push(`${formatCad(breakdown.coSignerIncome)} co-signer`)
  }
  const rentalAnnual = breakdown.rentalMonthlyIncomeAdd * 12
  if (rentalAnnual !== 0) {
    parts.push(`${formatCad(rentalAnnual)} rental`)
  }
  return parts
}

export function qualifyingIncomeCopy(report: UnderwritingReport): QualifyingIncomeCopy {
  const annualUsedInRatios = report.ratios.grossMonthlyIncome * 12
  const bTierAnnual = report.bTierRatios.grossMonthlyIncome * 12
  const parts = sourceParts(report)
  return {
    annualUsedInRatios,
    headline: `${formatCad(annualUsedInRatios)} qualifying income`,
    breakdown: parts.length > 1 ? parts.join(' + ') : null,
    bTierNote:
      Math.abs(bTierAnnual - annualUsedInRatios) >= 1
        ? `B-tier ratios use ${formatCad(bTierAnnual)}.`
        : null,
  }
}
