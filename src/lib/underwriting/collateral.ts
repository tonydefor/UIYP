import { roundCents } from './mortgageMath'
import type { CollateralAsset, CollateralSummary, UnderwritingInput } from './types'

export function productUsesCollateral(input: UnderwritingInput): boolean {
  const product = input.product
  return (
    product.product === 'mortgage' ||
    product.product === 'heloc' ||
    product.product === 'vehicle_loan' ||
    (product.product === 'line_of_credit' && product.security === 'secured') ||
    (product.product === 'unsecured_loan' && product.security === 'secured')
  )
}

function primaryAsset(input: UnderwritingInput): CollateralAsset | null {
  const product = input.product
  if (product.product === 'unsecured_loan') {
    return null
  }
  if (product.product === 'vehicle_loan') {
    return {
      id: 'collateral:vehicle',
      kind: 'vehicle',
      description: 'Vehicle being financed',
      estimatedValue: Math.max(0, product.vehiclePrice),
      lienBalance: 0,
      lienMonthlyPayment: null,
      vehicleYear: null,
      make: '',
      model: '',
      odometerKm: null,
      vin: '',
      sourceOfTruth: 'vehicle',
    }
  }
  if (!productUsesCollateral(input)) {
    return null
  }
  return {
    id: 'collateral:property',
    kind: 'real_estate',
    description: 'Subject property',
    estimatedValue: Math.max(0, input.property.propertyValue),
    lienBalance:
      product.product === 'heloc' || (product.product === 'line_of_credit' && product.security === 'secured')
        ? Math.max(0, product.existingMortgageBalance)
        : 0,
    lienMonthlyPayment: null,
    propertyType: '',
    occupancy: 'owner_occupied',
    address: '',
    sourceOfTruth: 'property',
  }
}

function lienStillOwing(asset: CollateralAsset, input: UnderwritingInput): number {
  if (!asset.lienDebtId) {
    const mortgagePaidOut = (input.debts ?? []).some(
      (debt) => debt.id === 'housing:existing-mortgage' && debt.paidOut,
    )
    if (mortgagePaidOut && asset.sourceOfTruth === 'property') {
      return 0
    }
    return Math.max(0, asset.lienBalance)
  }
  const linked = (input.debts ?? []).find((debt) => debt.id === asset.lienDebtId)
  if (linked?.paidOut) {
    return 0
  }
  return Math.max(0, asset.lienBalance)
}

export function collateralAssets(input: UnderwritingInput): CollateralAsset[] {
  const primary = primaryAsset(input)
  const extra = (input.collateral ?? []).filter((asset) => asset.sourceOfTruth === 'additional')
  return primary ? [primary, ...extra] : extra
}

export function summarizeCollateral(input: UnderwritingInput, loanAmount: number): CollateralSummary {
  if (!productUsesCollateral(input) && (input.collateral ?? []).length === 0) {
    return {
      applicable: false,
      assets: [],
      totalValue: 0,
      totalLiens: 0,
      netEquity: 0,
      loanToValuePercent: null,
      note: 'This product is unsecured, so collateral is not used in the estimate.',
    }
  }

  const assets = collateralAssets(input).map((asset) => ({
    ...asset,
    lienBalance: lienStillOwing(asset, input),
  }))
  const totalValue = roundCents(assets.reduce((sum, asset) => sum + Math.max(0, asset.estimatedValue), 0))
  const totalLiens = roundCents(assets.reduce((sum, asset) => sum + Math.max(0, asset.lienBalance), 0))
  const netEquity = roundCents(totalValue - totalLiens)
  const loanToValuePercent = totalValue > 0 ? roundCents(((Math.max(0, loanAmount) + totalLiens) / totalValue) * 100) : null

  return {
    applicable: true,
    assets,
    totalValue,
    totalLiens,
    netEquity,
    loanToValuePercent,
    note: 'Illustrative collateral totals from the values entered here. This is not a lender advance rate or appraisal.',
  }
}

export function createAdditionalAsset(kind: CollateralAsset['kind'], index: number): CollateralAsset {
  return {
    id: `collateral:extra-${index}`,
    kind,
    description: '',
    estimatedValue: 0,
    lienBalance: 0,
    lienMonthlyPayment: null,
    propertyType: kind === 'real_estate' ? '' : undefined,
    occupancy: kind === 'real_estate' ? '' : undefined,
    address: kind === 'real_estate' ? '' : undefined,
    vehicleYear: kind === 'vehicle' ? null : undefined,
    make: kind === 'vehicle' ? '' : undefined,
    model: kind === 'vehicle' ? '' : undefined,
    odometerKm: kind === 'vehicle' ? null : undefined,
    vin: kind === 'vehicle' ? '' : undefined,
    sourceOfTruth: 'additional',
  }
}
