import { useMemo, useState } from 'react'
import {
  computeAmortizationMatrix,
  computeRenewalShock,
  defaultRateTermConfigs,
} from '../lib/underwriting/amortizationMatrix'
import { formatCadExact, formatPercent, formatRate } from '../lib/underwriting/format'
import type { RateTermId, RateTermOverrides } from '../lib/underwriting/amortizationMatrix'
import type { UnderwritingInput } from '../lib/underwriting/types'
import { NumberField } from './fields'
import { TermCluster, TermLabel } from './TermTooltip'

type AmortizationMatrixProps = {
  input: UnderwritingInput
}

function ratePercent(decimalRate: number): number {
  return Math.round(decimalRate * 10_000) / 100
}

function fromPercent(percent: number): number {
  return percent / 100
}

function signedCad(amount: number): string {
  const formatted = formatCadExact(Math.abs(amount))
  if (Math.abs(amount) < 0.005) {
    return formatCadExact(0)
  }
  return amount > 0 ? `+${formatted}/mo` : `-${formatted}/mo`
}

function signedPercent(value: number): string {
  if (!Number.isFinite(value) || Math.abs(value) < 0.005) {
    return formatPercent(0)
  }
  return `${value > 0 ? '+' : '-'}${formatPercent(Math.abs(value))}`
}

export function AmortizationMatrix({ input }: AmortizationMatrixProps) {
  const contractRate = input.product.product === 'mortgage' ? input.product.contractAnnualRate : 0
  const [overrides, setOverrides] = useState<RateTermOverrides>({})
  const [selectedId, setSelectedId] = useState('fixed_5yr_25')
  const [customRenewalPercent, setCustomRenewalPercent] = useState<number | null>(null)

  const configs = useMemo(() => defaultRateTermConfigs(contractRate, overrides), [contractRate, overrides])
  const rows = useMemo(() => computeAmortizationMatrix(input, overrides), [input, overrides])
  const selected = rows.find((row) => row.id === selectedId) ?? rows.find((row) => row.id === 'fixed_5yr_25') ?? rows[0]
  const sliderPercent = customRenewalPercent ?? ratePercent(selected?.config.annualRate ?? contractRate)
  const shock = selected
    ? computeRenewalShock(selected, input, undefined, fromPercent(sliderPercent))
    : null

  if (input.product.product !== 'mortgage' || rows.length === 0 || !selected || !shock) {
    return null
  }

  function updateRate(id: RateTermId, percent: number) {
    setOverrides((current) => ({ ...current, [id]: fromPercent(percent) }))
  }

  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-serif text-lg">Compare payment options and future renewals</h2>
          <TermCluster ids={['amortization', 'stress_test', 'gds', 'tds', 'cmhc']} />
          <p className="mt-1 text-sm text-muted">
            See how the payment changes if you take longer to pay the mortgage off, or if the rate is higher when it renews.
            These are examples, not bank quotes.
          </p>
        </div>
        <button
          type="button"
          className="text-sm text-forest"
          onClick={() => {
            setOverrides({})
            setCustomRenewalPercent(null)
          }}
        >
          Reset spreads
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {configs.map((config) => (
          <NumberField
            key={config.id}
            id={`rate-${config.id}`}
            label={config.label}
            suffix="%"
            step={0.01}
            value={ratePercent(config.annualRate)}
            onChange={(percent) => updateRate(config.id, percent)}
            hint={
              config.id === 'fixed_5yr'
                ? 'Defaults to the current contract rate.'
                : config.id === 'fixed_3yr'
                  ? 'Default spread: contract rate + 0.15%.'
                  : 'Default spread: contract rate + 0.35%. Monthly compounding.'
            }
          />
        ))}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2">Term</th>
              <th className="px-3 py-2">
                <TermLabel label="Amortization" />
              </th>
              <th className="px-3 py-2">Monthly payment</th>
              <th className="px-3 py-2">
                <TermLabel label="Stress GDS / TDS" />
              </th>
              <th className="px-3 py-2">Principal paid</th>
              <th className="px-3 py-2">Interest over term</th>
              <th className="px-3 py-2">Balance at renewal</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const selectedRow = row.id === selected.id
              return (
                <tr
                  key={row.id}
                  tabIndex={0}
                  aria-selected={selectedRow}
                  className={`cursor-pointer border-t border-line ${selectedRow ? 'bg-forest-soft' : 'bg-white'}`}
                  onClick={() => {
                    setSelectedId(row.id)
                    setCustomRenewalPercent(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedId(row.id)
                      setCustomRenewalPercent(null)
                    }
                  }}
                >
                  <td className="px-3 py-2">
                    <p className="font-medium">{row.config.label}</p>
                    <p className="text-xs text-muted">
                      {formatRate(row.config.annualRate)} · {row.config.rateType === 'fixed' ? 'semi-annual' : 'monthly'}
                    </p>
                    {row.cmhc30YrSurchargeApplied ? (
                      <p className="mt-1 text-xs text-amber">+0.20% CMHC</p>
                    ) : null}
                  </td>
                  <td className="tabular px-3 py-2">{row.amortizationYears} yr</td>
                  <td className="tabular px-3 py-2">{formatCadExact(row.monthlyPayment)}</td>
                  <td className="tabular px-3 py-2">
                    {formatPercent(row.gdsPct)} / {formatPercent(row.tdsPct)}
                  </td>
                  <td className="tabular px-3 py-2">{formatCadExact(row.principalPaidOverTerm)}</td>
                  <td className="tabular px-3 py-2">{formatCadExact(row.interestPaidOverTerm)}</td>
                  <td className="tabular px-3 py-2">{formatCadExact(row.balanceAtRenewal)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {selected.cmhc30YrSurchargeNote ? (
        <p className="mt-3 text-sm text-muted">{selected.cmhc30YrSurchargeNote}</p>
      ) : null}

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="font-serif text-lg">What the payment could become at renewal</h3>
        <p className="mt-1 text-sm text-muted">
          {selected.config.label} · {selected.amortizationYears}-year amortization. Balance at renewal{' '}
          {formatCadExact(shock.balanceAtRenewal)}. Remaining amortization {shock.remainingAmortizationYears} years.
        </p>

        <label className="mt-4 block" htmlFor="custom-renewal-rate">
          <span className="mb-1 flex items-baseline justify-between gap-3 text-sm font-medium">
            <span>Custom renewal rate</span>
            <span className="tabular">{sliderPercent.toFixed(2)}%</span>
          </span>
          <input
            id="custom-renewal-rate"
            className="w-full accent-forest"
            type="range"
            min={0.5}
            max={12}
            step={0.01}
            value={sliderPercent}
            onChange={(event) => setCustomRenewalPercent(Number(event.target.value))}
          />
        </label>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-muted">
                <th className="px-3 py-2">Shift</th>
                <th className="px-3 py-2">Renewal rate</th>
                <th className="px-3 py-2">New payment</th>
                <th className="px-3 py-2">Monthly delta</th>
                <th className="px-3 py-2">% change</th>
                <th className="px-3 py-2">
                  <TermLabel label="Projected TDS" />
                </th>
              </tr>
            </thead>
            <tbody>
              {shock.rows.map((row) => (
                <tr key={`${row.custom ? 'custom' : row.rateDeltaPct}`} className="border-t border-line">
                  <td className="px-3 py-2">
                    {row.custom ? 'Custom' : `${row.rateDeltaPct > 0 ? '+' : ''}${row.rateDeltaPct.toFixed(1)}%`}
                  </td>
                  <td className="tabular px-3 py-2">{formatRate(row.renewalRate)}</td>
                  <td className="tabular px-3 py-2">{formatCadExact(row.renewalMonthlyPayment)}</td>
                  <td className="tabular px-3 py-2">{signedCad(row.monthlyPaymentDelta)}</td>
                  <td className="tabular px-3 py-2">{signedPercent(row.percentChange)}</td>
                  <td className="tabular px-3 py-2">{formatPercent(row.projectedTdsPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
