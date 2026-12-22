import { LENDER_AFFILIATION_NOTE, lendersForTier } from '../lib/underwriting/lenderDirectory'
import type { IllustrativeLender } from '../lib/underwriting/lenderDirectory'
import type { LenderTierId } from '../lib/underwriting/types'

const TONE: Record<LenderTierId, string> = {
  A: 'bg-blue-800',
  B: 'bg-blue-600',
  C: 'bg-slate-700',
}

export function LenderMonogram({ lender, tier }: { lender: IllustrativeLender; tier: LenderTierId }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-blue-100 bg-white py-1 pl-1 pr-3 text-sm text-blue-950">
      <span
        className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tracking-wide text-white ${TONE[tier]}`}
        aria-hidden="true"
      >
        {lender.monogram}
      </span>
      <span className="truncate">{lender.name}</span>
    </span>
  )
}

export function LenderBadgeRow({ tier, showNote = true }: { tier: LenderTierId; showNote?: boolean }) {
  const lenders = lendersForTier(tier)
  return (
    <div>
      <ul className="mt-2 flex flex-wrap gap-2">
        {lenders.map((lender) => (
          <li key={lender.id}>
            <LenderMonogram lender={lender} tier={tier} />
          </li>
        ))}
      </ul>
      {showNote ? <p className="mt-2 text-xs leading-5 text-slate-600">{LENDER_AFFILIATION_NOTE}</p> : null}
    </div>
  )
}
