import { TIER_PLAIN } from '../lib/plainLanguage'
import { TermTooltip } from './TermTooltip'
import { formatCad } from '../lib/underwriting/format'
import type { TierBorrowingPower } from '../lib/underwriting/types'

const CONSTRAINT_LABEL: Record<TierBorrowingPower['bindingConstraint'], string> = {
  gds: 'Housing share of income',
  tds: 'Total debt share of income',
  ltv: 'Loan size vs. home value',
  down_payment: 'Down payment',
  credit_score: 'Credit score',
  loan_cap: 'The program cap',
  pti: 'Payment compared with income',
  vehicle_age: 'Age of the vehicle',
  not_applicable: 'Not used here',
}

export function BorrowingPowerStrip({ powers }: { powers: TierBorrowingPower[] }) {
  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="font-serif text-lg">How much each lender type might allow</h2>
      <p className="mt-1 text-sm text-muted">
        These are guideline estimates, not a promise from a bank.
      </p>
      <div className="mt-4 grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {powers.map((power) => (
          <article key={power.tier} className="rounded-lg border border-line bg-white p-3">
            <p className="text-xs uppercase tracking-wide text-muted">
              <TermTooltip termId={power.tier === 'A' ? 'a_tier' : power.tier === 'B' ? 'b_tier' : 'c_tier'} />
            </p>
            <p className="text-sm font-medium">{TIER_PLAIN[power.tier].name}</p>
            {power.applicable ? (
              <>
                <p className="tabular mt-2 text-2xl">{formatCad(power.maxBorrowingAmount)}</p>
                <p className="text-xs text-muted">Max borrowing amount</p>
                {power.maxPurchasePrice !== null ? (
                  <p className="tabular mt-2 text-sm">Max price {formatCad(power.maxPurchasePrice)}</p>
                ) : null}
                <p className="mt-2 text-sm">
                  What limits it: <span className="font-medium">{CONSTRAINT_LABEL[power.bindingConstraint]}</span>
                </p>
                <p className="mt-1 text-xs text-muted">{power.reason}</p>
                {!power.eligible ? (
                  <p className="mt-2 text-xs text-amber">
                    Not a strong match for {TIER_PLAIN[power.tier].name.toLowerCase()} on these numbers.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">{power.reason}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
