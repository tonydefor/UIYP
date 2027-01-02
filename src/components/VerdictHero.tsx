import { formatCad, formatCadExact, formatPercent } from '../lib/underwriting/format'
import { isConsumerProduct } from '../lib/underwriting/consumerCredit'
import { heroLevers, plainLeverPhrase, shareStatus, verdictCopy } from '../lib/plainLanguage'
import { exampleTierForFits } from '../lib/underwriting/lenderDirectory'
import { BENCHMARK_RULES_EFFECTIVE_DATE } from '../lib/underwriting/constants'
import { LenderBadgeRow } from './LenderBadges'
import type { TierUnlockLever, UnderwritingReport } from '../lib/underwriting/types'
import { useGlossary } from './glossary-context'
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
  value,
  limit,
}: {
  label: string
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
      <p className="mt-1 text-xs text-slate-600">{shareStatus(value, limit)}</p>
    </div>
  )
}

export function VerdictHero({ report, levers, housingLimit, debtLimit, onApplyLever }: VerdictHeroProps) {
  const { openGlossary } = useGlossary()
  const verdict = verdictCopy(report)
  const product = report.input.product
  const realEstate = product.product === 'mortgage' || product.product === 'heloc'
  const upfront = report.closingCosts.applicable ? formatCad(report.closingCosts.totalCashToClose) : 'Not needed up front'
  const paymentLabel = isConsumerProduct(product) && product.product === 'student_loc' ? 'Interest while in school' : 'Monthly payment'
  const visibleLevers = heroLevers(report, levers)
  const exampleTier = exampleTierForFits({
    A: report.tiers.find((tier) => tier.tier === 'A')?.fit ?? 'not_applicable',
    B: report.tiers.find((tier) => tier.tier === 'B')?.fit ?? 'not_applicable',
    C: report.tiers.find((tier) => tier.tier === 'C')?.fit ?? 'not_applicable',
  })

  return (
    <section id="verdict-hero" className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-800">Your result</p>
      <h2 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight text-blue-950 sm:text-4xl">{verdict.headline}</h2>
      <p className="mt-3 max-w-xl text-sm leading-6 text-slate-700">{verdict.support}</p>
      <p className="mt-2 text-sm text-slate-600" data-testid="rules-as-of-underwriter">Rules as of {BENCHMARK_RULES_EFFECTIVE_DATE}</p>
      {verdict.reasons.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {verdict.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}

      <dl className="mt-6 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-blue-50/40 px-3 py-3">
          <dt className="text-xs font-medium text-blue-800">{paymentLabel}</dt>
          <dd className="tabular mt-1 text-2xl font-bold text-blue-950">{formatCadExact(report.stressTest.contractMonthlyPayment)}</dd>
        </div>
        <div className="rounded-xl bg-blue-50/40 px-3 py-3">
          <dt className="text-xs font-medium text-blue-800">
            {verdict.headline === 'Not a fit yet' ? 'Income alone could support' : 'You could borrow'}
          </dt>
          <dd className="tabular mt-1 text-2xl font-bold text-blue-950">
            {formatCad(report.borrowingPower.find((item) => item.tier === 'A')?.maxBorrowingAmount ?? 0)}
          </dd>
        </div>
        <div className="rounded-xl bg-blue-50/40 px-3 py-3">
          <dt className="text-xs font-medium text-blue-800">{realEstate ? 'Cash up front' : 'Total debt share'}</dt>
          <dd className="tabular mt-1 text-2xl font-bold text-blue-950">
            {realEstate ? upfront : formatPercent(report.ratios.tdsPercent)}
          </dd>
        </div>
        <div className="rounded-xl bg-blue-50/40 px-3 py-3">
          <dt className="text-xs font-medium text-blue-800">Best match</dt>
          <dd className="mt-1 text-lg font-bold leading-snug text-blue-950">{verdict.bestMatch}</dd>
        </div>
      </dl>

      {exampleTier ? (
        <div className="mt-6">
          <h3 className="text-lg font-bold tracking-tight text-blue-950">Example Canadian lenders for your tier</h3>
          <LenderBadgeRow tier={exampleTier} />
        </div>
      ) : null}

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
        <ShareBar label="Housing share of income" value={report.ratios.gdsPercent} limit={housingLimit} />
        <ShareBar label="Total debt share of income" value={report.ratios.tdsPercent} limit={debtLimit} />
      </div>

      <div className="mt-6 border-t border-blue-100 pt-4">
        <h3 className="text-lg font-bold tracking-tight text-blue-950">References & guidelines</h3>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
          <li>
            <TermTooltip termId="stress_test" /> — banks check the higher of 5.25% or your rate plus 2 points.
          </li>
          <li>
            <TermTooltip termId="cmhc" /> — mortgage insurance when the loan is over 80% of the home, up to 95%.
          </li>
          <li>
            Major banks: <TermTooltip termId="gds" /> under 39%, <TermTooltip termId="tds" /> under 44%. Alternative and private lenders allow more.
          </li>
        </ul>
        <button
          type="button"
          className="mt-4 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          onClick={() => openGlossary()}
        >
          Open glossary
        </button>
      </div>
    </section>
  )
}
