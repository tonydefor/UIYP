import { LENDER_AFFILIATION_NOTE, lendersForTier } from '../lib/underwriting/lenderDirectory'
import type { IllustrativeLender } from '../lib/underwriting/lenderDirectory'
import type { LenderTierId } from '../lib/underwriting/types'

export function LenderLogoDisclaimer({ className = '' }: { className?: string }) {
  return (
    <p className={`lender-logo-disclaimer text-xs leading-5 text-slate-600 ${className}`.trim()} data-testid="lender-logo-disclaimer">
      {LENDER_AFFILIATION_NOTE}
    </p>
  )
}

export function LenderMonogram({ lender }: { lender: IllustrativeLender; tier?: LenderTierId }) {
  const logos = lender.logos
  return (
    <span className="institution-tile flex h-full min-h-[104px] w-full min-w-0 flex-col items-center justify-center gap-2 overflow-hidden rounded-[10px] border border-[#e2e8f0] bg-white px-2 py-3 text-center">
      {logos.length > 0 ? (
        <span className={`flex w-full items-center justify-center ${logos.length > 1 ? 'h-12 flex-col gap-1' : 'h-10'}`}>
          {logos.map((logo) => (
            <img
              key={logo.path}
              src={logo.path}
              alt={logo.alt}
              title={lender.displayName}
              className={`institution-logo w-auto max-w-full object-contain ${logos.length > 1 ? 'max-h-5' : 'max-h-10'}`}
            />
          ))}
        </span>
      ) : (
        <span
          className="inline-flex h-10 min-w-10 items-center justify-center rounded-full bg-[#f8fafc] px-2 text-[12px] font-bold tracking-wide"
          style={{ color: lender.brandColour }}
          aria-hidden="true"
        >
          {lender.fallbackInitials}
        </span>
      )}
      <span className="text-[12px] leading-4 text-[#0f2d5c]">{lender.displayName}</span>
    </span>
  )
}

export function LenderBadgeRow({
  tier,
  showNote = true,
}: {
  tier: LenderTierId
  showNote?: boolean
}) {
  const lenders = lendersForTier(tier)
  return (
    <div data-testid={`lender-logos-${tier}`}>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {lenders.map((lender) => (
          <li key={lender.id} className="min-w-0">
            <LenderMonogram lender={lender} tier={tier} />
          </li>
        ))}
      </ul>
      {showNote ? <LenderLogoDisclaimer className="mt-2" /> : null}
    </div>
  )
}
