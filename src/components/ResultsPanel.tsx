import { criterionPlainLabel, fitPlainLabel, plainCriterionTitle, TIER_PLAIN } from '../lib/plainLanguage'
import {
  formatCad,
  formatCadExact,
  formatPercent,
  formatRate,
} from '../lib/underwriting/format'
import { isConsumerProduct } from '../lib/underwriting/consumerCredit'
import type { CriterionStatus, FitStatus, UnderwritingReport } from '../lib/underwriting/types'
import { glossaryIdsForLabel } from '../lib/underwriting/glossary'
import { BorrowingPowerStrip } from './BorrowingPowerStrip'
import { LenderBadgeRow } from './LenderBadges'
import { LENDER_AFFILIATION_NOTE } from '../lib/underwriting/lenderDirectory'
import { TermCluster, TermLabel, TermTooltip } from './TermTooltip'

const FIT_LABEL: Record<FitStatus, string> = {
  strong_fit: fitPlainLabel('strong_fit'),
  borderline: fitPlainLabel('borderline'),
  unlikely: fitPlainLabel('unlikely'),
  not_applicable: fitPlainLabel('not_applicable'),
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
  aGdsMax = 39,
  bGdsMax = 50,
  aTdsMax = 44,
  bTdsMax = 50,
}: {
  report: UnderwritingReport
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

      <details className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <summary className="cursor-pointer font-serif text-lg">See the underwriting math</summary>
        <TermCluster ids={['stress_test', 'osfi', 'gds', 'tds', 'ltv', 'equity', 'cmhc', 'heloc', 'noa', 'co_signer', 'stated_income']} />
        <h3 className="mt-4 font-medium">Safety-buffer test rate</h3>
        <p className="mt-1 text-sm text-muted">
          Canadian banks check if you could still afford payments if rates rose by 2%, or at least 5.25%.
        </p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">Contract rate</dt>
            <dd className="tabular text-lg">{formatRate(stressTest.contractAnnualRate)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">
              {isConsumerProduct(product) ? 'Rate used to test the payment' : 'Safety-buffer test rate'}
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
            : `The test rate is the higher of 5.25% and your rate plus 2%.${
                stressTest.floorApplied ? ' The 5.25% floor is the one being used.' : ' Your rate plus 2% is higher, so that is the test.'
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
        <h3 className="mt-6 font-medium">Income used in the estimate</h3>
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
        <h3 className="mt-6 font-medium">Housing share and total debt share</h3>
        <p className="mt-1 text-sm text-muted">
          Housing share is often called <TermTooltip termId="gds" />. Total debt share is often called <TermTooltip termId="tds" />.
        </p>
        <div className="mt-4 space-y-4">
          <RatioMeter label="Housing share for major banks" value={ratios.gdsPercent} aMarker={aGdsMax} bMarker={bGdsMax} />
          <RatioMeter label="Total debt share for major banks" value={ratios.tdsPercent} aMarker={aTdsMax} bMarker={bTdsMax} />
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
            <dt className="text-xs uppercase tracking-wide text-muted">
              <TermLabel label="B-tier GDS / TDS" />
            </dt>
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
        <h3 className="mt-6 font-medium">Loan size vs. home value</h3>
        <p className="mt-1 text-sm text-muted">Lenders call this LTV. It is the loan divided by the home's value.</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">
              <TermLabel label="LTV" />
            </dt>
            <dd className="tabular text-lg">{equity.ltvPercent === null ? '—' : formatPercent(equity.ltvPercent)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">
              <TermLabel label="Combined LTV" />
            </dt>
            <dd className="tabular text-lg">
              {equity.combinedLtvPercent === null ? '—' : formatPercent(equity.combinedLtvPercent)}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">
              <TermLabel label="Equity" />
            </dt>
            <dd className="tabular text-lg">
              {equity.equityAmount === null ? '—' : formatCad(equity.equityAmount)}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted">
              <TermTooltip termId="cmhc">CMHC premium</TermTooltip>
            </dt>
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

      </details>

      <BorrowingPowerStrip powers={report.borrowingPower} />

      <section>
        <h2 className="mb-3 font-serif text-lg">Who might say yes</h2>
        <p className="mb-4 text-xs leading-5 text-slate-600">{LENDER_AFFILIATION_NOTE}</p>
        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tiers.map((tier) => (
            <article key={tier.tier} className="flex h-full flex-col rounded-xl border border-line bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted">
                    <TermTooltip termId={tier.tier === 'A' ? 'a_tier' : tier.tier === 'B' ? 'b_tier' : 'c_tier'} />
                  </p>
                  <h3 className="font-medium">{TIER_PLAIN[tier.tier].name}</h3>
                  <p className="text-xs text-muted">{TIER_PLAIN[tier.tier].note}</p>
                </div>
                <span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${FIT_CLASS[tier.fit]}`}>
                  {FIT_LABEL[tier.fit]}
                </span>
              </div>
              <p className="tabular mt-3 text-2xl">{tier.score}</p>
              <p className="text-xs text-muted">A 0–100 guide for this estimate, not your credit score</p>
              <LenderBadgeRow tier={tier.tier} showNote={false} />
              <ul className="mt-4 space-y-2">
                {tier.criteria.map((item) => (
                  <li key={item.id} className="border-t border-line pt-2 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        {plainCriterionTitle(item.label)}
                        {plainCriterionTitle(item.label) !== item.label
                          ? glossaryIdsForLabel(item.label)
                              .slice(0, 2)
                              .map((id) => (
                                <span key={id} className="ml-1 text-xs font-normal text-muted">
                                  <TermTooltip termId={id} />
                                </span>
                              ))
                          : null}
                      </span>
                      <span className={`shrink-0 font-medium ${CRITERION_CLASS[item.status]}`}>
                        {criterionPlainLabel(item.status)}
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
