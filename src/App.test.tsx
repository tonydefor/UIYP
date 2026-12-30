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
  })

  it('shows a plain result after the guided steps', () => {
    act(() => {
      buttonByText(container, 'Mortgage').click()
    })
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
    expect(result?.textContent).toContain('You are likely approved')
    expect(result?.textContent).toContain('Illustrative estimate based on public Canadian guidelines')
    expect(result?.textContent).toContain('Purchase power')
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

    expect(container.textContent).toContain('Lender Options')
    expect(container.textContent).toContain('See the underwriting math')
    const underwriterIncome = container.querySelector('#primary-income')
    expect((underwriterIncome as HTMLInputElement).value).toBe('151000')

    act(() => {
      buttonByText(container, 'Borrower View').click()
    })
    expect(container.textContent).toContain("Let's check your estimate")
  })
})
