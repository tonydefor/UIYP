import { formatCad } from '../lib/underwriting/format'
import type { TierBorrowingPower } from '../lib/underwriting/types'

const CONSTRAINT_LABEL: Record<TierBorrowingPower['bindingConstraint'], string> = {
  gds: 'GDS',
  tds: 'TDS',
  ltv: 'LTV',
  down_payment: 'Down payment',
  credit_score: 'Credit score',
  loan_cap: 'Loan cap',
  pti: 'Payment-to-income',
  vehicle_age: 'Vehicle age',
  not_applicable: 'Not applicable',
}

export function BorrowingPowerStrip({ powers }: { powers: TierBorrowingPower[] }) {
  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="font-serif text-lg">Max borrowing power</h2>
      <p className="mt-1 text-sm text-muted">
        Illustrative benchmark estimates for A, B, and C tiers. These are not lender approvals.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {powers.map((power) => (
          <article key={power.tier} className="rounded-lg border border-line bg-white p-3">
            <p className="text-xs uppercase tracking-wide text-muted">Tier {power.tier}</p>
            {power.applicable ? (
              <>
                <p className="tabular mt-2 text-2xl">{formatCad(power.maxBorrowingAmount)}</p>
                <p className="text-xs text-muted">Max borrowing amount</p>
                {power.maxPurchasePrice !== null ? (
                  <p className="tabular mt-2 text-sm">Max price {formatCad(power.maxPurchasePrice)}</p>
                ) : null}
                <p className="mt-2 text-sm">
                  Binding constraint: <span className="font-medium">{CONSTRAINT_LABEL[power.bindingConstraint]}</span>
                </p>
                <p className="mt-1 text-xs text-muted">{power.reason}</p>
                {!power.eligible ? (
                  <p className="mt-2 text-xs text-amber">
                    Not eligible for {power.tier === 'A' ? 'an' : 'a'} {power.tier}-tier strong fit on this file.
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
