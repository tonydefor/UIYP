import type { ReactNode } from 'react'

type NumberFieldProps = {
  id: string
  label: ReactNode
  value: number
  onChange: (value: number) => void
  prefix?: string
  suffix?: string
  step?: number
  min?: number
  hint?: string
}

export function NumberField({
  id,
  label,
  value,
  onChange,
  prefix,
  suffix,
  step = 1,
  min = 0,
  hint,
}: NumberFieldProps) {
  return (
    <label className="block" htmlFor={id}>
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      <span className="flex items-center rounded-md border border-line bg-white px-3 py-2 focus-within:border-forest">
        {prefix ? <span className="mr-2 text-sm text-muted">{prefix}</span> : null}
        <input
          id={id}
          className="tabular w-full bg-transparent text-ink outline-none"
          type="number"
          inputMode="decimal"
          min={min}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
        />
        {suffix ? <span className="ml-2 text-sm text-muted">{suffix}</span> : null}
      </span>
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  )
}

type SelectFieldProps<T extends string> = {
  id: string
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}

type TextFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}

export function TextField({ id, label, value, onChange }: TextFieldProps) {
  return (
    <label className="block" htmlFor={id}>
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      <input
        id={id}
        className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

export function SelectField<T extends string>({
  id,
  label,
  value,
  onChange,
  options,
}: SelectFieldProps<T>) {
  return (
    <label className="block" htmlFor={id}>
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      <select
        id={id}
        className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
