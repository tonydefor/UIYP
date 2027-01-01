/**
 * @vitest-environment happy-dom
 */
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import { buildUnderwritingReport } from '../lib/underwriting/report'
import type { UnderwritingInput } from '../lib/underwriting/types'
import { BorrowerFlow } from './BorrowerFlow'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Harness({ initial }: { initial: UnderwritingInput }) {
  const [input, setInput] = useState(initial)
  const report = buildUnderwritingReport(input)
  return (
    <BorrowerFlow
      input={input}
      report={report}
      levers={[]}
      activePreset="toronto-ftb"
      conditions={[]}
      checkedConditionIds={[]}
      onChange={setInput}
      onSwitchProduct={() => undefined}
      onApplyPreset={() => undefined}
      onStartOver={() => undefined}
      onPrintSummary={() => undefined}
      onToggleCondition={() => undefined}
      onCheckAllConditions={() => undefined}
      onResetConditions={() => undefined}
    />
  )
}

describe('debts payment warning', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => ({ matches: false, media: '', addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false }, onchange: null }),
    })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('clears the unread-payment message after the payment is resolved', () => {
    const initial = structuredClone(SAMPLE_PRESETS[0].input)
    initial.debts = [
      {
        id: 'credit:auto:cedar point auto',
        label: 'Cedar Point Auto',
        kind: 'installment',
        monthlyPayment: 0,
        paymentUnread: true,
        balance: 4500,
        countsInGds: false,
        includedInDebtService: true,
        paidOut: false,
        payoutFunding: null,
        source: 'credit_import',
      },
    ]
    act(() => root.render(<Harness initial={initial} />))
    act(() => {
      Array.from(container.querySelectorAll('button')).find((button) => button.textContent?.includes('Personal loan'))?.click()
    })
    act(() => {
      Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Continue')?.click()
    })
    act(() => {
      Array.from(container.querySelectorAll('button')).find((button) => button.textContent?.includes('Enter debts manually'))?.click()
    })
    act(() => {
      Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Continue')?.click()
    })
    expect(container.textContent).toContain('payment was not found')
    act(() => {
      Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'No payment')?.click()
    })
    expect(container.textContent).not.toContain('payment was not found')
  })
})
