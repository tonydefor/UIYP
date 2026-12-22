import { PRODUCT_CARDS } from '../lib/plainLanguage'
import { TermTooltip } from './TermTooltip'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import type { ProductKind, ProductRequest } from '../lib/underwriting/types'

type ProductPickerProps = {
  product: ProductRequest
  activePreset: string
  onSwitchProduct: (kind: ProductKind) => void
  onApplyPreset: (id: string) => void
}

export function ProductPicker({ product, activePreset, onSwitchProduct, onApplyPreset }: ProductPickerProps) {
  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="font-serif text-lg">1. What are you looking for?</h2>
      <p className="mt-1 text-sm text-muted">Pick a loan type, or start from a sample story and edit it.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {PRODUCT_CARDS.map((card) => {
          const selected = product.product === card.kind
          const purpose =
            card.kind === 'mortgage' && product.product === 'mortgage'
              ? product.purpose === 'purchase'
                ? 'Buying'
                : 'Refinancing'
              : null
          return (
            <div
              key={card.kind}
              className={`rounded-lg border px-3 py-2 ${selected ? 'border-forest bg-forest-soft' : 'border-line bg-white'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onSwitchProduct(card.kind)}>
                  <span className="block text-sm font-medium">{card.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {card.subtitle}
                    {purpose ? ` · ${purpose}` : ''}
                  </span>
                </button>
                {card.kind === 'heloc' ? <TermTooltip termId="heloc" /> : null}
                {card.kind === 'line_of_credit' ? <TermTooltip termId="loc">LOC</TermTooltip> : null}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted">Sample stories</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {SAMPLE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={preset.summary}
            className={`rounded-full border px-3 py-1.5 text-left text-sm ${
              activePreset === preset.id ? 'border-forest bg-forest text-white' : 'border-line bg-white'
            }`}
            onClick={() => onApplyPreset(preset.id)}
          >
            {preset.name}
          </button>
        ))}
      </div>
    </section>
  )
}
