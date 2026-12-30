import {
  BORROWER_PRODUCT_CARDS,
  BORROWER_RESULT_NOTE,
  borrowerCreditLabel,
  borrowerHeadlineCards,
  borrowerNextStepTip,
  verdictCopy,
} from '../lib/plainLanguage'
import { isNonRealEstateProduct, PROVINCE_OPTIONS, withProductClosingFeeDefaults } from '../lib/underwriting/closingCostDefaults'
import { exampleTierForFits } from '../lib/underwriting/lenderDirectory'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import { createRentalProperty } from '../lib/underwriting/rental'
import type { ApprovalCondition } from '../lib/underwriting/approvalConditions'
import type {
  LineOfCreditSecurity,
  MortgagePurpose,
  ProductKind,
  ProvinceCode,
  StudentProgramType,
  TierUnlockLever,
  UnderwritingInput,
  UnderwritingReport,
  VehicleCondition,
} from '../lib/underwriting/types'
import { ApprovalConditionsCard } from './ApprovalConditionsCard'
import { CollateralPanel } from './CollateralPanel'
import { CreditImportPanel } from './CreditImportPanel'
import { DebtPayoutPanel } from './DebtPayoutPanel'
import { NumberField, SelectField } from './fields'
import { useState } from 'react'
import { useGlossary } from './glossary-context'
import { LenderBadgeRow } from './LenderBadges'
import { PersonalDetails } from './PersonalDetails'
import { RentalPortfolio } from './RentalPortfolio'

type BorrowerDashboardProps = {
  step: 'input' | 'result'
  input: UnderwritingInput
  report: UnderwritingReport
  levers: TierUnlockLever[]
  activePreset: string
  conditions: readonly ApprovalCondition[]
  checkedConditionIds: readonly string[]
  onChange: (input: UnderwritingInput) => void
  onSwitchProduct: (kind: ProductKind) => void
  onApplyPreset: (id: string) => void
  onSeeResult: () => void
  onEditNumbers: () => void
  onPrintSummary: () => void
  onToggleCondition: (id: string) => void
  onCheckAllConditions: () => void
  onResetConditions: () => void
}

function ratePercent(decimalRate: number): number {
  return Math.round(decimalRate * 10_000) / 100
}

function fromPercent(percent: number): number {
  return percent / 100
}

export function BorrowerDashboard({
  step,
  input,
  report,
  levers,
  activePreset,
  conditions,
  checkedConditionIds,
  onChange,
  onSwitchProduct,
  onApplyPreset,
  onSeeResult,
  onEditNumbers,
  onPrintSummary,
  onToggleCondition,
  onCheckAllConditions,
  onResetConditions,
}: BorrowerDashboardProps) {
  if (step === 'result') {
    return (
      <BorrowerResult
        report={report}
        levers={levers}
        conditions={conditions}
        checkedConditionIds={checkedConditionIds}
        onEditNumbers={onEditNumbers}
        onPrintSummary={onPrintSummary}
        onToggleCondition={onToggleCondition}
        onCheckAllConditions={onCheckAllConditions}
        onResetConditions={onResetConditions}
      />
    )
  }

  return (
    <BorrowerInput
      input={input}
      report={report}
      activePreset={activePreset}
      onChange={onChange}
      onSwitchProduct={onSwitchProduct}
      onApplyPreset={onApplyPreset}
      onSeeResult={onSeeResult}
    />
  )
}

function BorrowerInput({
  input,
  report,
  activePreset,
  onChange,
  onSwitchProduct,
  onApplyPreset,
  onSeeResult,
}: {
  input: UnderwritingInput
  report: UnderwritingReport
  activePreset: string
  onChange: (input: UnderwritingInput) => void
  onSwitchProduct: (kind: ProductKind) => void
  onApplyPreset: (id: string) => void
  onSeeResult: () => void
}) {
  const { borrower, property, product } = input
  const creditLabel = borrowerCreditLabel(borrower.creditScore)
  const realEstate = !isNonRealEstateProduct(product)
  const [step, setStep] = useState(0)
  const [samplesOpen, setSamplesOpen] = useState(false)
  const steps = ['Product', 'Loan', 'Income and debts', 'Credit report']

  function updateBorrower(patch: Partial<typeof borrower>) {
    onChange({ ...input, borrower: { ...borrower, ...patch } })
  }

  function updateProperty(patch: Partial<typeof property>) {
    const nextProperty = { ...property, ...patch }
    if (product.product === 'mortgage' && product.purpose === 'purchase' && patch.propertyValue !== undefined) {
      onChange({
        ...input,
        property: nextProperty,
        product: { ...product, requestedAmount: Math.max(0, nextProperty.propertyValue - product.downPayment) },
      })
      return
    }
    onChange({ ...input, property: nextProperty })
  }

  return (
    <div className="mx-auto max-w-3xl" data-testid="borrower-input">
      <div className="text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-blue-950 sm:text-4xl">Let&apos;s check your estimate</h2>
        <p className="mt-3 text-base text-slate-600">Answer a few quick questions. We&apos;ll run the numbers behind the scenes.</p>
      </div>

      <div className="mt-5 flex justify-center">
        <button
          type="button"
          className="text-sm font-medium text-blue-800 underline-offset-2 hover:underline"
          aria-expanded={samplesOpen}
          onClick={() => setSamplesOpen((open) => !open)}
        >
          Try a sample
        </button>
      </div>
      {samplesOpen ? (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {SAMPLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.summary}
              className={`rounded-full border px-3 py-1 text-sm ${
                activePreset === preset.id ? 'border-blue-600 bg-blue-600 text-white' : 'border-blue-100 bg-white text-blue-800'
              }`}
              onClick={() => onApplyPreset(preset.id)}
            >
              {preset.name}
            </button>
          ))}
        </div>
      ) : null}

      <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Estimate steps">
        {steps.map((label, index) => (
          <li key={label}>
            <button
              type="button"
              className={`w-full rounded-full px-2 py-2 text-xs font-semibold sm:text-sm ${
                index === step ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-900'
              }`}
              onClick={() => setStep(index)}
            >
              {index + 1}. {label}
            </button>
          </li>
        ))}
      </ol>

      <section className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
        <div className={step === 0 ? '' : 'hidden'}>
        <h3 className="text-xl font-bold tracking-tight text-blue-950">What are you looking for?</h3>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {BORROWER_PRODUCT_CARDS.map((card) => {
            const selected = product.product === card.kind
            return (
              <button
                key={card.kind}
                type="button"
                className={`rounded-xl border px-3 py-3 text-left ${
                  selected ? 'border-blue-600 bg-blue-50' : 'border-blue-100 bg-white'
                }`}
                onClick={() => onSwitchProduct(card.kind)}
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-blue-950">
                  <span aria-hidden="true" className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-800">
                    {card.title.slice(0, 1)}
                  </span>
                  {card.title}
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">{card.subtitle}</span>
              </button>
            )
          })}
        </div>
        </div>

        <div className={step === 1 ? '' : 'hidden'}>
        <h3 className="text-xl font-bold tracking-tight text-blue-950">A bit about the loan</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {product.product === 'mortgage' ? (
            <>
              <SelectField<MortgagePurpose>
                id="borrower-purpose"
                label="Are you buying or refinancing?"
                value={product.purpose}
                onChange={(purpose) => {
                  const nextProduct = {
                    ...product,
                    purpose,
                    requestedAmount:
                      purpose === 'purchase'
                        ? Math.max(0, property.propertyValue - product.downPayment)
                        : product.requestedAmount,
                  }
                  onChange({
                    ...input,
                    product: nextProduct,
                    closingCosts: withProductClosingFeeDefaults(input.closingCosts, product, nextProduct),
                  })
                }}
                options={[
                  { value: 'purchase', label: 'Buying a home' },
                  { value: 'refinance', label: 'Refinancing a home I own' },
                ]}
              />
              <NumberField
                id="borrower-value"
                label="Home price or value"
                prefix="$"
                step={5000}
                value={property.propertyValue}
                onChange={(propertyValue) => updateProperty({ propertyValue })}
              />
              {product.purpose === 'purchase' ? (
                <NumberField
                  id="borrower-down"
                  label="Down payment"
                  prefix="$"
                  step={1000}
                  value={product.downPayment}
                  onChange={(downPayment) =>
                    onChange({
                      ...input,
                      product: {
                        ...product,
                        downPayment,
                        requestedAmount: Math.max(0, property.propertyValue - downPayment),
                      },
                    })
                  }
                />
              ) : (
                <NumberField
                  id="borrower-refi-amount"
                  label="New mortgage amount"
                  prefix="$"
                  step={1000}
                  value={product.requestedAmount}
                  onChange={(requestedAmount) => onChange({ ...input, product: { ...product, requestedAmount } })}
                />
              )}
              <NumberField
                id="borrower-rate"
                label="Interest rate you were quoted"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractAnnualRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractAnnualRate: fromPercent(percent) } })
                }
              />
              <NumberField
                id="borrower-amort"
                label="Years to pay it off"
                suffix="years"
                step={1}
                min={5}
                value={product.amortizationYears}
                onChange={(amortizationYears) => onChange({ ...input, product: { ...product, amortizationYears } })}
              />
            </>
          ) : null}

          {product.product === 'heloc' ? (
            <>
              <NumberField
                id="borrower-heloc-value"
                label="Home value"
                prefix="$"
                step={5000}
                value={property.propertyValue}
                onChange={(propertyValue) => updateProperty({ propertyValue })}
              />
              <NumberField
                id="borrower-heloc-limit"
                label="How much you want available"
                prefix="$"
                step={1000}
                value={product.requestedLimit}
                onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })}
              />
              <NumberField
                id="borrower-heloc-balance"
                label="Mortgage still owing"
                prefix="$"
                step={1000}
                value={product.existingMortgageBalance}
                onChange={(existingMortgageBalance) =>
                  onChange({ ...input, product: { ...product, existingMortgageBalance } })
                }
              />
              <NumberField
                id="borrower-heloc-rate"
                label="Interest rate on the line"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractAnnualRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractAnnualRate: fromPercent(percent) } })
                }
              />
              <NumberField
                id="borrower-heloc-mortgage-rate"
                label="Rate on the current mortgage"
                suffix="%"
                step={0.01}
                value={ratePercent(product.existingMortgageContractRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, existingMortgageContractRate: fromPercent(percent) } })
                }
              />
            </>
          ) : null}

          {product.product === 'line_of_credit' ? (
            <>
              <SelectField<LineOfCreditSecurity>
                id="borrower-security"
                label="Is your home backing this line?"
                value={product.security}
                onChange={(security) => onChange({ ...input, product: { ...product, security } })}
                options={[
                  { value: 'unsecured', label: 'No — just my income and credit' },
                  { value: 'secured', label: 'Yes — tied to my home' },
                ]}
              />
              <NumberField
                id="borrower-loc-limit"
                label="How much credit you want"
                prefix="$"
                step={500}
                value={product.requestedLimit}
                onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })}
              />
              <NumberField
                id="borrower-loc-rate"
                label="Interest rate you were quoted"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractAnnualRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractAnnualRate: fromPercent(percent) } })
                }
              />
              {product.security === 'secured' ? (
                <>
                  <NumberField
                    id="borrower-loc-value"
                    label="Home value"
                    prefix="$"
                    step={5000}
                    value={property.propertyValue}
                    onChange={(propertyValue) => updateProperty({ propertyValue })}
                  />
                  <NumberField
                    id="borrower-loc-mortgage"
                    label="Mortgage still owing"
                    prefix="$"
                    step={1000}
                    value={product.existingMortgageBalance}
                    onChange={(existingMortgageBalance) =>
                      onChange({ ...input, product: { ...product, existingMortgageBalance } })
                    }
                  />
                </>
              ) : null}
            </>
          ) : null}

          {product.product === 'unsecured_loan' ? (
            <>
              <SelectField<'unsecured' | 'secured'>
                id="borrower-loan-security"
                label="Is an asset backing this loan?"
                value={product.security ?? 'unsecured'}
                onChange={(security) => onChange({ ...input, product: { ...product, security } })}
                options={[
                  { value: 'unsecured', label: 'No — just my income and credit' },
                  { value: 'secured', label: 'Yes — tied to an asset' },
                ]}
              />
              <NumberField
                id="borrower-loan-amount"
                label="How much you want to borrow"
                prefix="$"
                step={500}
                value={product.loanAmount}
                onChange={(loanAmount) => onChange({ ...input, product: { ...product, loanAmount } })}
              />
              <NumberField
                id="borrower-loan-term"
                label="Months to pay it off"
                suffix="months"
                step={1}
                min={12}
                value={product.termMonths}
                onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })}
              />
              <NumberField
                id="borrower-loan-rate"
                label="Interest rate you were quoted"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractRate)}
                onChange={(percent) => onChange({ ...input, product: { ...product, contractRate: fromPercent(percent) } })}
              />
            </>
          ) : null}

          {product.product === 'student_loc' ? (
            <>
              <NumberField
                id="borrower-student-limit"
                label="How much credit you want"
                prefix="$"
                step={1000}
                value={product.requestedLimit}
                onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })}
              />
              <SelectField<StudentProgramType>
                id="borrower-program"
                label="What you're studying"
                value={product.programType}
                onChange={(programType) => onChange({ ...input, product: { ...product, programType } })}
                options={[
                  { value: 'undergraduate', label: 'Undergraduate' },
                  { value: 'graduate', label: 'Graduate' },
                  { value: 'professional', label: 'Professional' },
                ]}
              />
              <NumberField
                id="borrower-student-rate"
                label="Interest rate you were quoted"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractRate)}
                onChange={(percent) => onChange({ ...input, product: { ...product, contractRate: fromPercent(percent) } })}
              />
            </>
          ) : null}

          {product.product === 'vehicle_loan' ? (
            <>
              <NumberField
                id="borrower-vehicle-price"
                label="Price of the vehicle"
                prefix="$"
                step={500}
                value={product.vehiclePrice}
                onChange={(vehiclePrice) => onChange({ ...input, product: { ...product, vehiclePrice } })}
              />
              <NumberField
                id="borrower-vehicle-down"
                label="Cash down or trade-in"
                prefix="$"
                step={250}
                value={product.downPaymentOrTradeIn}
                onChange={(downPaymentOrTradeIn) =>
                  onChange({ ...input, product: { ...product, downPaymentOrTradeIn } })
                }
              />
              <SelectField<VehicleCondition>
                id="borrower-vehicle-condition"
                label="New or used"
                value={product.vehicleCondition}
                onChange={(vehicleCondition) =>
                  onChange({
                    ...input,
                    product: {
                      ...product,
                      vehicleCondition,
                      vehicleAgeYears: vehicleCondition === 'new' ? 0 : product.vehicleAgeYears,
                    },
                  })
                }
                options={[
                  { value: 'new', label: 'New' },
                  { value: 'used', label: 'Used' },
                ]}
              />
              <NumberField
                id="borrower-vehicle-term"
                label="Months to pay it off"
                suffix="months"
                step={1}
                min={36}
                value={product.termMonths}
                onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })}
              />
              <NumberField
                id="borrower-vehicle-rate"
                label="Interest rate you were quoted"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractRate)}
                onChange={(percent) => onChange({ ...input, product: { ...product, contractRate: fromPercent(percent) } })}
              />
            </>
          ) : null}

          {realEstate ? (
            <SelectField<ProvinceCode>
              id="borrower-province"
              label="Province"
              value={input.closingCosts.province}
              onChange={(province) =>
                onChange({
                  ...input,
                  closingCosts: {
                    ...input.closingCosts,
                    province,
                    isToronto: province === 'ON' ? input.closingCosts.isToronto : false,
                  },
                })
              }
              options={PROVINCE_OPTIONS}
            />
          ) : (
            <NumberField
              id="borrower-occupancy"
              label="Rent or housing payment each month"
              prefix="$"
              step={25}
              value={property.monthlyOccupancyCost}
              onChange={(monthlyOccupancyCost) => updateProperty({ monthlyOccupancyCost })}
            />
          )}
        </div>
        <div className="mt-4">
          <CollateralPanel input={input} report={report} onChange={onChange} />
        </div>
        </div>

        <div className={step === 2 ? '' : 'hidden'}>
        <h3 className="text-xl font-bold tracking-tight text-blue-950">Your income and monthly payments</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {borrower.employmentStatus === 'salaried' ? (
            <NumberField
              id="borrower-income"
              label="Your yearly income, before tax"
              prefix="$"
              step={1000}
              value={borrower.primaryGrossAnnualIncome}
              onChange={(primaryGrossAnnualIncome) => updateBorrower({ primaryGrossAnnualIncome })}
            />
          ) : null}
          <NumberField
            id="borrower-partner-income"
            label="Partner's yearly income, before tax"
            prefix="$"
            step={1000}
            value={borrower.coBorrowerGrossAnnualIncome}
            onChange={(coBorrowerGrossAnnualIncome) => updateBorrower({ coBorrowerGrossAnnualIncome })}
            hint="Use 0 if it's just you."
          />
          <NumberField
            id="borrower-debts"
            label="Other monthly payments"
            prefix="$"
            step={25}
            value={borrower.monthlyOtherDebts}
            onChange={(monthlyOtherDebts) => updateBorrower({ monthlyOtherDebts })}
            hint="Car, cards, student loans, and similar bills."
          />
          <div className="sm:col-span-2">
            <label className="block" htmlFor="borrower-credit">
              <span className="mb-1 flex items-baseline justify-between gap-3 text-sm font-medium text-blue-950">
                <span>Credit score</span>
                <span className="tabular text-blue-800">
                  {creditLabel} · {borrower.creditScore}
                </span>
              </span>
              <input
                id="borrower-credit"
                className="w-full accent-blue-600"
                type="range"
                min={300}
                max={900}
                step={1}
                value={borrower.creditScore}
                onChange={(event) => updateBorrower({ creditScore: Number(event.target.value) })}
              />
              <span className="mt-1 flex justify-between text-xs text-slate-500">
                <span>Building</span>
                <span>Fair</span>
                <span>Good</span>
                <span>Strong</span>
                <span>Excellent</span>
              </span>
            </label>
          </div>
        </div>

        <div className="mt-8 space-y-3">
          <details className="rounded-xl border border-blue-100 bg-white p-4">
            <summary className="cursor-pointer text-base font-bold tracking-tight text-blue-950">Add a co-signer</summary>
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input
                id="borrower-co-signer"
                className="mt-1 accent-blue-600"
                type="checkbox"
                checked={borrower.coSigner.enabled}
                onChange={(event) =>
                  updateBorrower({ coSigner: { ...borrower.coSigner, enabled: event.target.checked } })
                }
              />
              <span>Someone will co-sign this loan</span>
            </label>
            {borrower.coSigner.enabled ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <NumberField
                  id="borrower-co-income"
                  label="Co-signer's yearly income, before tax"
                  prefix="$"
                  step={1000}
                  value={borrower.coSigner.annualIncome}
                  onChange={(annualIncome) => updateBorrower({ coSigner: { ...borrower.coSigner, annualIncome } })}
                />
                <NumberField
                  id="borrower-co-credit"
                  label="Co-signer credit score"
                  step={1}
                  min={300}
                  value={borrower.coSigner.creditScore}
                  onChange={(creditScore) => updateBorrower({ coSigner: { ...borrower.coSigner, creditScore } })}
                />
                <NumberField
                  id="borrower-co-housing"
                  label="Co-signer's monthly housing cost"
                  prefix="$"
                  step={25}
                  value={borrower.coSigner.monthlyHousingCost}
                  onChange={(monthlyHousingCost) =>
                    updateBorrower({ coSigner: { ...borrower.coSigner, monthlyHousingCost } })
                  }
                />
                <NumberField
                  id="borrower-co-debts"
                  label="Co-signer's other monthly payments"
                  prefix="$"
                  step={25}
                  value={borrower.coSigner.monthlyDebtObligations}
                  onChange={(monthlyDebtObligations) =>
                    updateBorrower({ coSigner: { ...borrower.coSigner, monthlyDebtObligations } })
                  }
                />
              </div>
            ) : null}
          </details>

          <details className="rounded-xl border border-blue-100 bg-white p-4">
            <summary className="cursor-pointer text-base font-bold tracking-tight text-blue-950">
              Self-employed or rental income?
            </summary>
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input
                id="borrower-self-employed"
                className="mt-1 accent-blue-600"
                type="checkbox"
                checked={borrower.employmentStatus === 'self_employed'}
                onChange={(event) => {
                  const employmentStatus = event.target.checked ? 'self_employed' : 'salaried'
                  if (
                    employmentStatus === 'self_employed' &&
                    input.selfEmployed.noaYear1Net <= 0 &&
                    input.selfEmployed.noaYear2Net <= 0 &&
                    borrower.primaryGrossAnnualIncome > 0
                  ) {
                    onChange({
                      ...input,
                      borrower: { ...borrower, employmentStatus },
                      selfEmployed: {
                        ...input.selfEmployed,
                        noaYear1Net: borrower.primaryGrossAnnualIncome,
                        noaYear2Net: borrower.primaryGrossAnnualIncome,
                      },
                    })
                    return
                  }
                  updateBorrower({ employmentStatus })
                }}
              />
              <span>I am self-employed or a business owner</span>
            </label>
            {borrower.employmentStatus === 'self_employed' ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <NumberField
                  id="borrower-noa-1"
                  label="Older tax notice income"
                  prefix="$"
                  step={1000}
                  value={input.selfEmployed.noaYear1Net}
                  onChange={(noaYear1Net) =>
                    onChange({ ...input, selfEmployed: { ...input.selfEmployed, noaYear1Net } })
                  }
                  hint="Line 15000 from the older of your last two tax notices."
                />
                <NumberField
                  id="borrower-noa-2"
                  label="Latest tax notice income"
                  prefix="$"
                  step={1000}
                  value={input.selfEmployed.noaYear2Net}
                  onChange={(noaYear2Net) =>
                    onChange({ ...input, selfEmployed: { ...input.selfEmployed, noaYear2Net } })
                  }
                  hint="Line 15000 from your most recent tax notice."
                />
              </div>
            ) : null}
            <label className="mt-4 flex items-start gap-2 text-sm">
              <input
                id="borrower-rentals"
                className="mt-1 accent-blue-600"
                type="checkbox"
                checked={input.rentalProperties.length > 0}
                onChange={(event) => {
                  if (event.target.checked) {
                    onChange({
                      ...input,
                      rentalProperties:
                        input.rentalProperties.length > 0 ? input.rentalProperties : [createRentalProperty(1)],
                    })
                    return
                  }
                  onChange({ ...input, rentalProperties: [] })
                }}
              />
              <span>I own rental properties</span>
            </label>
            {input.rentalProperties.length > 0 ? (
              <div className="mt-3">
                <RentalPortfolio
                  properties={input.rentalProperties}
                  method={input.rentalIncomeMethod}
                  onChange={(rentalProperties, rentalIncomeMethod) =>
                    onChange({ ...input, rentalProperties, rentalIncomeMethod })
                  }
                />
              </div>
            ) : null}
          </details>

          {realEstate ? (
            <details className="rounded-xl border border-blue-100 bg-white p-4">
              <summary className="cursor-pointer text-base font-bold tracking-tight text-blue-950">Home costs</summary>
              <p className="mt-2 text-sm text-slate-600">Tax, heat, and condo fees help the estimate. Leave the defaults if you are unsure.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <NumberField
                  id="borrower-tax"
                  label="Property tax each month"
                  prefix="$"
                  step={10}
                  value={property.monthlyPropertyTax}
                  onChange={(monthlyPropertyTax) => updateProperty({ monthlyPropertyTax })}
                />
                <NumberField
                  id="borrower-heat"
                  label="Heating each month"
                  prefix="$"
                  step={10}
                  value={property.monthlyHeating}
                  onChange={(monthlyHeating) => updateProperty({ monthlyHeating })}
                />
                <NumberField
                  id="borrower-condo"
                  label="Condo fees each month"
                  prefix="$"
                  step={10}
                  value={property.monthlyCondoFees}
                  onChange={(monthlyCondoFees) => updateProperty({ monthlyCondoFees })}
                />
              </div>
            </details>
          ) : null}

          <PersonalDetails
            input={input}
            title="Add your details for the printable summary"
            onChange={onChange}
          />
          <DebtPayoutPanel input={input} report={report} onChange={onChange} />
        </div>
        </div>

        <div className={step === 3 ? '' : 'hidden'}>
          <h3 className="text-xl font-bold tracking-tight text-blue-950">Your credit</h3>
          <p className="mt-2 text-sm text-slate-600">Import a credit report if you have one. You can also continue without it.</p>
          <div className="mt-4">
            <CreditImportPanel input={input} onApply={onChange} compact />
          </div>
        </div>

        <div className="mt-8 flex gap-3">
          {step > 0 ? (
            <button
              type="button"
              className="rounded-full border border-blue-100 px-4 py-3 text-sm font-semibold text-blue-950"
              onClick={() => setStep((current) => current - 1)}
            >
              Back
            </button>
          ) : null}
          {step < 3 ? (
            <button
              type="button"
              className="flex-1 rounded-full bg-blue-600 px-5 py-3 text-base font-semibold text-white"
              onClick={() => setStep((current) => current + 1)}
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              className="flex-1 rounded-full bg-blue-600 px-5 py-3 text-base font-semibold text-white"
              onClick={onSeeResult}
            >
              See my result →
            </button>
          )}
        </div>
      </section>
    </div>
  )
}

function BorrowerResult({
  report,
  levers,
  conditions,
  checkedConditionIds,
  onEditNumbers,
  onPrintSummary,
  onToggleCondition,
  onCheckAllConditions,
  onResetConditions,
}: {
  report: UnderwritingReport
  levers: TierUnlockLever[]
  conditions: readonly ApprovalCondition[]
  checkedConditionIds: readonly string[]
  onEditNumbers: () => void
  onPrintSummary: () => void
  onToggleCondition: (id: string) => void
  onCheckAllConditions: () => void
  onResetConditions: () => void
}) {
  const { openGlossary } = useGlossary()
  const verdict = verdictCopy(report)
  const cards = borrowerHeadlineCards(report)
  const exampleTier = exampleTierForFits({
    A: report.tiers.find((tier) => tier.tier === 'A')?.fit ?? 'not_applicable',
    B: report.tiers.find((tier) => tier.tier === 'B')?.fit ?? 'not_applicable',
    C: report.tiers.find((tier) => tier.tier === 'C')?.fit ?? 'not_applicable',
  })

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="borrower-result">
      <section className="rounded-2xl border border-blue-100 bg-white p-5 text-center shadow-sm sm:p-8">
        <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-blue-950 sm:text-5xl">{verdict.headline}</h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">{BORROWER_RESULT_NOTE}</p>
        <dl className="mt-8 grid gap-3 sm:grid-cols-3">
          {cards.map((card) => (
            <div key={card.id} className="rounded-xl bg-blue-50/70 px-3 py-4">
              <dt className="text-xs font-medium text-blue-800">{card.label}</dt>
              <dd className="tabular mt-2 text-2xl font-bold text-blue-950">{card.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mx-auto mt-6 max-w-xl text-sm leading-6 text-slate-700">{borrowerNextStepTip(report, levers)}</p>
        {report.debtPayout.items.length > 0 ? (
          <div className="mx-auto mt-6 grid max-w-xl gap-3 text-left sm:grid-cols-3" data-testid="borrower-payout-summary">
            <div className="rounded-xl border border-blue-100 px-3 py-3">
              <p className="text-xs text-blue-800">Debt share before</p>
              <p className="mt-1 text-xl font-bold text-blue-950">{report.debtPayout.before.tdsPercent.toFixed(1)}%</p>
            </div>
            <div className="rounded-xl border border-blue-100 px-3 py-3">
              <p className="text-xs text-blue-800">Debt share after</p>
              <p className="mt-1 text-xl font-bold text-blue-950">{report.debtPayout.after.tdsPercent.toFixed(1)}%</p>
            </div>
            <div className="rounded-xl border border-blue-100 px-3 py-3">
              <p className="text-xs text-blue-800">Payout total</p>
              <p className="mt-1 text-xl font-bold text-blue-950">
                {report.debtPayout.items.some((item) => item.balance === null)
                  ? 'Balance still needed'
                  : report.debtPayout.totalPayoutBalance.toLocaleString('en-CA', { style: 'currency', currency: 'CAD' })}
              </p>
            </div>
            {report.debtPayout.items.some((item) => item.balance === null) ? (
              <p className="text-sm text-slate-700 sm:col-span-3">
                Add the balance for each debt being paid out so the payout total can be shown.
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      {exampleTier ? (
        <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <h3 className="text-lg font-bold tracking-tight text-blue-950">Example lenders</h3>
          <LenderBadgeRow tier={exampleTier} />
        </section>
      ) : null}

      <ApprovalConditionsCard
        conditions={conditions}
        checkedIds={checkedConditionIds}
        idPrefix="borrower"
        compact
        onToggle={onToggleCondition}
        onCheckAll={onCheckAllConditions}
        onReset={onResetConditions}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button
          type="button"
          className="rounded-full bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          onClick={onEditNumbers}
        >
          Edit my numbers
        </button>
        <button
          type="button"
          className="rounded-full border border-blue-100 bg-white px-4 py-2.5 text-sm font-semibold text-blue-950"
          onClick={onPrintSummary}
        >
          Print / save summary
        </button>
        <button
          type="button"
          className="rounded-full border border-blue-100 bg-white px-4 py-2.5 text-sm font-semibold text-blue-950"
          onClick={() => openGlossary()}
        >
          Glossary
        </button>
      </div>
    </div>
  )
}
