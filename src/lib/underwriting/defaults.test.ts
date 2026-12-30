import { describe, expect, it } from 'vitest'
import { defaultProduct } from './defaults'
import { SAMPLE_PRESETS } from './presets'

describe('Product switch defaults', () => {
  it('restores property carrying costs after an unsecured line-of-credit preset', () => {
    const loc = SAMPLE_PRESETS.find((preset) => preset.id === 'unsecured-loc')
    expect(loc).toBeDefined()
    const mortgage = defaultProduct('mortgage', loc!.input)
    expect(mortgage.property.propertyValue).toBe(850_000)
    expect(mortgage.property.monthlyPropertyTax).toBe(450)
    expect(mortgage.property.monthlyHeating).toBe(150)
  })
})
