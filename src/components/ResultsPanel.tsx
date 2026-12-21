import type { ApprovalCondition } from '../lib/underwriting/approvalConditions'
import {
  formatCad,
  formatCadExact,
  formatPercent,
  formatRate,
} from '../lib/underwriting/format'
import { isConsumerProduct } from '../lib/underwriting/consumerCredit'
import type { CriterionStatus, FitStatus, UnderwritingReport } from '../lib/underwriting/types'
import { ApprovalConditionsCard } from './ApprovalConditionsCard'
import { BorrowingPowerStrip } from './BorrowingPowerStrip'
import { ClosingCostsPanel } from './ClosingCostsPanel'

const FIT_LABEL: Record<FitStatus, string> = {
  strong_fit: 'Strong fit',
  borderline: 'Borderline',
  unlikely: 'Unlikely',
  not_applicable: 'Not applicable',
}

const FIT_CLASS: Record<FitStatus, string> = {
  strong_fit: 'bg-forest-soft text-forest',
  borderline: 'bg-amber-soft text-amber',
  unlikely: 'bg-rose-soft text-rose',
  not_applicable: 'bg-paper text-muted',
}

const CRITERION_CLASS: Record<CriterionStatus, string> = {
  pass: 'text-forest',
  warn: 'text-amber',
  fail: 'text-rose',
  not_applicable: 'text-muted',
}

function RatioMeter({
  label,
  value,
  aMarker,
  bMarker,
}: {
  label: string
  value: number
  aMarker: number
  bMarker: number
}) {
  const scaleMax = 70
  const width = Number.isFinite(value) ? Math.min(100, (value / scaleMax) * 100) : 100
  const tone = !Number.isFinite(value) || value > bMarker ? 'bg-rose' : value > aMarker ? 'bg-amber' : 'bg-forest'

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        <span className="tabular text-sm">{formatPercent(value)}</span>
      </div>
      <div className="relative h-3 rounded-full bg-paper">
        <div className={`h-3 rounded-full ${tone}`} style={{ width: `${width}%` }} />
        <span
          className="absolute top-[-4px] h-5 w-px bg-forest"
          style={{ left: `${(aMarker / scaleMax) * 100}%` }}
          title={`A-tier ${aMarker}%`}
        />
        <span
          className="absolute top-[-4px] h-5 w-px bg-amber"
          style={{ left: `${(bMarker / scaleMax) * 100}%` }}
          title={`B-tier ${bMarker}%`}
        />
      </div>
      <p className="mt-1 text-xs text-muted">
        A-tier marker {aMarker}% · B-tier marker {bMarker}%
      </p>
    </div>
  )
}

export function ResultsPanel({
  report,
  conditions,
  checkedConditionIds,
  onToggleCondition,
  onCheckAllConditions,
  onResetConditions,
  aGdsMax = 39,
  bGdsMax = 50,
  aTdsMax = 44,
  bTdsMax = 50,
}: {
  report: UnderwritingReport
  conditions: readonly ApprovalCondition[]
  checkedConditionIds: readonly string[]
  onToggleCondition: (id: string) => void
  onCheckAllConditions: () => void
  onResetConditions: () => void
  aGdsMax?: number
  bGdsMax?: number
  aTdsMax?: number
  bTdsMax?: number
}) {
  const { ratios, equity, stressTest, tiers } = report
  const product = report.input.product

  return (
    <div className="space-y-6">
      {report.warnings.length > 0 ? (
        <div className="rounded-xl border border-amber/30 bg-amber-soft px-4 py-3 text-sm text-amber">
          {report.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}

      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg">Stress test and payments</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Contract rate</dt>
            <dd className="tabular text-lg">{formatRate(stressTest.contractAnnualRate)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">
              {isConsumerProduct(product) ? 'Qualifying rate' : 'OSFI qualifying rate'}
            </dt>
            <dd className="tabular text-lg">{formatRate(stressTest.qualifyingAnnualRate)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Contract monthly payment</dt>
            <dd className="tabular text-lg">{formatCadExact(stressTest.contractMonthlyPayment)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Qualifying monthly payment</dt>
            <dd className="tabular text-lg">{formatCadExact(stressTest.qualifyingMonthlyPayment)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-muted">
          {isConsumerProduct(product)
            ? product.product === 'student_loc'
              ? 'Student LOC qualifying payment is 3% of the requested limit. The contract payment shown is the in-school interest-only amount.'
              : 'Installment payments use monthly compounding: monthly rate = annual rate / 12.'
            : `Qualifying rate = max(5.25%, contract rate + 2.00%).${
                stressTest.floorApplied ? ' The 5.25% floor is binding on this file.' : ' Contract + 2.00% is above the floor.'
              }`}
          {product.product === 'heloc'
            ? ' HELOC contract payment is shown as interest-only. The qualifying payment is an illustrative 25-year amortization at the OSFI rate.'
            : null}
          {product.product === 'line_of_credit' && product.security === 'unsecured'
            ? ' Unsecured lines use the 3% of limit monthly payment rule for TDS.'
            : null}
          {product.product === 'line_of_credit' && product.security === 'secured'
            ? ' Secured lines use an illustrative 25-year amortization at the OSFI qualifying rate.'
            : null}
        </p>
        <p className="mt-2 text-sm text-muted">{report.employmentNote}</p>
      </section>

      <ApprovalConditionsCard
        conditions={conditions}
        checkedIds={checkedConditionIds}
        idPrefix="results"
        onToggle={onToggleCondition}
        onCheckAll={onCheckAllConditions}
        onReset={onResetConditions}
      />

      {report.consumerCredit ? (
        <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
          <h2 className="font-serif text-lg">
            {report.consumerCredit.product === 'student_loc'
              ? 'Student line of credit'
              : report.consumerCredit.product === 'vehicle_loan'
                ? 'Vehicle loan'
                : 'Unsecured personal loan'}
          </h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">Amount</dt>
              <dd className="tabular text-lg">{formatCad(report.consumerCredit.loanAmount)}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">
                {report.consumerCredit.product === 'student_loc' ? 'In-school interest-only payment' : 'Monthly payment'}
              </dt>
              <dd className="tabular text-lg">{formatCadExact(report.consumerCredit.contractMonthlyPayment)}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">TDS qualifying payment</dt>
              <dd className="tabular text-lg">{formatCadExact(report.consumerCredit.qualifyingMonthlyPayment)}</dd>
            </div>
            {report.consumerCredit.ptiPercent !== null ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Payment-to-income</dt>
                <dd className="tabular text-lg">{formatPercent(report.consumerCredit.ptiPercent)}</dd>
              </div>
            ) : null}
            {report.consumerCredit.vehicleLtvPercent !== null ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Vehicle LTV</dt>
                <dd className="tabular text-lg">{formatPercent(report.consumerCredit.vehicleLtvPercent)}</dd>
              </div>
            ) : null}
            {report.consumerCredit.programCap !== null ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Program cap</dt>
                <dd className="tabular text-lg">{formatCad(report.consumerCredit.programCap)}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">Effective credit score</dt>
              <dd className="tabular text-lg">{Math.round(report.consumerCredit.effectiveCreditScore)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-muted">{report.consumerCredit.note}</p>
          {report.consumerCredit.coSignerApplied ? (
            <p className="mt-2 text-sm text-muted">
              Co-signer income {formatCad(report.incomeBreakdown.coSignerIncome)} is included in qualifying income.
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg">Qualifying income</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {report.incomeBreakdown.selfEmployed ? (
            <>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">NOA base income</dt>
                <dd className="tabular">{formatCad(report.incomeBreakdown.selfEmployed.baseNoaIncome)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">
                  {report.incomeBreakdown.selfEmployed.decliningIncome ? 'Declining-income rule' : '2-year NOA average'}
                </dt>
                <dd className="tabular">
                  {report.incomeBreakdown.selfEmployed.decliningIncome ? 'Latest year' : 'Average'}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">CCA add-back</dt>
                <dd className="tabular">{formatCad(report.incomeBreakdown.selfEmployed.ccaAddBack)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">Business-use-of-home add-back</dt>
                <dd className="tabular">{formatCad(report.incomeBreakdown.selfEmployed.businessUseOfHomeAddBack)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">15% sole-prop gross-up</dt>
                <dd className="tabular">{formatCad(report.incomeBreakdown.selfEmployed.solePropGrossUp)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted">B-tier stated / BFS income</dt>
                <dd className="tabular">{formatCad(report.incomeBreakdown.selfEmployed.bTierStatedIncome)}</dd>
              </div>
            </>
          ) : (
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">Salaried primary income</dt>
              <dd className="tabular">{formatCad(report.incomeBreakdown.salariedPrimaryIncome)}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Co-borrower income</dt>
            <dd className="tabular">{formatCad(report.incomeBreakdown.coBorrowerIncome)}</dd>
          </div>
          {report.input.borrower.coSigner.enabled ? (
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">Co-signer income</dt>
              <dd className="tabular">{formatCad(report.incomeBreakdown.coSignerIncome)}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Rental income add / month</dt>
            <dd className="tabular">{formatCadExact(report.incomeBreakdown.rentalMonthlyIncomeAdd)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Rental TDS debt add / month</dt>
            <dd className="tabular">{formatCadExact(report.incomeBreakdown.rentalMonthlyDebtAdd)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">A-tier qualifying income</dt>
            <dd className="tabular font-medium">{formatCad(report.incomeBreakdown.aTierAnnualIncome)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">B-tier qualifying income</dt>
            <dd className="tabular font-medium">{formatCad(report.incomeBreakdown.bTierAnnualIncome)}</dd>
          </div>
        </dl>
        {report.rentalPortfolio.properties.length > 0 ? (
          <p className="mt-3 text-sm text-muted">
            Rental portfolio equity {formatCad(report.rentalPortfolio.totalEquity)} using{' '}
            {report.rentalPortfolio.method === 'add_back_50' ? '50% add-back' : '80% rental offset'}.
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg">GDS and TDS</h2>
        <div className="mt-4 space-y-4">
          <RatioMeter label="A-tier Gross Debt Service (GDS)" value={ratios.gdsPercent} aMarker={aGdsMax} bMarker={bGdsMax} />
          <RatioMeter label="A-tier Total Debt Service (TDS)" value={ratios.tdsPercent} aMarker={aTdsMax} bMarker={bTdsMax} />
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">A-tier gross monthly income</dt>
            <dd className="tabular">{formatCadExact(ratios.grossMonthlyIncome)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">B-tier gross monthly income</dt>
            <dd className="tabular">{formatCadExact(report.bTierRatios.grossMonthlyIncome)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">B-tier GDS / TDS</dt>
            <dd className="tabular">
              {formatPercent(report.bTierRatios.gdsPercent)} / {formatPercent(report.bTierRatios.tdsPercent)}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Monthly housing costs</dt>
            <dd className="tabular">{formatCadExact(ratios.monthlyHousingCosts)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Qualifying debt payments</dt>
            <dd className="tabular">{formatCadExact(ratios.monthlyQualifyingDebtPayments)}</dd>
          </div>
          {report.input.borrower.coSigner.enabled ? (
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">Co-signer monthly obligations</dt>
              <dd className="tabular">{formatCadExact(report.incomeBreakdown.coSignerMonthlyObligations)}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Effective credit score</dt>
            <dd className="tabular">{Math.round(report.incomeBreakdown.effectiveCreditScore)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Condo fees included (50%)</dt>
            <dd className="tabular">{formatCadExact(ratios.condoFeesIncluded)}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg">LTV and equity</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">LTV</dt>
            <dd className="tabular text-lg">{equity.ltvPercent === null ? '—' : formatPercent(equity.ltvPercent)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Combined LTV</dt>
            <dd className="tabular text-lg">
              {equity.combinedLtvPercent === null ? '—' : formatPercent(equity.combinedLtvPercent)}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Equity</dt>
            <dd className="tabular text-lg">
              {equity.equityAmount === null ? '—' : formatCad(equity.equityAmount)}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">CMHC premium</dt>
            <dd className="tabular text-lg">
              {equity.cmhcPremiumAmount > 0
                ? `${formatCadExact(equity.cmhcPremiumAmount)} (${formatRate(equity.cmhcPremiumRate)})`
                : 'None'}
            </dd>
          </div>
        </dl>
        {equity.minimumDownPayment !== null ? (
          <p className="mt-3 text-sm text-muted">
            Minimum down payment {formatCad(equity.minimumDownPayment)}.{' '}
            {equity.minimumDownPaymentMet ? 'This file meets that minimum.' : 'This file is below that minimum.'}
          </p>
        ) : null}
        {equity.availableHelocRoom !== null ? (
          <p className="mt-2 text-sm text-muted">
            Illustrative available HELOC room: {formatCad(equity.availableHelocRoom)}.
          </p>
        ) : null}
        {product.product === 'mortgage' && product.purpose === 'purchase' && equity.cmhcPremiumAmount > 0 ? (
          <p className="mt-2 text-sm text-muted">
            Insured principal used for payments: {formatCad(equity.insuredPrincipal)}.
          </p>
        ) : null}
      </section>

      <ClosingCostsPanel report={report} />

      <BorrowingPowerStrip powers={report.borrowingPower} />

      <section>
        <h2 className="mb-3 font-serif text-lg">A / B / C lender tiers</h2>
        <div className="grid gap-4 xl:grid-cols-3">
          {tiers.map((tier) => (
            <article key={tier.tier} className="rounded-xl border border-line bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">Tier {tier.tier}</p>
                  <h3 className="font-medium">{tier.name}</h3>
                </div>
                <span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${FIT_CLASS[tier.fit]}`}>
                  {FIT_LABEL[tier.fit]}
                </span>
              </div>
              <p className="tabular mt-3 text-2xl">{tier.score}</p>
              <p className="text-xs text-muted">Illustrative score out of 100</p>
              <ul className="mt-4 space-y-2">
                {tier.criteria.map((item) => (
                  <li key={item.id} className="border-t border-line pt-2 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span>{item.label}</span>
                      <span className={`font-medium capitalize ${CRITERION_CLASS[item.status]}`}>
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      Actual {item.actual} · Benchmark {item.threshold}
                    </p>
                    {item.detail ? <p className="mt-1 text-xs text-muted">{item.detail}</p> : null}
                  </li>
                ))}
              </ul>
              <ul className="mt-4 space-y-2 text-sm text-muted">
                {tier.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
