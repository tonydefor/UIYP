import {
  comparisonCashToCloseLabel,
  comparisonPercentLabel,
  formatSignedCad,
  formatSignedCadExact,
  formatSignedPercent,
  formatSignedRate,
} from '../lib/underwriting/scenarios'
import { formatCad, formatCadExact, formatPercent, formatRate } from '../lib/underwriting/format'
import type { FitStatus } from '../lib/underwriting/types'
import type { ScenarioComparison as ScenarioComparisonModel, ScenarioComparisonEntry } from '../lib/underwriting/scenarios'
import { TermLabel } from './TermTooltip'

const FIT_LABEL: Record<FitStatus, string> = {
  strong_fit: 'Strong fit',
  borderline: 'Borderline',
  unlikely: 'Unlikely',
  not_applicable: 'N/A',
}

type DeltaTone = 'higher-better' | 'lower-better' | 'neutral'

function deltaClass(value: number | null, tone: DeltaTone): string {
  if (value === null || Math.abs(value) < 1e-9 || tone === 'neutral') {
    return 'text-muted'
  }
  const improved = tone === 'higher-better' ? value > 0 : value < 0
  return improved ? 'text-forest' : 'text-rose'
}

function Delta({
  value,
  format,
  tone,
}: {
  value: number | null
  format: (value: number) => string
  tone: DeltaTone
}) {
  if (value === null) {
    return null
  }
  return <p className={`text-xs ${deltaClass(value, tone)}`}>{format(value)}</p>
}

function MetricCell({
  entry,
  value,
  delta,
  formatDelta,
  tone,
}: {
  entry: ScenarioComparisonEntry
  value: string
  delta: number | null
  formatDelta: (value: number) => string
  tone: DeltaTone
}) {
  return (
    <td className="min-w-40 border-t border-line px-3 py-2 align-top">
      <p className="tabular text-sm">{value}</p>
      {entry.isBaseline ? <p className="text-xs text-muted">Baseline</p> : <Delta value={delta} format={formatDelta} tone={tone} />}
    </td>
  )
}

export function ScenarioComparison({ comparison }: { comparison: ScenarioComparisonModel }) {
  if (comparison.entries.length < 2) {
    return (
      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg">Side-by-side comparison</h2>
        <p className="mt-2 text-sm text-muted">Save at least one version, then compare it with what is on screen now.</p>
      </section>
    )
  }

  const rows: {
    label: string
    render: (entry: ScenarioComparisonEntry) => { value: string; delta: number | null; format: (value: number) => string; tone: DeltaTone }
  }[] = [
    {
      label: 'Product',
      render: (entry) => ({
        value: entry.metrics.productLabel,
        delta: null,
        format: String,
        tone: 'neutral',
      }),
    },
    {
      label: 'A-tier qualifying income',
      render: (entry) => ({
        value: `${formatCad(entry.metrics.aTierAnnualIncome)}${entry.metrics.coSignerEnabled ? ' · co-signer' : ''}`,
        delta: entry.deltas?.aTierAnnualIncome ?? null,
        format: formatSignedCad,
        tone: 'higher-better',
      }),
    },
    {
      label: 'B-tier qualifying income',
      render: (entry) => ({
        value: `${formatCad(entry.metrics.bTierAnnualIncome)}${entry.metrics.coSignerEnabled ? ' · co-signer' : ''}`,
        delta: entry.deltas?.bTierAnnualIncome ?? null,
        format: formatSignedCad,
        tone: 'higher-better',
      }),
    },
    {
      label: 'Contract rate',
      render: (entry) => ({
        value: formatRate(entry.metrics.contractRate),
        delta: entry.deltas?.contractRate ?? null,
        format: formatSignedRate,
        tone: 'lower-better',
      }),
    },
    {
      label: 'Qualifying rate',
      render: (entry) => ({
        value: formatRate(entry.metrics.qualifyingRate),
        delta: entry.deltas?.qualifyingRate ?? null,
        format: formatSignedRate,
        tone: 'lower-better',
      }),
    },
    {
      label: 'Monthly payment',
      render: (entry) => ({
        value: formatCadExact(entry.metrics.monthlyPayment),
        delta: entry.deltas?.monthlyPayment ?? null,
        format: formatSignedCadExact,
        tone: 'lower-better',
      }),
    },
    {
      label: 'GDS',
      render: (entry) => ({
        value: formatPercent(entry.metrics.gdsPercent),
        delta: entry.deltas?.gdsPercent ?? null,
        format: formatSignedPercent,
        tone: 'lower-better',
      }),
    },
    {
      label: 'TDS',
      render: (entry) => ({
        value: formatPercent(entry.metrics.tdsPercent),
        delta: entry.deltas?.tdsPercent ?? null,
        format: formatSignedPercent,
        tone: 'lower-better',
      }),
    },
    {
      label: 'LTV',
      render: (entry) => ({
        value: comparisonPercentLabel(entry.metrics.ltvPercent),
        delta: entry.deltas?.ltvPercent ?? null,
        format: formatSignedPercent,
        tone: 'lower-better',
      }),
    },
    {
      label: 'PTI',
      render: (entry) => ({
        value: comparisonPercentLabel(entry.metrics.ptiPercent),
        delta: entry.deltas?.ptiPercent ?? null,
        format: formatSignedPercent,
        tone: 'lower-better',
      }),
    },
    ...(['A', 'B', 'C'] as const).map((tier) => ({
      label: `${tier}-tier fit and score`,
      render: (entry: ScenarioComparisonEntry) => {
        const snapshot = entry.metrics.tiers.find((item) => item.tier === tier)
        return {
          value: `${FIT_LABEL[snapshot?.fit ?? 'not_applicable']} · ${snapshot?.score ?? 0}`,
          delta: entry.deltas?.tierScores[tier] ?? null,
          format: (value: number) => `${value > 0 ? '+' : ''}${Math.round(value)} pts`,
          tone: 'higher-better' as const,
        }
      },
    })),
    ...(['A', 'B', 'C'] as const).map((tier) => ({
      label: `${tier}-tier max borrowing power`,
      render: (entry: ScenarioComparisonEntry) => {
        const snapshot = entry.metrics.tiers.find((item) => item.tier === tier)
        return {
          value: snapshot?.maxBorrowingAmount === null || snapshot?.maxBorrowingAmount === undefined
            ? '—'
            : formatCad(snapshot.maxBorrowingAmount),
          delta: entry.deltas?.maxBorrowing[tier] ?? null,
          format: formatSignedCad,
          tone: 'higher-better' as const,
        }
      },
    })),
    {
      label: 'Cash to close',
      render: (entry) => ({
        value: comparisonCashToCloseLabel(entry.metrics.cashToClose),
        delta: entry.deltas?.cashToClose ?? null,
        format: formatSignedCadExact,
        tone: 'lower-better',
      }),
    },
  ]

  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="font-serif text-lg">Side-by-side comparison</h2>
      <p className="mt-1 text-sm text-muted">
        The first column is the starting point. The other columns show what changed.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full border-collapse text-left">
          <thead>
            <tr>
              <th className="px-3 py-2 text-xs uppercase tracking-wide text-muted">Metric</th>
              {comparison.entries.map((entry, index) => (
                <th key={entry.id} className="min-w-40 px-3 py-2 text-sm font-medium">
                  {index + 1}. {entry.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th className="border-t border-line px-3 py-2 text-sm font-medium text-muted">
                  <TermLabel label={row.label} />
                </th>
                {comparison.entries.map((entry) => {
                  const cell = row.render(entry)
                  return (
                    <MetricCell
                      key={`${entry.id}-${row.label}`}
                      entry={entry}
                      value={cell.value}
                      delta={cell.delta}
                      formatDelta={cell.format}
                      tone={cell.tone}
                    />
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
