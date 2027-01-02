import {
  DEFAULT_PURCHASE_APPRAISAL_AND_INSPECTION,
  DEFAULT_PURCHASE_LEGAL_AND_TITLE,
  DEFAULT_REFINANCE_CLOSING_FEES,
} from './constants'
import type { ClosingCostInputs, ProductRequest, ProvinceCode } from './types'

export const PROVINCE_OPTIONS: { value: ProvinceCode; label: string }[] = [
  { value: 'ON', label: 'Ontario' },
  { value: 'BC', label: 'British Columbia' },
  { value: 'AB', label: 'Alberta' },
  { value: 'QC', label: 'Quebec' },
  { value: 'MB', label: 'Manitoba' },
  { value: 'SK', label: 'Saskatchewan' },
  { value: 'NS', label: 'Nova Scotia' },
  { value: 'NB', label: 'New Brunswick' },
  { value: 'NL', label: 'Newfoundland and Labrador' },
  { value: 'PE', label: 'Prince Edward Island' },
]

export function isPurchaseProduct(product: ProductRequest): boolean {
  return product.product === 'mortgage' && product.purpose === 'purchase'
}

export function isUnsecuredLoc(product: ProductRequest): boolean {
  return product.product === 'line_of_credit' && product.security === 'unsecured'
}

export function isNonRealEstateProduct(product: ProductRequest): boolean {
  return (
    isUnsecuredLoc(product) ||
    product.product === 'unsecured_loan' ||
    product.product === 'student_loc' ||
    product.product === 'vehicle_loan'
  )
}

export function defaultClosingCostFees(product: ProductRequest): Pick<
  ClosingCostInputs,
  'legalAndTitle' | 'appraisalAndInspection'
> {
  if (isNonRealEstateProduct(product)) {
    return { legalAndTitle: 0, appraisalAndInspection: 0 }
  }
  if (isPurchaseProduct(product)) {
    return {
      legalAndTitle: DEFAULT_PURCHASE_LEGAL_AND_TITLE,
      appraisalAndInspection: DEFAULT_PURCHASE_APPRAISAL_AND_INSPECTION,
    }
  }
  return { legalAndTitle: DEFAULT_REFINANCE_CLOSING_FEES, appraisalAndInspection: 0 }
}

export function defaultClosingCosts(
  product: ProductRequest,
  overrides: Partial<ClosingCostInputs> = {},
): ClosingCostInputs {
  return {
    province: 'ON',
    isToronto: false,
    isFirstTimeBuyer: false,
    isNewBuild: false,
    torontoPropertyKind: 'single_family',
    ...defaultClosingCostFees(product),
    ...overrides,
  }
}

export function withProductClosingFeeDefaults(
  current: ClosingCostInputs,
  previousProduct: ProductRequest,
  nextProduct: ProductRequest,
): ClosingCostInputs {
  const previousDefaults = defaultClosingCostFees(previousProduct)
  const nextDefaults = defaultClosingCostFees(nextProduct)
  const feesUnchanged =
    current.legalAndTitle === previousDefaults.legalAndTitle &&
    current.appraisalAndInspection === previousDefaults.appraisalAndInspection

  return {
    ...current,
    ...(feesUnchanged ? nextDefaults : {}),
    isToronto: nextProduct.product === 'mortgage' && nextProduct.purpose === 'purchase' ? current.isToronto : false,
    isFirstTimeBuyer:
      nextProduct.product === 'mortgage' && nextProduct.purpose === 'purchase' ? current.isFirstTimeBuyer : false,
    isNewBuild:
      nextProduct.product === 'mortgage' && nextProduct.purpose === 'purchase' ? current.isNewBuild === true : false,
  }
}
