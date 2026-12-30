/**
 * @vitest-environment happy-dom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import { buildUnderwritingReport } from '../lib/underwriting/report'
import { GlossaryProvider } from './GlossaryContext'
import { UnderwriterOverview } from './UnderwriterOverview'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('underwriter case assumptions', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('shows the condo sample qualifying income, including the partner', () => {
    const input = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
    const report = buildUnderwritingReport(input)
    act(() => {
      root.render(
        <GlossaryProvider>
          <UnderwriterOverview
            input={input}
            report={report}
            sampleName="First-time condo buyer"
            onPrint={() => undefined}
            onBack={() => undefined}
          />
        </GlossaryProvider>,
      )
    })

    const assumptions = container.querySelector('[data-testid="case-assumptions-income"]')
    expect(assumptions?.textContent).toContain('$220,000 qualifying income')
    expect(assumptions?.textContent).not.toContain('$128,000 gross annual income')
    expect(container.textContent).toContain('$128,000 yours + $92,000 partner')
  })
})
