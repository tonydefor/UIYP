import type { EmploymentStatus } from './types'

export function employmentBenchmarkNote(status: EmploymentStatus): string {
  if (status === 'self_employed') {
    return 'A-tier uses verified NOA income: the latest year if income declined, otherwise the 2-year average, plus any selected add-backs. B-tier may use the higher of that verified amount and stated or bank-statement income, usually with a higher rate and fees.'
  }
  return 'Salaried income is assessed on stated gross annual employment income for this illustrative pre-qualification.'
}
