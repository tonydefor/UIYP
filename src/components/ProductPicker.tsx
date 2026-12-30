import { useState } from 'react'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import type { ProductKind, ProductRequest } from '../lib/underwriting/types'

const PRODUCTS: { kind: ProductKind; title: string; subtitle: string }[] = [
  { kind: 'mortgage', title: 'Mortgage', subtitle: 'Buy or refinance a home' },
  { kind: 'heloc', title: 'Home equity line of credit', subtitle: 'Borrow against your home' },
  { kind: 'line_of_credit', title: 'Line of credit', subtitle: 'Borrow as you need it' },
  { kind: 'unsecured_loan', title: 'Personal loan', subtitle: 'Borrow a fixed amount' },
  { kind: 'student_loc', title: 'Student line of credit', subtitle: 'Cover school costs' },
  { kind: 'vehicle_loan', title: 'Car loan', subtitle: 'Finance a vehicle' },
]

type ProductPickerProps = {
  product: ProductRequest
  activePreset: string
  onSwitchProduct: (kind: ProductKind) => void
  onApplyPreset: (id: string) => void
}

export function ProductPicker({ product, activePreset, onSwitchProduct, onApplyPreset }: ProductPickerProps) {
  const [samplesOpen, setSamplesOpen] = useState(false)
  return (
    <section className="rounded-[16px] border border-[#cbd5e1] bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-[#0f2d5c]">Product</h2>
        <button type="button" className="text-[13px] font-semibold text-[#1d4ed8]" onClick={() => setSamplesOpen((open) => !open)}>
          Try a sample
        </button>
      </div>
      <div className="mt-3 grid gap-2">
        {PRODUCTS.map((card) => {
          const selected = product.product === card.kind
          return (
            <button
              key={card.kind}
              type="button"
              className={`rounded-[12px] border px-3 py-3 text-left ${selected ? 'border-[#1d4ed8] bg-[#eff6ff]' : 'border-[#cbd5e1] bg-white'}`}
              onClick={() => onSwitchProduct(card.kind)}
            >
              <span className="block text-[15px] font-semibold text-[#0f2d5c]">{card.title}</span>
              <span className="mt-1 block text-[13px] text-[#475569]">{card.subtitle}</span>
            </button>
          )
        })}
      </div>
      {samplesOpen ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {SAMPLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.summary}
              className={`rounded-[20px] border px-3 py-1 text-[13px] ${
                activePreset === preset.id ? 'border-[#1d4ed8] bg-[#eff6ff] text-[#1d4ed8]' : 'border-[#cbd5e1] bg-white text-[#0f2d5c]'
              }`}
              onClick={() => onApplyPreset(preset.id)}
            >
              {preset.name}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  )
}
