/**
 * @vitest-environment happy-dom
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { replaceImportedDebts } from '../lib/underwriting/debts'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import { buildUnderwritingReport } from '../lib/underwriting/report'
import { markDebtPaidOut } from '../lib/underwriting/debts'
import { DebtPayoutPanel } from './DebtPayoutPanel'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('debt payment totals', () => {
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

  it('shows before and after monthly payments in dollars', () => {
    const base = SAMPLE_PRESETS[0].input
    const imported = replaceImportedDebts(base, [
      {
        id: 'credit:credit_card:harbour card',
        label: 'Harbour Card',
        kind: 'revolving',
        monthlyPayment: 72,
        balance: 2400,
        countsInGds: false,
        includedInDebtService: true,
        paidOut: false,
        payoutFunding: null,
        source: 'credit_import',
      },
      {
        id: 'credit:auto:lakeshore auto',
        label: 'Lakeshore Auto',
        kind: 'installment',
        monthlyPayment: 310,
        balance: 9000,
        countsInGds: false,
        includedInDebtService: true,
        paidOut: false,
        payoutFunding: null,
        source: 'credit_import',
      },
    ])
    const paid = markDebtPaidOut(imported, 'credit:credit_card:harbour card', true, 'borrower_funds')
    const report = buildUnderwritingReport(paid)
    act(() => {
      root.render(<DebtPayoutPanel input={paid} report={report} onChange={() => undefined} />)
    })
    const totals = container.querySelector('[data-testid="debt-payment-totals"]')
    expect(totals?.textContent).toContain('Total monthly payments')
    expect(totals?.textContent).toContain('$382.00')
    expect(totals?.textContent).toContain('$310.00')
    expect(totals?.textContent).toContain('Debt share')
  })
})
