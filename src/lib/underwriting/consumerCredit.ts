import {
  STUDENT_LOC_GRADUATE_CAP,
  STUDENT_LOC_PAYMENT_RATE,
  STUDENT_LOC_PROFESSIONAL_CAP,
  STUDENT_LOC_UNDERGRAD_CAP,
} from './constants'
import { monthlyInstallmentPayment } from './installmentMath'
import { roundCents } from './mortgageMath'
import type { ProductRequest, StudentProgramType, VehicleLoanRequest } from './types'

export function isConsumerProduct(
  product: ProductRequest,
): product is Extract<ProductRequest, { product: 'unsecured_loan' | 'student_loc' | 'vehicle_loan' }> {
  return product.product === 'unsecured_loan' || product.product === 'student_loc' || product.product === 'vehicle_loan'
}

export function productContractRate(product: ProductRequest): number {
  if (isConsumerProduct(product)) {
    return product.contractRate
  }
  return product.contractAnnualRate
}

export function studentProgramCap(programType: StudentProgramType): number {
  if (programType === 'graduate') {
    return STUDENT_LOC_GRADUATE_CAP
  }
  if (programType === 'professional') {
    return STUDENT_LOC_PROFESSIONAL_CAP
  }
  return STUDENT_LOC_UNDERGRAD_CAP
}

export function studentInSchoolInterestOnlyPayment(limit: number, annualRate: number): number {
  return roundCents((Math.max(0, limit) * Math.max(0, annualRate)) / 12)
}

export function studentLocQualifyingPayment(limit: number): number {
  return roundCents(Math.max(0, limit) * STUDENT_LOC_PAYMENT_RATE)
}

export function vehicleLoanAmount(product: VehicleLoanRequest): number {
  return Math.max(0, product.vehiclePrice - Math.max(0, product.downPaymentOrTradeIn))
}

export function vehicleAgeYears(product: VehicleLoanRequest): number {
  if (product.vehicleCondition === 'new') {
    return 0
  }
  return Math.max(0, product.vehicleAgeYears)
}

export function vehicleLtvPercent(product: VehicleLoanRequest): number | null {
  if (product.vehiclePrice <= 0) {
    return null
  }
  return (vehicleLoanAmount(product) / product.vehiclePrice) * 100
}

export function paymentToIncomePercent(monthlyPayment: number, monthlyIncome: number): number {
  if (monthlyIncome <= 0) {
    return Number.POSITIVE_INFINITY
  }
  return (monthlyPayment / monthlyIncome) * 100
}

export function consumerLoanAmount(product: ProductRequest): number {
  if (product.product === 'unsecured_loan') {
    return Math.max(0, product.loanAmount)
  }
  if (product.product === 'student_loc') {
    return Math.max(0, product.requestedLimit)
  }
  if (product.product === 'vehicle_loan') {
    return vehicleLoanAmount(product)
  }
  return 0
}

export function consumerContractPayment(product: ProductRequest): number {
  if (product.product === 'unsecured_loan') {
    return roundCents(monthlyInstallmentPayment(product.loanAmount, product.contractRate, product.termMonths))
  }
  if (product.product === 'student_loc') {
    return studentInSchoolInterestOnlyPayment(product.requestedLimit, product.contractRate)
  }
  if (product.product === 'vehicle_loan') {
    return roundCents(monthlyInstallmentPayment(vehicleLoanAmount(product), product.contractRate, product.termMonths))
  }
  return 0
}

export function consumerQualifyingPayment(product: ProductRequest): number {
  if (product.product === 'student_loc') {
    return studentLocQualifyingPayment(product.requestedLimit)
  }
  return consumerContractPayment(product)
}
