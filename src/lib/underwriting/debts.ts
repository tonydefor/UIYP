import { roundCents } from './mortgageMath'
import type {
  DebtItem,
  DebtPayoutSummary,
  PayoutFunding,
  RatioSnapshot,
  UnderwritingInput,
} from './types'

export function requestedLoanAmount(input: UnderwritingInput): number {
  const product = input.product
  if (product.product === 'mortgage') {
    return product.purpose === 'purchase'
      ? Math.max(0, input.property.propertyValue - product.downPayment)
      : Math.max(0, product.requestedAmount)
  }
  if (product.product === 'heloc' || product.product === 'line_of_credit' || product.product === 'student_loc') {
    return Math.max(0, product.requestedLimit)
  }
  if (product.product === 'unsecured_loan') {
    return Math.max(0, product.loanAmount)
  }
  return Math.max(0, product.vehiclePrice - product.downPaymentOrTradeIn)
}

export function manualDebtItem(monthlyPayment: number): DebtItem {
  return {
    id: 'manual:other-debts',
    label: 'Other monthly debts',
    kind: 'other',
    monthlyPayment: Math.max(0, monthlyPayment),
    balance: null,
    countsInGds: false,
    includedInDebtService: true,
    paidOut: false,
    payoutFunding: null,
    source: 'manual',
  }
}

function existingMortgageDebt(input: UnderwritingInput): DebtItem | null {
  const product = input.product
  if (product.product !== 'heloc' && !(product.product === 'line_of_credit' && product.security === 'secured')) {
    if (product.product === 'mortgage' && product.purpose === 'refinance') {
      return {
        id: 'housing:refinance-mortgage',
        label: 'Mortgage being refinanced',
        kind: 'mortgage',
        monthlyPayment: 0,
        balance: null,
        countsInGds: false,
        includedInDebtService: false,
        paidOut: false,
        payoutFunding: null,
        source: 'existing_mortgage',
      }
    }
    return null
  }

  return {
    id: 'housing:existing-mortgage',
    label: 'Existing mortgage',
    kind: 'mortgage',
    monthlyPayment: 0,
    balance: Math.max(0, product.existingMortgageBalance),
    countsInGds: true,
    includedInDebtService: true,
    paidOut: false,
    payoutFunding: null,
    source: 'existing_mortgage',
  }
}

/** Debts shown for payout. A lump-sum monthly total becomes one editable item until the file is itemized. */
export function debtSchedule(input: UnderwritingInput): DebtItem[] {
  const stored = input.debts ?? []
  const items = stored.length > 0 ? stored.map((item) => ({ ...item })) : [manualDebtItem(input.borrower.monthlyOtherDebts)]
  const mortgage = existingMortgageDebt(input)
  if (mortgage && !items.some((item) => item.id === mortgage.id)) {
    items.push(mortgage)
  }
  return items
}

export function withDebtSchedule(input: UnderwritingInput, debts: DebtItem[]): UnderwritingInput {
  const remainingOther = debts
    .filter((item) => item.includedInDebtService && !item.countsInGds && !item.paidOut)
    .reduce((sum, item) => sum + Math.max(0, item.monthlyPayment), 0)
  return {
    ...input,
    debts,
    borrower: {
      ...input.borrower,
      monthlyOtherDebts: roundCents(remainingOther),
    },
  }
}

export function itemizedOtherDebts(input: UnderwritingInput): number | null {
  if (!input.debts || input.debts.length === 0) {
    return null
  }
  return roundCents(
    input.debts
      .filter((item) => item.includedInDebtService && !item.countsInGds && !item.paidOut)
      .reduce((sum, item) => sum + Math.max(0, item.monthlyPayment), 0),
  )
}

export function paidOutHousingReduction(input: UnderwritingInput, existingMortgagePayment: number): number {
  const mortgage = (input.debts ?? []).find((item) => item.id === 'housing:existing-mortgage' && item.paidOut && item.countsInGds)
  if (!mortgage) {
    return 0
  }
  return Math.max(0, existingMortgagePayment)
}

function payoutBalance(item: DebtItem): number {
  return item.balance === null ? 0 : Math.max(0, item.balance)
}

export function debtPayoutSummary(
  input: UnderwritingInput,
  before: RatioSnapshot,
  after: RatioSnapshot,
): DebtPayoutSummary {
  const items = debtSchedule(input).filter((item) => item.paidOut)
  const proceedsPayoutBalance = roundCents(
    items.filter((item) => item.payoutFunding === 'loan_proceeds').reduce((sum, item) => sum + payoutBalance(item), 0),
  )
  const borrowerFundedPayoutBalance = roundCents(
    items.filter((item) => item.payoutFunding !== 'loan_proceeds').reduce((sum, item) => sum + payoutBalance(item), 0),
  )
  const requestedAmount = requestedLoanAmount(input)
  const proceedsShortfall = roundCents(Math.max(0, proceedsPayoutBalance - requestedAmount))

  return {
    items,
    totalPayoutBalance: roundCents(proceedsPayoutBalance + borrowerFundedPayoutBalance),
    proceedsPayoutBalance,
    borrowerFundedPayoutBalance,
    monthlyDebtRemoved: roundCents(Math.max(0, before.monthlyOtherDebts - after.monthlyOtherDebts)),
    monthlyHousingRemoved: roundCents(Math.max(0, before.monthlyHousingCosts - after.monthlyHousingCosts)),
    requestedAmount,
    proceedsShortfall,
    before,
    after,
  }
}

export function markDebtPaidOut(
  input: UnderwritingInput,
  debtId: string,
  paidOut: boolean,
  funding: PayoutFunding | null,
): UnderwritingInput {
  const debts = debtSchedule(input).map((item) =>
    item.id === debtId
      ? { ...item, paidOut, payoutFunding: paidOut ? funding ?? 'borrower_funds' : null }
      : item,
  )
  return withDebtSchedule(input, debts)
}

export function replaceImportedDebts(input: UnderwritingInput, imported: DebtItem[]): UnderwritingInput {
  const kept = (input.debts ?? []).filter((item) => item.source !== 'credit_import')
  const previous = new Map((input.debts ?? []).filter((item) => item.importKey).map((item) => [item.importKey, item]))
  const nextImported = imported.map((item) => {
    const prior = item.importKey ? previous.get(item.importKey) : undefined
    if (!prior) {
      return item
    }
    return {
      ...item,
      paidOut: prior.paidOut,
      payoutFunding: prior.payoutFunding,
    }
  })
  const withoutManualLump = kept.filter((item) => item.id !== 'manual:other-debts')
  return withDebtSchedule(input, [...withoutManualLump, ...nextImported])
}
