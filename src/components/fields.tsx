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
  blankZero?: boolean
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
  blankZero = false,
}: NumberFieldProps) {
  return (
    <label className="flex flex-col gap-[7px]" htmlFor={id}>
      <span className="text-[13px] font-semibold leading-[18px] text-[#0f2d5c]">{label}</span>
      <span className="flex min-h-[46px] items-center rounded-[9px] border border-[#475569] bg-white px-3 focus-within:border-[#1d4ed8]">
        {prefix ? <span className="mr-2 text-[15px] text-[#475569]">{prefix}</span> : null}
        <input
          id={id}
          className="tabular w-full bg-transparent text-[15px] leading-[23px] text-[#1e293b] outline-none"
          type="number"
          inputMode="decimal"
          min={min}
          step={step}
          value={blankZero && value === 0 ? '' : Number.isFinite(value) ? value : 0}
          onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
        />
        {suffix ? <span className="ml-2 text-[15px] text-[#475569]">{suffix}</span> : null}
      </span>
      {hint ? <span className="text-[13px] text-[#475569]">{hint}</span> : null}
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
    <label className="flex flex-col gap-[7px]" htmlFor={id}>
      <span className="text-[13px] font-semibold leading-[18px] text-[#0f2d5c]">{label}</span>
      <input
        id={id}
        className="min-h-[46px] w-full rounded-[9px] border border-[#475569] bg-white px-3 text-[15px] text-[#1e293b] outline-none focus:border-[#1d4ed8]"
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
    <label className="flex flex-col gap-[7px]" htmlFor={id}>
      <span className="text-[13px] font-semibold leading-[18px] text-[#0f2d5c]">{label}</span>
      <select
        id={id}
        className="min-h-[46px] w-full rounded-[9px] border border-[#475569] bg-white px-3 text-[15px] text-[#1e293b] outline-none focus:border-[#1d4ed8]"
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
