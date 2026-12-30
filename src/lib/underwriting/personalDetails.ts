import type { BorrowerPersonalDetails, MaritalStatus } from './types'

export const EMPTY_PERSONAL_DETAILS: BorrowerPersonalDetails = {
  fullName: '',
  dateOfBirth: '',
  streetAddress: '',
  city: '',
  postalCode: '',
  maritalStatus: '',
  email: '',
  phone: '',
}

const MARITAL_LABEL: Record<Exclude<MaritalStatus, ''>, string> = {
  single: 'Single',
  married: 'Married',
  'common-law': 'Common-law',
  divorced: 'Divorced',
  widowed: 'Widowed',
}

export function maritalStatusLabel(status: MaritalStatus): string {
  if (!status) {
    return ''
  }
  return MARITAL_LABEL[status]
}

export type PersonalDetailLine = {
  label: string
  value: string
}

/** Only filled fields, so a blank profile adds nothing to a printed summary. */
export function formatPersonalDetailsLines(personal: BorrowerPersonalDetails | undefined): PersonalDetailLine[] {
  if (!personal) {
    return []
  }
  const cityLine = [personal.city.trim(), personal.postalCode.trim()].filter(Boolean).join(' ')
  const candidates: PersonalDetailLine[] = [
    { label: 'Name', value: personal.fullName.trim() },
    { label: 'Date of birth', value: personal.dateOfBirth.trim() },
    { label: 'Address', value: personal.streetAddress.trim() },
    { label: 'City', value: cityLine },
    { label: 'Marital status', value: maritalStatusLabel(personal.maritalStatus) },
    { label: 'Email', value: (personal.email ?? '').trim() },
    { label: 'Phone', value: (personal.phone ?? '').trim() },
  ]
  return candidates.filter((line) => line.value.length > 0)
}
