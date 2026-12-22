import { cmhcPstLabel } from '../lib/underwriting/closingCosts'
import { TermTooltip } from './TermTooltip'
import { formatCad, formatCadExact, formatRate } from '../lib/underwriting/format'
import type { ClosingCostsReport, UnderwritingReport } from '../lib/underwriting/types'

function MoneyRow({ label, value, credit = false }: { label: import('react').ReactNode; value: number; credit?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm">
      <span className="text-muted">{label}</span>
      <span className="tabular">{credit ? `−${formatCadExact(value)}` : formatCadExact(value)}</span>
    </div>
  )
}

export function ClosingCostsPanel({ report }: { report: UnderwritingReport }) {
  const costs: ClosingCostsReport = report.closingCosts
  const product = report.input.product
  const purchase = product.product === 'mortgage' && product.purpose === 'purchase'
  const showToronto = report.input.closingCosts.province === 'ON' && report.input.closingCosts.isToronto
  const rebates = costs.landTransferTax.provincialRebate + costs.landTransferTax.municipalRebate

  if (!costs.applicable) {
    return (
      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg">Cash needed on closing day</h2>
        <p className="mt-3 text-sm text-muted">{costs.note}</p>
      </section>
    )
  }

  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="font-serif text-lg">Cash needed on closing day</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">Cash you need that day</p>
          <p className="tabular text-2xl">{formatCadExact(costs.totalCashToClose)}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted">Fees besides the down payment</p>
          <p className="tabular text-2xl">{formatCadExact(costs.totalClosingCosts)}</p>
        </div>
      </div>

      <div className="mt-4">
        {purchase ? <MoneyRow label="Down payment" value={costs.downPayment} /> : null}
        {purchase ? (
          <div className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm">
            <span className="text-muted">
              Provincial <TermTooltip termId="ltt">land transfer tax</TermTooltip>
            </span>
            <span className="tabular">{formatCadExact(costs.landTransferTax.provincialTax)}</span>
          </div>
        ) : null}
        {purchase && showToronto ? (
          <MoneyRow label="Toronto municipal land transfer tax" value={costs.landTransferTax.municipalTax} />
        ) : null}
        {purchase && rebates > 0 ? <MoneyRow label="First-time buyer rebates" value={rebates} credit /> : null}
        {purchase ? (
          <MoneyRow
            label={
              <>
                <TermTooltip termId="cmhc" /> <TermTooltip termId="pst" /> at closing ({formatRate(costs.cmhcPstRate)})
              </>
            }
            value={costs.cmhcPstAmount}
          />
        ) : null}
        <MoneyRow
          label={purchase ? 'Legal and title' : 'Legal, discharge, and appraisal'}
          value={costs.legalAndTitle}
        />
        {purchase || costs.appraisalAndInspection > 0 ? (
          <MoneyRow label="Appraisal and inspection" value={costs.appraisalAndInspection} />
        ) : null}
      </div>

      <p className="mt-3 text-sm text-muted">{costs.landTransferTax.note}</p>
      {purchase ? (
        <p className="mt-2 text-sm text-muted">
          {cmhcPstLabel(report.input.closingCosts.province)}. CMHC PST is paid in cash at closing and is not added to the
          mortgage principal.
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted">{costs.note}</p>
      )}
      <p className="mt-2 text-sm text-muted">
        Lender closing-cost liquid-funds benchmark: {formatCad(costs.lenderClosingCostBuffer15Pct)} (1.5% of property
        value). This is a reference check, not an added cash-to-close line.
      </p>
    </section>
  )
}
