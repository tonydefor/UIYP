import {
  APPROVAL_CONDITIONS_DISCLAIMER,
  type ApprovalCondition,
  type ConditionCategory,
} from '../lib/underwriting/approvalConditions'
import { glossaryIdsForLabel } from '../lib/underwriting/glossary'
import { TermTooltip } from './TermTooltip'

const CATEGORY_PLAIN: Record<ConditionCategory, string> = {
  income: 'Income',
  property_collateral: 'The home or asset',
  down_payment_funds: 'Cash you need',
  credit_debt: 'Credit and debts',
  identity_compliance: 'Your ID',
  co_signer: 'Co-signer',
  education: 'School',
}

type ApprovalConditionsCardProps = {
  conditions: readonly ApprovalCondition[]
  checkedIds: readonly string[]
  idPrefix: string
  onToggle: (id: string) => void
  onCheckAll: () => void
  onReset: () => void
}

export function ApprovalConditionsCard({
  conditions,
  checkedIds,
  idPrefix,
  onToggle,
  onCheckAll,
  onReset,
}: ApprovalConditionsCardProps) {
  const checked = new Set(checkedIds)
  const checkedCount = conditions.filter((item) => checked.has(item.id)).length
  const total = conditions.length
  const progress = total === 0 ? 0 : Math.round((checkedCount / total) * 100)

  return (
    <section id={`${idPrefix}-conditions-of-approval`} className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-lg">Documents you'll likely need</h2>
          <p className="shrink-0 whitespace-nowrap rounded-full bg-forest-soft px-3 py-1 text-sm font-medium text-forest">
            {checkedCount} of {total} documents checked
          </p>
        </div>
        <p className="text-sm leading-5 text-muted">
          The names below are the ones lenders ask for. Each line says what that document is.
        </p>
        <p className="text-xs leading-5 text-muted">{APPROVAL_CONDITIONS_DISCLAIMER}</p>
      </div>

      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-paper"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={checkedCount}
        aria-label={`${checkedCount} of ${total} documents checked`}
      >
        <div className="h-2 rounded-full bg-forest" style={{ width: `${progress}%` }} />
      </div>

      <div className="no-print mt-3 flex flex-wrap gap-2">
        <button type="button" className="rounded-md bg-forest px-3 py-2 text-sm text-white" onClick={onCheckAll}>
          Check all
        </button>
        <button type="button" className="rounded-md border border-line bg-white px-3 py-2 text-sm" onClick={onReset}>
          Reset
        </button>
      </div>

      <ul className="mt-4 space-y-2">
        {conditions.map((item) => {
          const inputId = `${idPrefix}-${item.id}`
          return (
            <li key={item.id}>
              <label htmlFor={inputId} className="flex cursor-pointer gap-3 rounded-lg border border-line bg-white p-3">
                <input
                  id={inputId}
                  className="mt-1 accent-forest"
                  type="checkbox"
                  checked={checked.has(item.id)}
                  onChange={() => onToggle(item.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{item.title}</span>
                    {(() => {
                      const ids = glossaryIdsForLabel(item.title)
                      if (item.triggerBadge === 'Co-signer' && !ids.includes('co_signer')) {
                        ids.push('co_signer')
                      }
                      if (item.triggerBadge === 'Insured LTV > 80%' && !ids.includes('ltv')) {
                        ids.push('ltv')
                      }
                      return ids.slice(0, 2).map((id) => <TermTooltip key={id} termId={id} />)
                    })()}
                  </span>
                  <span className="mt-1 block text-xs uppercase tracking-wide text-muted">
                    {CATEGORY_PLAIN[item.category]}
                  </span>
                  <span className="mt-1 block text-sm leading-5 text-muted">{item.detail}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
