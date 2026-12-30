import { plainLeverPhrase, TIER_PLAIN } from '../lib/plainLanguage'
import { TermCluster } from './TermTooltip'
import { formatCad, formatPercent } from '../lib/underwriting/format'
import type {
  FitStatus,
  TierUnlockLever,
  UnderwritingReport,
  WhatIfAdjustments,
} from '../lib/underwriting/types'

const FIT_LABEL: Record<FitStatus, string> = {
  strong_fit: 'Strong fit',
  borderline: 'Borderline',
  unlikely: 'Unlikely',
  not_applicable: 'N/A',
}

type WhatIfExplorerProps = {
  before: UnderwritingReport
  after: UnderwritingReport
  adjustments: WhatIfAdjustments
  levers: TierUnlockLever[]
  onChange: (adjustments: WhatIfAdjustments) => void
  onApplyLever: (lever: TierUnlockLever) => void
  onApplyToProfile: () => void
  onReset: () => void
}

function SliderField({
  id,
  label,
  value,
  max,
  step,
  onChange,
  format,
}: {
  id: string
  label: string
  value: number
  max: number
  step: number
  onChange: (value: number) => void
  format: (value: number) => string
}) {
  return (
    <label className="block" htmlFor={id}>
      <span className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular text-muted">{format(value)}</span>
      </span>
      <input
        id={id}
        className="w-full accent-forest"
        type="range"
        min={0}
        max={Math.max(max, 0)}
        step={step}
        value={Math.min(value, Math.max(max, 0))}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

export function WhatIfExplorer({
  before,
  after,
  adjustments,
  levers,
  onChange,
  onApplyLever,
  onApplyToProfile,
  onReset,
}: WhatIfExplorerProps) {
  const product = before.input.product
  const showDownPayment = product.product === 'mortgage' || product.product === 'vehicle_loan'
  const dirty =
    adjustments.monthlyDebtReduction > 0 ||
    adjustments.extraDownPayment > 0 ||
    adjustments.annualIncomeIncrease > 0 ||
    adjustments.creditScoreIncrease > 0

  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-serif text-lg">Test ways to improve your result</h2>
          <p className="mt-1 text-sm text-muted">
            Move the sliders to see what would change. Nothing is saved until you apply it to your numbers.
          </p>
          <TermCluster ids={['gds', 'tds', 'ltv', 'a_tier', 'cmhc', 'pst']} />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-md border border-line bg-white px-3 py-2 text-sm"
            onClick={onReset}
          >
            Reset
          </button>
          <button
            type="button"
            className="rounded-md bg-forest px-3 py-2 text-sm text-white disabled:opacity-50"
            onClick={onApplyToProfile}
            disabled={!dirty}
          >
            Apply to profile
          </button>
        </div>
      </div>

      {levers.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {levers.map((lever) => (
            <button
              key={`${lever.kind}-${lever.label}`}
              type="button"
              className="rounded-full border border-forest/30 bg-forest-soft px-3 py-2 text-left text-sm text-forest"
              onClick={() => onApplyLever(lever)}
              disabled={lever.amount <= 0}
            >
              {plainLeverPhrase(lever)}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">This profile already clears the highest applicable strong-fit tier.</p>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <SliderField
          id="whatif-debt"
          label="Pay down other monthly bills"
          value={adjustments.monthlyDebtReduction}
          max={before.input.borrower.monthlyOtherDebts}
          step={1}
          format={(value) => `${formatCad(value)}/mo`}
          onChange={(monthlyDebtReduction) => onChange({ ...adjustments, monthlyDebtReduction })}
        />
        {showDownPayment ? (
          <SliderField
            id="whatif-down"
            label={
              product.product === 'vehicle_loan'
                ? 'Add cash down or trade-in'
                : product.product === 'mortgage' && product.purpose === 'refinance'
                  ? 'Borrow less on the refinance'
                  : 'Add to your down payment'
            }
            value={adjustments.extraDownPayment}
            max={
              product.product === 'vehicle_loan'
                ? Math.max(0, product.vehiclePrice - product.downPaymentOrTradeIn)
                : product.product === 'mortgage' && product.purpose === 'purchase'
                  ? Math.max(0, before.input.property.propertyValue - product.downPayment)
                  : product.product === 'mortgage'
                    ? product.requestedAmount
                    : 0
            }
            step={1000}
            format={formatCad}
            onChange={(extraDownPayment) => onChange({ ...adjustments, extraDownPayment })}
          />
        ) : null}
        <SliderField
          id="whatif-income"
          label="Add yearly income"
          value={adjustments.annualIncomeIncrease}
          max={200_000}
          step={1}
          format={(value) => `${formatCad(value)}/yr`}
          onChange={(annualIncomeIncrease) => onChange({ ...adjustments, annualIncomeIncrease })}
        />
        <SliderField
          id="whatif-credit"
          label="Raise your credit score"
          value={adjustments.creditScoreIncrease}
          max={Math.max(0, 900 - before.input.borrower.creditScore)}
          step={1}
          format={(value) => `+${value} pts`}
          onChange={(creditScoreIncrease) => onChange({ ...adjustments, creditScoreIncrease })}
        />
      </div>

      <div className="mt-5 space-y-2 text-sm">
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 text-xs uppercase tracking-wide text-muted">
          <span>Measure</span>
          <span>Before</span>
          <span>After</span>
        </div>
        {[
          ['Housing share', formatPercent(before.ratios.gdsPercent), formatPercent(after.ratios.gdsPercent)],
          ['Total debt share', formatPercent(before.ratios.tdsPercent), formatPercent(after.ratios.tdsPercent)],
          [
            'Loan vs home value',
            before.equity.combinedLtvPercent === null ? '—' : formatPercent(before.equity.combinedLtvPercent),
            after.equity.combinedLtvPercent === null ? '—' : formatPercent(after.equity.combinedLtvPercent),
          ],
          [
            'Major-bank borrowing room',
            formatCad(before.borrowingPower[0]?.maxBorrowingAmount ?? 0),
            formatCad(after.borrowingPower[0]?.maxBorrowingAmount ?? 0),
          ],
          [
            'Insurance tax due at closing',
            formatCad(before.closingCosts.cmhcPstAmount),
            formatCad(after.closingCosts.cmhcPstAmount),
          ],
          [
            'Cash needed on closing day',
            formatCad(before.closingCosts.totalCashToClose),
            formatCad(after.closingCosts.totalCashToClose),
          ],
          ...before.tiers.map((tier, index) => [
            TIER_PLAIN[tier.tier].name,
            FIT_LABEL[tier.fit],
            FIT_LABEL[after.tiers[index].fit],
          ]),
        ].map(([label, beforeValue, afterValue]) => (
          <div
            key={label}
            className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 border-t border-line py-2"
          >
            <span>{label}</span>
            <span className="tabular">{beforeValue}</span>
            <span className="tabular">{afterValue}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
