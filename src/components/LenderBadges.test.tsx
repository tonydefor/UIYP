/**
 * @vitest-environment happy-dom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LOGO_DISCLAIMER } from '../lib/underwriting/institutions'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import { buildUnderwritingReport } from '../lib/underwriting/report'
import { BrokerReport } from './BrokerReport'
import { GlossaryProvider } from './GlossaryContext'
import { LenderBadgeRow } from './LenderBadges'
import { ResultsPanel } from './ResultsPanel'
import { UnderwriterOverview } from './UnderwriterOverview'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('lender logos and disclaimer', () => {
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

  it('renders local logos and the disclaimer for a named tier', () => {
    act(() => {
      root.render(<LenderBadgeRow tier="A" />)
    })
    const images = Array.from(container.querySelectorAll('img'))
    expect(images.length).toBeGreaterThan(5)
    expect(images.every((image) => image.getAttribute('src')?.startsWith('/institutions/'))).toBe(true)
    expect(images.some((image) => image.getAttribute('src')?.startsWith('http'))).toBe(false)
    expect(container.textContent).toContain('RBC Royal Bank')
    expect(container.querySelector('[data-testid="lender-logo-disclaimer"]')?.textContent).toBe(LOGO_DISCLAIMER)
  })

  it('keeps category lenders on the monogram and still shows the disclaimer', () => {
    act(() => {
      root.render(<LenderBadgeRow tier="C" />)
    })
    expect(container.querySelectorAll('img')).toHaveLength(0)
    expect(container.textContent).toContain('MIC')
    expect(container.textContent).toContain('PVT')
    expect(container.textContent).toContain(LOGO_DISCLAIMER)
  })

  it('keeps both marks for the combined RFA and Community Trust row inside one tile', () => {
    act(() => {
      root.render(<LenderBadgeRow tier="B" />)
    })
    const tile = Array.from(container.querySelectorAll('.institution-tile')).find((node) =>
      node.textContent?.includes('RFA / Community Trust'),
    )
    const images = Array.from(tile?.querySelectorAll('img') ?? [])
    expect(images.map((image) => image.getAttribute('src'))).toEqual([
      '/institutions/rfa.svg',
      '/institutions/community-trust.png',
    ])
    expect(images.every((image) => image.className.includes('max-w-full'))).toBe(true)
  })

  it('shows the disclaimer on the underwriter tiers, overview, and printable report', () => {
    const input = SAMPLE_PRESETS.find((preset) => preset.id === 'toronto-ftb')!.input
    const report = buildUnderwritingReport(input)
    act(() => {
      root.render(
        <GlossaryProvider>
          <UnderwriterOverview input={input} report={report} sampleName="First-time condo buyer" onPrint={() => undefined} onBack={() => undefined} />
          <ResultsPanel report={report} />
          <BrokerReport
            name="Sample"
            report={report}
            conditions={[]}
            checkedConditionIds={[]}
            generatedAt="2026-12-19T18:00:00.000Z"
            visible
            copyState="idle"
            onToggleCondition={() => undefined}
            onCheckAllConditions={() => undefined}
            onResetConditions={() => undefined}
            onPrint={() => undefined}
            onCopy={() => undefined}
            onExport={() => undefined}
            onClose={() => undefined}
          />
        </GlossaryProvider>,
      )
    })

    const notes = Array.from(container.querySelectorAll('[data-testid="lender-logo-disclaimer"]'))
    expect(notes.length).toBeGreaterThanOrEqual(3)
    expect(notes.every((note) => note.textContent === LOGO_DISCLAIMER)).toBe(true)
    expect(container.querySelector('[data-testid="underwriter-overview"] img')?.getAttribute('src')).toMatch(/^\/institutions\//)
    expect(container.textContent).toContain('Who might say yes')
    expect(container.querySelector('.broker-report')?.textContent).toContain(LOGO_DISCLAIMER)
  })
})
