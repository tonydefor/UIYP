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

  it('loads the borrower start screen without underwriting chrome', () => {
    const start = container.querySelector('[data-testid="borrower-start"]')
    expect(start?.textContent).toContain("Let's check your estimate")
    expect(start?.textContent).toContain('Mortgage')
    expect(container.textContent).not.toContain('Sample data')
    expect(container.textContent).not.toContain('Lender Options')
    expect(container.textContent).not.toContain('GDS')
    expect(container.querySelector('[data-testid="footer-logo-disclaimer"]')?.textContent).toContain("isn't affiliated")
  })

  it('keeps a fresh mortgage empty until the borrower enters the amounts', () => {
    act(() => {
      buttonByText(container, 'Mortgage').click()
    })
    const price = container.querySelector('#borrower-value') as HTMLInputElement
    const income = container.querySelector('#borrower-income') as HTMLInputElement
    expect(price.value).toBe('')
    expect(income.value).toBe('')
    expect(container.textContent).not.toContain('Sample data')
    act(() => {
      buttonByText(container, 'Continue').click()
    })
    expect(container.textContent).toContain('Enter the home price or value')
    expect(container.querySelector('[data-testid="borrower-result"]')).toBeNull()
  })

  it('shows a plain result after a sample is loaded', () => {
    act(() => {
      buttonByText(container, 'Try a sample').click()
    })
    act(() => {
      buttonByText(container, 'First-time condo buyer').click()
    })
    act(() => {
      buttonByText(container, 'Mortgage').click()
    })
    expect(container.textContent).toContain('Sample data')
    act(() => {
      buttonByText(container, 'Continue').click()
    })
    act(() => {
      buttonByText(container, 'Enter debts manually').click()
    })
    act(() => {
      buttonByText(container, 'Continue').click()
    })
    act(() => {
      buttonByText(container, 'See my estimate').click()
    })

    const result = container.querySelector('[data-testid="borrower-result"]')
    expect(result?.textContent).toContain('You likely fit major bank guidelines')
    expect(result?.textContent).toContain('Rules as of April 1, 2026')
    expect(result?.textContent).toContain('Illustrative estimate based on public Canadian guidelines')
    expect(result?.textContent).toContain('Loan amount')
    expect(result?.textContent).not.toContain('Purchase power')
    expect(result?.textContent).toContain('Sample data')
    expect(container.textContent).not.toContain('Lender Options')
  })

  it('opens the underwriter workspace with synced numbers and returns to borrower mode', () => {
    act(() => {
      buttonByText(container, 'Mortgage').click()
    })
    const income = container.querySelector('#borrower-income')
    expect(income).toBeInstanceOf(HTMLInputElement)
    act(() => {
      setInputValue(income as HTMLInputElement, '151000')
    })

    act(() => {
      buttonByText(container, 'Underwriter View').click()
    })

    expect(container.textContent).toContain('Underwriter View')
    expect(container.textContent).toContain('No estimate yet')
    expect(container.textContent).not.toContain('NaN')
    const underwriterIncome = container.querySelector('#primary-income')
    expect((underwriterIncome as HTMLInputElement).value).toBe('151000')

    act(() => {
      buttonByText(container, 'Borrower View').click()
    })
    expect(container.textContent).toContain('Your details')
    expect((container.querySelector('#borrower-income') as HTMLInputElement).value).toBe('151000')
    expect(container.textContent).not.toContain("Let's check your estimate")
  })
})
