import { formatCad, formatCadExact, formatPercent } from '../lib/underwriting/format'
import { exampleTierForFits, lendersForTier } from '../lib/underwriting/lenderDirectory'
import { productLabel } from '../lib/underwriting/scenarios'
import type { UnderwritingInput, UnderwritingReport } from '../lib/underwriting/types'
import { caseReady } from '../lib/caseReady'
import { qualifyingIncomeCopy } from '../lib/underwriting/qualifyingIncomeCopy'
import { TermTooltip } from './TermTooltip'

type UnderwriterOverviewProps = {
  input: UnderwritingInput
  report: UnderwritingReport
  sampleName: string | null
  onPrint: () => void
  onBack: () => void
}

function RatioCard({ label, value, termId }: { label: string; value: number | null; termId: 'gds' | 'tds' | 'ltv' }) {
  const shown = value !== null && Number.isFinite(value)
  const width = shown ? Math.min(100, Math.max(0, value)) : 0
  return (
    <div className="rounded-[16px] bg-[#eff6ff] p-4">
      <p className="text-[13px] font-semibold text-[#475569]">{label}</p>
      <p className="mt-1 text-[28px] font-bold tracking-[-0.02em] text-[#0f2d5c]">{shown ? formatPercent(value, 1) : 'Not ready'}</p>
      <div className="mt-2 h-[5px] overflow-hidden rounded-[3px] bg-[#cbd5e1]">
        <div className="h-[5px] rounded-[3px] bg-[#1d4ed8]" style={{ width: `${width}%` }} />
      </div>
      <p className="mt-2 text-[13px] font-semibold text-[#1d4ed8]">
        About this ratio <TermTooltip termId={termId} />
      </p>
    </div>
  )
}

export function UnderwriterOverview({ input, report, sampleName, onPrint, onBack }: UnderwriterOverviewProps) {
  const ready = caseReady(input)
  const tier = exampleTierForFits({
    A: report.tiers.find((item) => item.tier === 'A')?.fit ?? 'not_applicable',
    B: report.tiers.find((item) => item.tier === 'B')?.fit ?? 'not_applicable',
    C: report.tiers.find((item) => item.tier === 'C')?.fit ?? 'not_applicable',
  })
  const lenders = tier ? lendersForTier(tier).slice(0, 3) : []
  const rate = 'contractAnnualRate' in input.product ? input.product.contractAnnualRate : input.product.contractRate
  const income = qualifyingIncomeCopy(report)
  const summary = ready
    ? `${sampleName ?? productLabel(input.product)} · ${input.closingCosts.province}`
    : 'Enter income, credit score, and the loan amounts before this view can estimate a result.'

  return (
    <section className="space-y-[22px]" data-testid="underwriter-overview">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-[0.06em] text-[#1d4ed8]">PROFESSIONAL WORKSPACE</p>
          <h2 className="mt-1 text-[32px] font-bold leading-[37px] text-[#0f2d5c] sm:text-[40px] sm:leading-[46px]">Underwriter View</h2>
          <p className="mt-1 text-[15px] text-[#475569]">{summary}</p>
        </div>
        <button
          type="button"
          className="min-h-[44px] rounded-[10px] bg-[#1d4ed8] px-[18px] text-[13px] font-semibold text-white"
          onClick={onPrint}
        >
          View printable report
        </button>
      </div>

      {ready ? (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <RatioCard label="Housing debt ratio" value={report.ratios.gdsPercent} termId="gds" />
            <RatioCard label="Total debt ratio" value={report.ratios.tdsPercent} termId="tds" />
            <RatioCard label="Loan-to-value" value={report.equity.ltvPercent} termId="ltv" />
          </div>
          <div className="grid gap-[14px] lg:grid-cols-2">
            <section className="rounded-[16px] border border-[#cbd5e1] p-[18px]">
              <h3 className="text-[24px] font-semibold text-[#0f2d5c]">Lender options</h3>
              <p className="mt-1 text-[13px] text-[#475569]">Examples only. Not approvals or partnerships.</p>
              {lenders.length === 0 ? (
                <p className="mt-3 text-[13px] text-[#475569]">No example lenders are shown because no guideline tier is a close match yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#cbd5e1]">
                  {lenders.map((lender) => (
                    <li key={lender.id} className="flex items-center gap-2 py-2 text-[13px]">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[#f8fafc] px-1.5 text-[11px] font-bold text-[#0f2d5c]">
                        {lender.monogram}
                      </span>
                      <span>
                        <span className="block font-semibold text-[#0f2d5c]">{lender.name}</span>
                        <span className="text-[#475569]">Example only</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-[16px] border border-[#cbd5e1] p-[18px]">
              <h3 className="text-[24px] font-semibold text-[#0f2d5c]">What-if scenarios</h3>
              <p className="mt-1 text-[13px] text-[#475569]">Compare changes with the current file. The full what-if tools stay below.</p>
              <ul className="mt-3 divide-y divide-[#cbd5e1] text-[13px]">
                <li className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="block font-semibold text-[#0f2d5c]">Current estimate</span>
                    <span className="text-[#475569]">{formatCadExact(report.stressTest.contractMonthlyPayment)}/mo</span>
                  </span>
                  <span className="font-semibold text-[#1d4ed8]">{formatCad(report.stressTest.contractMonthlyPayment)}/mo</span>
                </li>
              </ul>
            </section>
          </div>
          <section className="rounded-[16px] bg-[#f8fafc] p-[18px]">
            <h3 className="text-[17px] font-semibold text-[#0f2d5c]">Case assumptions</h3>
            <p className="mt-2 text-[15px] text-[#1e293b]" data-testid="case-assumptions-income">
              {income.headline} · {formatCadExact(input.borrower.monthlyOtherDebts)} monthly debt · {(rate * 100).toFixed(2)}% example rate
              {input.product.product === 'mortgage' ? ` · ${input.product.amortizationYears}-year amortization` : ''}
            </p>
            {income.breakdown ? (
              <p className="mt-1 text-[13px] text-[#475569]">{income.breakdown}</p>
            ) : null}
            {income.bTierNote ? (
              <p className="mt-1 text-[13px] text-[#475569]">{income.bTierNote}</p>
            ) : null}
            <p className="mt-1 text-[13px] text-[#475569]">
              Illustrative estimate based on public Canadian guidelines, not a formal lender approval.
            </p>
          </section>
        </>
      ) : (
        <p className="rounded-[16px] bg-[#eff6ff] p-5 text-[15px] text-[#0f2d5c]" data-testid="underwriter-empty">
          No estimate yet. Add the missing amounts in the form, or return to Borrower View.
        </p>
      )}

      <button type="button" className="text-[13px] font-semibold text-[#1d4ed8]" onClick={onBack}>
        ← Back to borrower estimate
      </button>
    </section>
  )
}
