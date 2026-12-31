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
    <section className="rounded-[16px] border border-[#cbd5e1] bg-white p-5" data-testid="debt-payout">
      <ul className="divide-y divide-[#cbd5e1]">
        {debts.length === 0 ? (
          <li className="py-3 text-[15px] text-[#475569]">No monthly debts are listed yet. You can add them from Your details or a credit report.</li>
        ) : null}
        {debts.map((debt) => (
          <li key={debt.id} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[17px] font-semibold text-[#0f2d5c]">{debt.label}</p>
                <p className="mt-1 text-[13px] text-[#475569]">
                  {debt.balance === null ? 'Balance not entered' : `Balance ${formatCadExact(debt.balance)}`}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-[15px] font-semibold text-[#0f2d5c]">{debt.paymentUnread ? 'Payment not found' : `${formatCadExact(debt.monthlyPayment)}/mo`}</p>
                <label className="flex min-h-[44px] items-center gap-2 text-[13px] font-semibold text-[#0f2d5c]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded-[5px] accent-[#1d4ed8]"
                    checked={debt.paidOut}
                    onChange={(event) =>
                      onChange(markDebtPaidOut(withDebtSchedule(input, debts), debt.id, event.target.checked, debt.payoutFunding))
                    }
                  />
                  Being paid out
                </label>
              </div>
            </div>
            {debt.paymentUnread ? (
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-[7px] text-[13px] font-semibold text-[#0f2d5c]">
                  Monthly payment
                  <input
                    className="min-h-[46px] rounded-[9px] border border-[#475569] bg-white px-3 text-[15px] font-normal text-[#1e293b]"
                    type="number"
                    min={0}
                    aria-label={`Payment for ${debt.label}`}
                    onChange={(event) => {
                      const monthlyPayment = Number(event.target.value)
                      onChange(withDebtSchedule(input, debts.map((item) => (item.id === debt.id ? { ...item, monthlyPayment, paymentUnread: false } : item))))
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="min-h-[44px] text-[13px] font-semibold text-[#1d4ed8]"
                  onClick={() => onChange(withDebtSchedule(input, debts.map((item) => (item.id === debt.id ? { ...item, monthlyPayment: 0, paymentUnread: false } : item))))}
                >
                  No payment
                </button>
              </div>
            ) : null}
            {debt.paidOut ? (
              <label className="mt-3 flex flex-col gap-[7px] text-[13px] font-semibold text-[#0f2d5c]">
                Paid from
                <select
                  className="min-h-[46px] w-full rounded-[9px] border border-[#475569] bg-white px-3 text-[15px] font-normal text-[#1e293b]"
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
              <label className="mt-3 flex flex-col gap-[7px] text-[13px] font-semibold text-[#0f2d5c]">
                Balance to pay out
                <input
                  className="min-h-[46px] w-full rounded-[9px] border border-[#475569] bg-white px-3 text-[15px] font-normal text-[#1e293b]"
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
                  <span className="font-normal text-[#475569]">Enter the balance so the payout total can be calculated.</span>
                ) : null}
              </label>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-[16px] bg-[#eff6ff] p-5" data-testid="debt-payment-totals">
        <p className="text-[13px] font-semibold text-[#0f2d5c]">Total monthly payments</p>
        <dl className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-[13px] text-[#475569]">Before</dt>
            <dd className="text-[28px] font-bold tracking-[-0.02em] text-[#0f2d5c]">{formatCadExact(payout.before.monthlyOtherDebts)}</dd>
            <p className="text-[13px] text-[#475569]">per month</p>
          </div>
          <div>
            <dt className="text-[13px] text-[#475569]">After</dt>
            <dd className="text-[28px] font-bold tracking-[-0.02em] text-[#0f2d5c]">{formatCadExact(payout.after.monthlyOtherDebts)}</dd>
            <p className="text-[13px] text-[#475569]">per month</p>
          </div>
        </dl>
        <p className="mt-3 text-[13px] text-[#475569]">
          Debt share {formatPercent(payout.before.tdsPercent)} before, {formatPercent(payout.after.tdsPercent)} after.
          {payout.items.length > 0
            ? ` Payout total ${payout.items.some((item) => item.balance === null) ? 'needs a balance' : formatCadExact(payout.totalPayoutBalance)}.`
            : ''}
        </p>
      </div>
      {payout.proceedsShortfall > 0 ? (
        <p className="mt-3 text-sm text-rose-800">
          The requested loan is short by {formatCadExact(payout.proceedsShortfall)} for the debts paid from proceeds.
        </p>
      ) : null}
    </section>
  )
}
