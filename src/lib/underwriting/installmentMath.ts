/**
 * Consumer installment math uses standard monthly compounding:
 * monthlyRate = annualRate / 12
 * payment = P * r / (1 - (1 + r)^-n)
 */
export function monthlyInstallmentPayment(principal: number, annualRate: number, termMonths: number): number {
  if (principal <= 0 || termMonths <= 0) {
    return 0
  }

  const monthlyRate = annualRate / 12
  if (monthlyRate === 0) {
    return principal / termMonths
  }

  return (principal * monthlyRate) / (1 - (1 + monthlyRate) ** -termMonths)
}

/** Exact inverse of the monthly installment payment formula. */
export function principalFromMonthlyInstallment(
  monthlyPayment: number,
  annualRate: number,
  termMonths: number,
): number {
  if (monthlyPayment <= 0 || termMonths <= 0) {
    return 0
  }

  const monthlyRate = annualRate / 12
  if (monthlyRate === 0) {
    return monthlyPayment * termMonths
  }

  return (monthlyPayment * (1 - (1 + monthlyRate) ** -termMonths)) / monthlyRate
}
