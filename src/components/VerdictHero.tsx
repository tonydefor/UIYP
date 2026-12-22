import { formatCad, formatCadExact, formatPercent } from '../lib/underwriting/format'
import { isConsumerProduct } from '../lib/underwriting/consumerCredit'
import {
  debtShareNote,
  housingShareNote,
  heroLevers,
  plainLeverPhrase,
  shareStatus,
  verdictCopy,
} from '../lib/plainLanguage'
import type { TierUnlockLever, UnderwritingReport } from '../lib/underwriting/types'
import { TermTooltip } from './TermTooltip'

type VerdictHeroProps = {
  report: UnderwritingReport
  levers: TierUnlockLever[]
  housingLimit: number
  debtLimit: number
  onApplyLever: (lever: TierUnlockLever) => void
}

function ShareBar({
  label,
  note,
  value,
  limit,
}: {
  label: string
  note: string
  value: number
  limit: number
}) {
  const width = Number.isFinite(value) ? Math.min(100, (value / 70) * 100) : 100
  const tone = !Number.isFinite(value) || value > limit + 6 ? 'bg-rose' : value > limit ? 'bg-amber' : 'bg-forest'
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">
          {label}
          {label.startsWith('Housing share') ? (
            <span className="ml-1 font-normal">
              (<TermTooltip termId="gds" />)
            </span>
          ) : null}
          {label.startsWith('Total debt share') ? (
            <span className="ml-1 font-normal">
              (<TermTooltip termId="tds" />)
            </span>
          ) : null}
        </span>
        <span className="tabular text-sm">{formatPercent(value)}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-paper">
        <div className={`h-2.5 rounded-full ${tone}`} style={{ width: `${width}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">
        {shareStatus(value, limit)}. {note}
      </p>
    </div>
  )
}

export function VerdictHero({ report, levers, housingLimit, debtLimit, onApplyLever }: VerdictHeroProps) {
  const verdict = verdictCopy(report)
  const product = report.input.product
  const realEstate = product.product === 'mortgage' || product.product === 'heloc'
  const upfront = report.closingCosts.applicable ? formatCad(report.closingCosts.totalCashToClose) : 'Not needed up front'
  const paymentLabel = isConsumerProduct(product) && product.product === 'student_loc' ? 'Interest while in school' : 'Estimated monthly payment'
  const visibleLevers = heroLevers(report, levers)

  return (
    <section id="verdict-hero" className="rounded-xl border border-line bg-card p-4 shadow-sm sm:p-5">
      <p className="text-xs uppercase tracking-[0.16em] text-forest">Your result</p>
      <h2 className="mt-1 font-serif text-2xl leading-tight sm:text-3xl">{verdict.headline}</h2>
      <p className="mt-2 text-sm text-muted">{verdict.support}</p>

      <dl className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-paper px-3 py-3">
          <dt className="text-xs text-muted">{paymentLabel}</dt>
          <dd className="tabular mt-1 text-xl sm:text-2xl">{formatCadExact(report.stressTest.contractMonthlyPayment)}</dd>
        </div>
        <div className="rounded-lg bg-paper px-3 py-3">
          <dt className="text-xs text-muted">Max you could likely borrow</dt>
          <dd className="tabular mt-1 text-xl sm:text-2xl">
            {formatCad(report.borrowingPower.find((item) => item.tier === 'A')?.maxBorrowingAmount ?? 0)}
          </dd>
        </div>
        <div className="rounded-lg bg-paper px-3 py-3">
          <dt className="text-xs text-muted">{realEstate ? 'Cash needed up front' : 'Total debt share'}</dt>
          <dd className="tabular mt-1 text-xl sm:text-2xl">
            {realEstate ? upfront : formatPercent(report.ratios.tdsPercent)}
          </dd>
        </div>
        <div className="rounded-lg bg-paper px-3 py-3">
          <dt className="text-xs text-muted">Best lender match</dt>
          <dd className="mt-1 text-base font-medium leading-snug sm:text-lg">{verdict.bestMatch}</dd>
        </div>
      </dl>

      <div className="mt-5">
        <h3 className="text-sm font-medium">How to strengthen your result</h3>
        {visibleLevers.length > 0 ? (
          <div className="mt-2 flex flex-col gap-2">
            {visibleLevers.map((lever) => (
              <button
                key={`${lever.kind}-${lever.targetTier}`}
                type="button"
                className="rounded-full border border-forest/30 bg-forest-soft px-3 py-2 text-left text-sm text-forest"
                title={lever.detail}
                onClick={() => onApplyLever(lever)}
              >
                {plainLeverPhrase(lever)}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">Nothing obvious to change — this already looks as strong as these guidelines allow.</p>
        )}
      </div>

      <div className="mt-5 space-y-4">
        <ShareBar
          label="Housing share of income"
          note={housingShareNote(housingLimit)}
          value={report.ratios.gdsPercent}
          limit={housingLimit}
        />
        <ShareBar
          label="Total debt share of income"
          note={debtShareNote(debtLimit)}
          value={report.ratios.tdsPercent}
          limit={debtLimit}
        />
      </div>
    </section>
  )
}
