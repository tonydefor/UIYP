import { debtSchedule, markDebtPaidOut, withDebtSchedule } from '../lib/underwriting/debts'
import { formatCadExact, formatPercent } from '../lib/underwriting/format'
import type { PayoutFunding, UnderwritingInput, UnderwritingReport } from '../lib/underwriting/types'

type DebtPayoutPanelProps = {
  input: UnderwritingInput
  report: UnderwritingReport
  onChange: (input: UnderwritingInput) => void
}

export function DebtPayoutPanel({ input, report, onChange }: DebtPayoutPanelProps) {
  const debts = debtSchedule(input)
  const payout = report.debtPayout

  return (
    <section className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5" data-testid="debt-payout">
      <h3 className="text-xl font-bold tracking-tight text-blue-950">Debts being paid out</h3>
      <p className="mt-2 text-sm text-slate-600">
        Mark a debt if this loan or your own funds will pay it off. The credit score and late-payment history stay as they are.
      </p>
      <ul className="mt-4 space-y-3">
        {debts.map((debt) => (
          <li key={debt.id} className="rounded-xl border border-blue-100 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-blue-950">{debt.label}</p>
                <p className="text-sm text-slate-600">
                  {formatCadExact(debt.monthlyPayment)}/mo
                  {debt.balance === null ? ' · balance unknown' : ` · balance ${formatCadExact(debt.balance)}`}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={debt.paidOut}
                  onChange={(event) =>
                    onChange(markDebtPaidOut(withDebtSchedule(input, debts), debt.id, event.target.checked, debt.payoutFunding))
                  }
                />
                Being paid out
              </label>
            </div>
            {debt.paidOut ? (
              <label className="mt-2 block text-sm">
                Paid from
                <select
                  className="mt-1 w-full rounded-md border border-blue-100 px-3 py-2"
                  value={debt.payoutFunding ?? 'borrower_funds'}
                  onChange={(event) =>
                    onChange(
                      markDebtPaidOut(withDebtSchedule(input, debts), debt.id, true, event.target.value as PayoutFunding),
                    )
                  }
                >
                  <option value="loan_proceeds">This loan&apos;s proceeds</option>
                  <option value="borrower_funds">My own funds</option>
                </select>
              </label>
            ) : null}
            {debt.paidOut ? (
              <label className="mt-2 block text-sm">
                Balance to pay out
                <input
                  className="mt-1 w-full rounded-md border border-blue-100 px-3 py-2"
                  type="number"
                  min={0}
                  value={debt.balance ?? ''}
                  placeholder="Enter the balance"
                  onChange={(event) => {
                    const balance = event.target.value === '' ? null : Number(event.target.value)
                    onChange(
                      withDebtSchedule(
                        input,
                        debts.map((item) => (item.id === debt.id ? { ...item, balance } : item)),
                      ),
                    )
                  }}
                />
                {debt.balance === null ? (
                  <span className="mt-1 block text-sm text-slate-600">Enter the balance so the payout total can be calculated.</span>
                ) : null}
              </label>
            ) : null}
          </li>
        ))}
      </ul>
      {payout.items.length > 0 ? (
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Total payout</dt>
            <dd className="font-semibold text-blue-950">
              {payout.items.some((item) => item.balance === null) && payout.totalPayoutBalance === 0
                ? 'Balance unknown'
                : formatCadExact(payout.totalPayoutBalance)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Debt share before</dt>
            <dd className="font-semibold text-blue-950">{formatPercent(payout.before.tdsPercent)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Debt share after</dt>
            <dd className="font-semibold text-blue-950">{formatPercent(payout.after.tdsPercent)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Housing share after</dt>
            <dd className="font-semibold text-blue-950">{formatPercent(payout.after.gdsPercent)}</dd>
          </div>
        </dl>
      ) : null}
      {payout.proceedsShortfall > 0 ? (
        <p className="mt-3 text-sm text-rose-800">
          The requested loan is short by {formatCadExact(payout.proceedsShortfall)} for the debts paid from proceeds.
        </p>
      ) : null}
    </section>
  )
}
