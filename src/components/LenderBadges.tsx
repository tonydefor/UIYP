import { LENDER_AFFILIATION_NOTE, lendersForTier } from '../lib/underwriting/lenderDirectory'
import type { IllustrativeLender } from '../lib/underwriting/lenderDirectory'
import type { LenderTierId } from '../lib/underwriting/types'

export function LenderMonogram({ lender }: { lender: IllustrativeLender; tier: LenderTierId }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-[13px] text-[#0f2d5c]">
      <span
        className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[#f8fafc] px-1.5 text-[11px] font-bold tracking-wide text-[#0f2d5c]"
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
