import type { BorrowerPersonalDetails, MaritalStatus, UnderwritingInput } from '../lib/underwriting/types'
import { EMPTY_PERSONAL_DETAILS } from '../lib/underwriting/personalDetails'

const MARITAL_OPTIONS: { value: MaritalStatus; label: string }[] = [
  { value: '', label: 'Prefer not to say' },
  { value: 'single', label: 'Single' },
  { value: 'married', label: 'Married' },
  { value: 'common-law', label: 'Common-law' },
  { value: 'divorced', label: 'Divorced' },
  { value: 'widowed', label: 'Widowed' },
]

type PersonalDetailsProps = {
  input: UnderwritingInput
  onChange: (input: UnderwritingInput) => void
  title?: string
}

export function PersonalDetails({ input, onChange, title = 'Your details' }: PersonalDetailsProps) {
  const personal = input.personal ?? EMPTY_PERSONAL_DETAILS

  function update(patch: Partial<BorrowerPersonalDetails>) {
    onChange({ ...input, personal: { ...personal, ...patch } })
  }

  return (
    <details className="rounded-[12px] border border-[#cbd5e1] bg-white px-3 py-[5px]">
      <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-[13px] font-semibold text-[#0f2d5c]">
        <span>{title}</span>
        <span aria-hidden="true" className="text-[17px] text-[#1d4ed8]">+</span>
      </summary>
      <p className="mt-2 text-sm text-slate-600">
        Optional — stays in your browser only, never sent to a server or credit bureau. Used to fill your printable report.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2" htmlFor="personal-name">
          <span className="mb-1 block text-sm font-medium text-blue-950">Full name</span>
          <input
            id="personal-name"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            value={personal.fullName}
            autoComplete="name"
            onChange={(event) => update({ fullName: event.target.value })}
          />
        </label>
        <label className="block" htmlFor="personal-dob">
          <span className="mb-1 block text-sm font-medium text-blue-950">Date of birth</span>
          <input
            id="personal-dob"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            type="date"
            value={personal.dateOfBirth}
            onChange={(event) => update({ dateOfBirth: event.target.value })}
          />
        </label>
        <label className="block" htmlFor="personal-marital">
          <span className="mb-1 block text-sm font-medium text-blue-950">Marital status</span>
          <select
            id="personal-marital"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            value={personal.maritalStatus}
            onChange={(event) => update({ maritalStatus: event.target.value as MaritalStatus })}
          >
            {MARITAL_OPTIONS.map((option) => (
              <option key={option.value || 'unset'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block sm:col-span-2" htmlFor="personal-street">
          <span className="mb-1 block text-sm font-medium text-blue-950">Street address</span>
          <input
            id="personal-street"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            value={personal.streetAddress}
            autoComplete="street-address"
            onChange={(event) => update({ streetAddress: event.target.value })}
          />
        </label>
        <label className="block" htmlFor="personal-city">
          <span className="mb-1 block text-sm font-medium text-blue-950">City</span>
          <input
            id="personal-city"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            value={personal.city}
            autoComplete="address-level2"
            onChange={(event) => update({ city: event.target.value })}
          />
        </label>
        <label className="block" htmlFor="personal-postal">
          <span className="mb-1 block text-sm font-medium text-blue-950">Postal code</span>
          <input
            id="personal-postal"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            value={personal.postalCode}
            autoComplete="postal-code"
            onChange={(event) => update({ postalCode: event.target.value })}
          />
        </label>
        <label className="block" htmlFor="personal-email">
          <span className="mb-1 block text-sm font-medium text-blue-950">Email</span>
          <input
            id="personal-email"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            type="email"
            value={personal.email ?? ''}
            autoComplete="email"
            onChange={(event) => update({ email: event.target.value })}
          />
        </label>
        <label className="block" htmlFor="personal-phone">
          <span className="mb-1 block text-sm font-medium text-blue-950">Phone</span>
          <input
            id="personal-phone"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            type="tel"
            value={personal.phone ?? ''}
            autoComplete="tel"
            onChange={(event) => update({ phone: event.target.value })}
          />
        </label>
      </div>
    </details>
  )
}
