import type { ApprovalCondition } from '../lib/underwriting/approvalConditions'
import { BROKER_SUMMARY_DISCLAIMER, formatGeneratedAt, productLabel } from '../lib/underwriting/scenarios'
import { formatCad, formatCadExact, formatPercent, formatRate } from '../lib/underwriting/format'
import { formatPersonalDetailsLines } from '../lib/underwriting/personalDetails'
import { qualifyingIncomeCopy } from '../lib/underwriting/qualifyingIncomeCopy'
import { verdictCopy } from '../lib/plainLanguage'
import type { FitStatus, UnderwritingReport } from '../lib/underwriting/types'
import { BENCHMARK_RULES_EFFECTIVE_DATE } from '../lib/underwriting/constants'
import { ApprovalConditionsCard } from './ApprovalConditionsCard'
import { LenderBadgeRow, LenderLogoDisclaimer } from './LenderBadges'
import { TermLabel } from './TermTooltip'

const FIT_LABEL: Record<FitStatus, string> = {
  strong_fit: 'Strong fit',
  borderline: 'Borderline',
  unlikely: 'Unlikely',
  not_applicable: 'Not applicable',
}

const CONSTRAINT_LABEL: Record<string, string> = {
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

type BrokerReportProps = {
  name: string
  report: UnderwritingReport
  conditions: readonly ApprovalCondition[]
  checkedConditionIds: readonly string[]
  generatedAt: string
  visible: boolean
  copyState: 'idle' | 'copied' | 'failed'
  onToggleCondition: (id: string) => void
  onCheckAllConditions: () => void
  onResetConditions: () => void
  onPrint: () => void
  onCopy: () => void
  onExport: () => void
  onClose: () => void
  sampleData?: boolean
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line py-1.5 text-sm">
      <span className="text-muted">
        <TermLabel label={label} />
      </span>
      <span className="tabular text-right">{value}</span>
    </div>
  )
}

export function BrokerReport({
  name,
  report,
  conditions,
  checkedConditionIds,
  generatedAt,
  visible,
  copyState,
  onToggleCondition,
  onCheckAllConditions,
  onResetConditions,
  onPrint,
  onCopy,
  onExport,
  onClose,
  sampleData = false,
}: BrokerReportProps) {
  const { input } = report
  const income = qualifyingIncomeCopy(report)
  const ltv = report.equity.combinedLtvPercent ?? report.equity.ltvPercent
  const pti = report.consumerCredit?.ptiPercent ?? null

  return (
    <section
      className={`broker-report rounded-xl border border-line bg-card p-4 shadow-sm ${visible ? '' : 'broker-report-hidden'}`}
    >
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className="rounded-md bg-forest px-3 py-2 text-sm text-white" onClick={onPrint}>
          Print / Save PDF
        </button>
        <button type="button" className="rounded-md border border-line bg-white px-3 py-2 text-sm" onClick={onCopy}>
          {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Copy Summary'}
        </button>
        <button type="button" className="rounded-md border border-line bg-white px-3 py-2 text-sm" onClick={onExport}>
          Export JSON
        </button>
        <button type="button" className="rounded-md border border-line bg-white px-3 py-2 text-sm" onClick={onClose}>
          Close report
        </button>
      </div>

      <div className="broker-report-header flex items-center gap-3 border-b border-line pb-3">
        <img src="/ratio-icon.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0" />
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight text-blue-950">Ratio</h2>
          <p className="text-sm font-semibold text-blue-800">Your Underwriter in Your Pocket</p>
        </div>
      </div>
      <div className="mt-3">
        <p className="text-sm font-medium">Your borrowing estimate</p>
        {sampleData ? <p className="mt-2 text-sm font-semibold">Sample data</p> : null}
        <p className="mt-2 text-sm">Scenario: {name}</p>
        <p className="text-sm">Generated: {formatGeneratedAt(generatedAt)}</p>
        <p className="text-sm">Product: {productLabel(input.product)}</p>
        <p className="text-sm" data-testid="rules-as-of-report">Rules as of {BENCHMARK_RULES_EFFECTIVE_DATE}</p>
        <p className="mt-2 text-sm font-semibold">{verdictCopy(report).headline}</p>
        <p className="text-sm">{verdictCopy(report).support}</p>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section>
          <h3 className="font-serif text-lg">Borrower profile</h3>
          {formatPersonalDetailsLines(input.personal).map((line) => (
            <Row key={line.label} label={line.label} value={line.value} />
          ))}
          <Row label="Employment" value={input.borrower.employmentStatus === 'self_employed' ? 'Self-employed' : 'Salaried'} />
          <Row label="Primary credit score" value={String(Math.round(input.borrower.creditScore))} />
          <Row label="Effective credit score" value={String(Math.round(report.incomeBreakdown.effectiveCreditScore))} />
          <Row label="Monthly debt obligations" value={formatCadExact(input.borrower.monthlyOtherDebts)} />
          {report.debtPayout.items.length > 0 ? (
            <>
              <Row label="Debts being paid out" value={formatCadExact(report.debtPayout.totalPayoutBalance)} />
              <Row label="Debt share before payout" value={formatPercent(report.debtPayout.before.tdsPercent)} />
              <Row label="Debt share after payout" value={formatPercent(report.debtPayout.after.tdsPercent)} />
            </>
          ) : null}
          {report.collateral.applicable ? (
            <>
              <Row label="Collateral value" value={formatCad(report.collateral.totalValue)} />
              <Row label="Collateral liens still owing" value={formatCad(report.collateral.totalLiens)} />
              <Row label="Collateral net equity" value={formatCad(report.collateral.netEquity)} />
            </>
          ) : null}
          <Row label="Qualifying income used in the ratios" value={formatCad(income.annualUsedInRatios)} />
          {income.breakdown ? <Row label="Income sources" value={income.breakdown} /> : null}
          {income.bTierNote ? <Row label="B-tier qualifying income used in the ratios" value={formatCad(report.bTierRatios.grossMonthlyIncome * 12)} /> : null}
          <Row label="A-tier employment income" value={formatCad(report.incomeBreakdown.aTierAnnualIncome)} />
          <Row label="B-tier employment income" value={formatCad(report.incomeBreakdown.bTierAnnualIncome)} />
          {input.borrower.employmentStatus === 'salaried' ? (
            <Row label="Salaried primary income" value={formatCad(input.borrower.primaryGrossAnnualIncome)} />
          ) : report.incomeBreakdown.selfEmployed ? (
            <>
              <Row label="NOA year 1" value={formatCad(input.selfEmployed.noaYear1Net)} />
              <Row label="NOA year 2" value={formatCad(input.selfEmployed.noaYear2Net)} />
              <Row label="NOA base income" value={formatCad(report.incomeBreakdown.selfEmployed.baseNoaIncome)} />
              <Row label="CCA add-back" value={formatCad(report.incomeBreakdown.selfEmployed.ccaAddBack)} />
              <Row
                label="Business-use-of-home add-back"
                value={formatCad(report.incomeBreakdown.selfEmployed.businessUseOfHomeAddBack)}
              />
              <Row label="15% sole-prop gross-up" value={formatCad(report.incomeBreakdown.selfEmployed.solePropGrossUp)} />
              <Row label="B-tier stated income" value={formatCad(report.incomeBreakdown.selfEmployed.bTierStatedIncome)} />
            </>
          ) : null}
          <Row label="Co-borrower income" value={formatCad(input.borrower.coBorrowerGrossAnnualIncome)} />
          {input.borrower.coSigner.enabled ? (
            <>
              <Row label="Co-signer income" value={formatCad(input.borrower.coSigner.annualIncome)} />
              <Row label="Co-signer credit score" value={String(Math.round(input.borrower.coSigner.creditScore))} />
              <Row label="Co-signer monthly housing" value={formatCadExact(input.borrower.coSigner.monthlyHousingCost)} />
              <Row
                label="Co-signer monthly debts"
                value={formatCadExact(input.borrower.coSigner.monthlyDebtObligations)}
              />
            </>
          ) : (
            <Row label="Co-signer" value="None" />
          )}
          {input.rentalProperties.length > 0 ? (
            <>
              <Row
                label="Rental portfolio"
                value={`${input.rentalProperties.length} · ${
                  input.rentalIncomeMethod === 'add_back_50' ? '50% add-back' : '80% rental offset'
                }`}
              />
              <Row label="Rental income add / month" value={formatCadExact(report.incomeBreakdown.rentalMonthlyIncomeAdd)} />
              <Row label="Rental TDS debt add / month" value={formatCadExact(report.incomeBreakdown.rentalMonthlyDebtAdd)} />
            </>
          ) : null}
        </section>

        <section>
          <h3 className="font-serif text-lg">Product terms and ratios</h3>
          <Row label="Example rate" value={formatRate(report.stressTest.contractAnnualRate)} />
          <Row label="Qualifying rate" value={formatRate(report.stressTest.qualifyingAnnualRate)} />
          <Row label="Loan amount" value={formatCad(report.equity.loanAmount)} />
          <Row label="Monthly payment" value={formatCadExact(report.stressTest.contractMonthlyPayment)} />
          <Row label="GDS" value={formatPercent(report.ratios.gdsPercent)} />
          <Row label="TDS" value={formatPercent(report.ratios.tdsPercent)} />
          <Row label="LTV" value={ltv === null ? '—' : formatPercent(ltv)} />
          <Row label="PTI" value={pti === null ? '—' : formatPercent(pti)} />
          {report.closingCosts.applicable ? (
            <>
              <Row label="Closing costs" value={formatCadExact(report.closingCosts.totalClosingCosts)} />
              <Row label="Cash to close" value={formatCadExact(report.closingCosts.totalCashToClose)} />
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">{report.closingCosts.note}</p>
          )}
        </section>
      </div>

      <section className="mt-5">
        <h3 className="font-serif text-lg">A / B / C lender tier assessment</h3>
        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          {report.tiers.map((tier) => {
            const power = report.borrowingPower.find((item) => item.tier === tier.tier)
            return (
              <article key={tier.tier} className="rounded-lg border border-line p-3">
                <p className="text-xs uppercase tracking-wide text-muted">Tier {tier.tier}</p>
                <p className="mt-1 font-medium">
                  {FIT_LABEL[tier.fit]} · {tier.score}
                </p>
                {power?.applicable ? (
                  <p className="mt-1 text-sm">
                    Max borrowing {formatCad(power.maxBorrowingAmount)} · {CONSTRAINT_LABEL[power.bindingConstraint]}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-muted">{power?.reason ?? 'Not applicable'}</p>
                )}
                <ul className="mt-2 space-y-1 text-xs">
                  {tier.criteria.map((criterion) => (
                    <li key={criterion.id}>
                      {criterion.label}: {criterion.status} · {criterion.actual}
                    </li>
                  ))}
                </ul>
              </article>
            )
          })}
        </div>
      </section>

      <section className="mt-5">
        <h3 className="font-serif text-lg">Example lenders</h3>
        <div className="mt-3 grid gap-4 lg:grid-cols-3">
          {report.tiers.map((tier) => (
            <div key={tier.tier}>
              <p className="text-xs uppercase tracking-wide text-muted">Tier {tier.tier}</p>
              <LenderBadgeRow tier={tier.tier} showNote={false} />
            </div>
          ))}
        </div>
        <LenderLogoDisclaimer className="mt-3" />
      </section>

      <div className="mt-5">
        <ApprovalConditionsCard
          conditions={conditions}
          checkedIds={checkedConditionIds}
          idPrefix="report"
          onToggle={onToggleCondition}
          onCheckAll={onCheckAllConditions}
          onReset={onResetConditions}
        />
      </div>

      <p className="mt-5 border-t border-line pt-3 text-sm font-medium">{BROKER_SUMMARY_DISCLAIMER}</p>
    </section>
  )
}
