/**
 * @vitest-environment happy-dom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { GlossaryProvider } from './components/GlossaryContext'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function installMatchMedia() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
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

function buttonByText(root: ParentNode, text: string): HTMLButtonElement {
  const match = Array.from(root.querySelectorAll('button')).find((button) => button.textContent?.includes(text))
  if (!match) {
    throw new Error(`Missing button: ${text}`)
  }
  return match
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('borrower and underwriter views', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    installMatchMedia()
    window.localStorage.clear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    act(() => {
      root.render(
        <GlossaryProvider>
          <App />
        </GlossaryProvider>,
      )
    })
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('loads the borrower input dashboard without underwriting chrome', () => {
    const dashboard = container.querySelector('[data-testid="borrower-input"]')
    expect(dashboard?.textContent).toContain("Let's check your estimate")
    expect(dashboard?.textContent).toContain('Next')
    expect(dashboard?.textContent).toContain('Home Mortgage')
    expect(container.textContent).not.toContain('Lender Options')
    expect(container.textContent).not.toContain('Test What-Ifs')
    expect(container.textContent).not.toContain('See the underwriting math')
    expect(container.textContent).not.toContain('Housing share of income')
    expect(dashboard?.textContent).not.toContain('GDS')
    expect(dashboard?.textContent).not.toContain('TDS')
    expect(dashboard?.textContent).not.toContain('LTV')
  })

  it('shows a plain result dashboard after See my result', () => {
    act(() => {
      buttonByText(container, 'Next').click()
    })
    act(() => {
      buttonByText(container, 'Next').click()
    })
    act(() => {
      buttonByText(container, 'Next').click()
    })
    act(() => {
      buttonByText(container, 'See my result').click()
    })

    const result = container.querySelector('[data-testid="borrower-result"]')
    expect(result?.textContent).toContain('You are likely approved')
    expect(result?.textContent).toContain('Illustrative estimate based on public Canadian guidelines')
    expect(result?.textContent).toContain('Purchase power')
    expect(result?.textContent).toContain('Estimated monthly payment')
    expect(result?.textContent).toContain('Cash needed')
    expect(result?.textContent).toContain("Documents you'll likely need")
    expect(result?.textContent).toContain('RBC')
    expect(result?.textContent).toContain('Edit my numbers')
    expect(container.textContent).not.toContain('Lender Options')
    expect(container.textContent).not.toContain('Housing share of income')
    expect(container.textContent).not.toContain('See the underwriting math')
    expect(result?.querySelector('dl')?.textContent).not.toMatch(/GDS|TDS|LTV/)
  })

  it('opens the underwriter workspace with synced numbers and returns to borrower mode', () => {
    act(() => {
      buttonByText(container, 'Next').click()
    })
    act(() => {
      buttonByText(container, 'Next').click()
    })
    const income = container.querySelector('#borrower-income')
    expect(income).toBeInstanceOf(HTMLInputElement)
    act(() => {
      setInputValue(income as HTMLInputElement, '151000')
    })

    act(() => {
      buttonByText(container, 'Underwriter View').click()
    })

    expect(container.textContent).toContain('Lender Options')
    expect(container.textContent).toContain('Documents Needed')
    expect(container.textContent).toContain('Test What-Ifs')
    expect(container.textContent).toContain('See the underwriting math')
    expect(container.textContent).toContain('Housing share of income')
    expect(container.textContent).toContain('← Borrower View')
    const underwriterIncome = container.querySelector('#primary-income')
    expect(underwriterIncome).toBeInstanceOf(HTMLInputElement)
    expect((underwriterIncome as HTMLInputElement).value).toBe('151000')

    act(() => {
      buttonByText(container, 'Borrower View').click()
    })

    expect(container.textContent).toContain("Let's check your estimate")
    expect(container.textContent).not.toContain('Lender Options')
    act(() => {
      buttonByText(container, 'Next').click()
    })
    act(() => {
      buttonByText(container, 'Next').click()
    })
    const borrowerIncome = container.querySelector('#borrower-income')
    expect((borrowerIncome as HTMLInputElement).value).toBe('151000')
  })
})
