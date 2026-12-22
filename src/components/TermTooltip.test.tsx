/**
 * @vitest-environment happy-dom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GlossaryProvider } from './GlossaryContext'
import { TermTooltip } from './TermTooltip'

function installMatchMedia(hover: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: hover && query.includes('hover: hover'),
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() {
        return false
      },
    }),
  })
}

describe('TermTooltip and glossary dialog', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    installMatchMedia(false)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('opens on tap, closes on Escape, and the glossary link highlights that term', () => {
    act(() => {
      root.render(
        <GlossaryProvider>
          <TermTooltip termId="gds" />
        </GlossaryProvider>,
      )
    })

    const trigger = container.querySelector('button')
    expect(trigger?.textContent).toContain('GDS')
    expect(document.body.textContent).not.toContain('Gross Debt Service')

    act(() => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(document.body.textContent).toContain('Gross Debt Service')
    expect(document.body.textContent).toContain('See all terms')

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(document.body.textContent).not.toContain('Gross Debt Service')

    act(() => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    const seeAll = Array.from(document.body.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('See all terms'),
    )
    act(() => {
      seeAll?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    const card = document.getElementById('glossary-term-gds')
    expect(card?.getAttribute('data-highlighted')).toBe('true')
    expect(document.body.textContent).toContain('Glossary')
  })

  it('opens on hover when a fine pointer is available', () => {
    installMatchMedia(true)
    act(() => {
      root.render(
        <GlossaryProvider>
          <TermTooltip termId="ltv" />
        </GlossaryProvider>,
      )
    })
    const trigger = container.querySelector('button')
    act(() => {
      trigger?.parentElement?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    })
    expect(document.body.textContent).toContain('Loan-to-Value')
  })
})
