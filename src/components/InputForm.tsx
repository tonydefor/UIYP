import {
  isNonRealEstateProduct,
  PROVINCE_OPTIONS,
  withProductClosingFeeDefaults,
} from '../lib/underwriting/closingCostDefaults'
import type {
  EmploymentStatus,
  LineOfCreditSecurity,
  MortgagePurpose,
  ProvinceCode,
  StudentProgramType,
  UnderwritingInput,
  VehicleCondition,
} from '../lib/underwriting/types'
import { NumberField, SelectField } from './fields'
import { RentalPortfolio } from './RentalPortfolio'
import { SelfEmployedCard } from './SelfEmployedCard'

type InputFormProps = {
  input: UnderwritingInput
  onChange: (input: UnderwritingInput) => void
}

function ratePercent(decimalRate: number): number {
  return Math.round(decimalRate * 10_000) / 100
}

function fromPercent(percent: number): number {
  return percent / 100
}

export function InputForm({ input, onChange }: InputFormProps) {
  const { borrower, property, product } = input

  function updateBorrower(patch: Partial<typeof borrower>) {
    onChange({ ...input, borrower: { ...borrower, ...patch } })
  }

  function updateClosingCosts(patch: Partial<typeof input.closingCosts>) {
    onChange({ ...input, closingCosts: { ...input.closingCosts, ...patch } })
  }

  function updateProperty(patch: Partial<typeof property>) {
    const nextProperty = { ...property, ...patch }
    if (product.product === 'mortgage' && product.purpose === 'purchase' && patch.propertyValue !== undefined) {
      const loan = Math.max(0, nextProperty.propertyValue - product.downPayment)
      onChange({
        ...input,
        property: nextProperty,
        product: { ...product, requestedAmount: loan },
      })
      return
    }
    onChange({ ...input, property: nextProperty })
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg text-ink">Borrower</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {borrower.employmentStatus === 'salaried' ? (
            <NumberField
              id="primary-income"
              label="Primary gross annual income"
              prefix="$"
              step={1000}
              value={borrower.primaryGrossAnnualIncome}
              onChange={(primaryGrossAnnualIncome) => updateBorrower({ primaryGrossAnnualIncome })}
            />
          ) : null}
          <NumberField
            id="co-income"
            label="Co-borrower gross annual income"
            prefix="$"
            step={1000}
            value={borrower.coBorrowerGrossAnnualIncome}
            onChange={(coBorrowerGrossAnnualIncome) => updateBorrower({ coBorrowerGrossAnnualIncome })}
          />
          <SelectField<EmploymentStatus>
            id="employment"
            label="Employment status"
            value={borrower.employmentStatus}
            onChange={(employmentStatus) => {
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
            options={[
              { value: 'salaried', label: 'Salaried' },
              { value: 'self_employed', label: 'Self-employed' },
            ]}
          />
          <NumberField
            id="credit"
            label="Credit score"
            step={1}
            min={300}
            value={borrower.creditScore}
            onChange={(creditScore) => updateBorrower({ creditScore })}
          />
          <NumberField
            id="debts"
            label="Other monthly debt payments"
            prefix="$"
            step={25}
            value={borrower.monthlyOtherDebts}
            onChange={(monthlyOtherDebts) => updateBorrower({ monthlyOtherDebts })}
            hint="Car loans, cards, student loans, support payments."
          />
        </div>
        <div className="mt-4 rounded-lg border border-line bg-white p-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              id="co-signer"
              className="mt-1 accent-forest"
              type="checkbox"
              checked={borrower.coSigner.enabled}
              onChange={(event) =>
                updateBorrower({ coSigner: { ...borrower.coSigner, enabled: event.target.checked } })
              }
            />
            <span>Co-signer / Guarantor</span>
          </label>
          {borrower.coSigner.enabled ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <NumberField
                id="co-signer-income"
                label="Co-signer gross annual income"
                prefix="$"
                step={1000}
                value={borrower.coSigner.annualIncome}
                onChange={(annualIncome) =>
                  updateBorrower({ coSigner: { ...borrower.coSigner, annualIncome } })
                }
              />
              <NumberField
                id="co-signer-credit"
                label="Co-signer credit score"
                step={1}
                min={300}
                value={borrower.coSigner.creditScore}
                onChange={(creditScore) =>
                  updateBorrower({ coSigner: { ...borrower.coSigner, creditScore } })
                }
              />
              <NumberField
                id="co-signer-housing"
                label="Co-signer monthly housing cost"
                prefix="$"
                step={25}
                value={borrower.coSigner.monthlyHousingCost}
                onChange={(monthlyHousingCost) =>
                  updateBorrower({ coSigner: { ...borrower.coSigner, monthlyHousingCost } })
                }
                hint="Own mortgage or rent, plus tax and heat."
              />
              <NumberField
                id="co-signer-debts"
                label="Co-signer monthly debt obligations"
                prefix="$"
                step={25}
                value={borrower.coSigner.monthlyDebtObligations}
                onChange={(monthlyDebtObligations) =>
                  updateBorrower({ coSigner: { ...borrower.coSigner, monthlyDebtObligations } })
                }
              />
            </div>
          ) : null}
        </div>
      </section>

      {borrower.employmentStatus === 'self_employed' ? (
        <SelfEmployedCard
          profile={input.selfEmployed}
          onChange={(selfEmployed) => onChange({ ...input, selfEmployed })}
        />
      ) : null}

      <RentalPortfolio
        properties={input.rentalProperties}
        method={input.rentalIncomeMethod}
        onChange={(rentalProperties, rentalIncomeMethod) =>
          onChange({ ...input, rentalProperties, rentalIncomeMethod })
        }
      />

      {isNonRealEstateProduct(product) ? null : (
      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg text-ink">Closing costs</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <SelectField<ProvinceCode>
              id="province"
              label="Province"
              value={input.closingCosts.province}
              onChange={(province) =>
                updateClosingCosts({
                  province,
                  isToronto: province === 'ON' ? input.closingCosts.isToronto : false,
                })
              }
              options={PROVINCE_OPTIONS}
            />
          </div>
          {product.product === 'mortgage' && product.purpose === 'purchase' && input.closingCosts.province === 'ON' ? (
            <label className="flex items-start gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm">
              <input
                id="toronto-mltt"
                className="mt-1 accent-forest"
                type="checkbox"
                checked={input.closingCosts.isToronto}
                onChange={(event) => updateClosingCosts({ isToronto: event.target.checked })}
              />
              <span>Toronto (municipal LTT)</span>
            </label>
          ) : null}
          {product.product === 'mortgage' && product.purpose === 'purchase' ? (
            <label className="flex items-start gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm">
              <input
                id="first-time-buyer"
                className="mt-1 accent-forest"
                type="checkbox"
                checked={input.closingCosts.isFirstTimeBuyer}
                onChange={(event) => updateClosingCosts({ isFirstTimeBuyer: event.target.checked })}
              />
              <span>First-time home buyer</span>
            </label>
          ) : null}
          {product.product !== 'line_of_credit' || product.security === 'secured' ? (
            <>
              <NumberField
                id="legal-title"
                label={
                  product.product === 'mortgage' && product.purpose === 'purchase'
                    ? 'Legal and title estimate'
                    : 'Legal, discharge, and appraisal estimate'
                }
                prefix="$"
                step={50}
                value={input.closingCosts.legalAndTitle}
                onChange={(legalAndTitle) => updateClosingCosts({ legalAndTitle })}
              />
              {product.product === 'mortgage' && product.purpose === 'purchase' ? (
                <NumberField
                  id="appraisal-inspection"
                  label="Appraisal and inspection estimate"
                  prefix="$"
                  step={50}
                  value={input.closingCosts.appraisalAndInspection}
                  onChange={(appraisalAndInspection) => updateClosingCosts({ appraisalAndInspection })}
                />
              ) : null}
            </>
          ) : null}
        </div>
      </section>
      )}

      {!isNonRealEstateProduct(product) ? (
        <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
          <h2 className="font-serif text-lg text-ink">Property</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <NumberField
              id="value"
              label="Property value"
              prefix="$"
              step={5000}
              value={property.propertyValue}
              onChange={(propertyValue) => updateProperty({ propertyValue })}
            />
            <NumberField
              id="tax"
              label="Monthly property tax"
              prefix="$"
              step={10}
              value={property.monthlyPropertyTax}
              onChange={(monthlyPropertyTax) => updateProperty({ monthlyPropertyTax })}
            />
            <NumberField
              id="heat"
              label="Monthly heating"
              prefix="$"
              step={10}
              value={property.monthlyHeating}
              onChange={(monthlyHeating) => updateProperty({ monthlyHeating })}
            />
            <NumberField
              id="condo"
              label="Monthly condo fees"
              prefix="$"
              step={10}
              value={property.monthlyCondoFees}
              onChange={(monthlyCondoFees) => updateProperty({ monthlyCondoFees })}
              hint="GDS and TDS include 50% of condo fees."
            />
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
          <h2 className="font-serif text-lg text-ink">Housing cost</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <NumberField
              id="occupancy"
              label="Monthly rent or housing payment"
              prefix="$"
              step={25}
              value={property.monthlyOccupancyCost}
              onChange={(monthlyOccupancyCost) => updateProperty({ monthlyOccupancyCost })}
            />
          </div>
        </section>
      )}

      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg text-ink">Product details</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {product.product === 'mortgage' ? (
            <>
              <SelectField<MortgagePurpose>
                id="purpose"
                label="Mortgage purpose"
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
                  { value: 'purchase', label: 'Purchase' },
                  { value: 'refinance', label: 'Refinance' },
                ]}
              />
              {product.purpose === 'purchase' ? (
                <NumberField
                  id="down"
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
                  id="refi-amount"
                  label="Refinance amount"
                  prefix="$"
                  step={1000}
                  value={product.requestedAmount}
                  onChange={(requestedAmount) =>
                    onChange({ ...input, product: { ...product, requestedAmount } })
                  }
                />
              )}
              <NumberField
                id="contract-rate"
                label="Contract rate"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractAnnualRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractAnnualRate: fromPercent(percent) } })
                }
              />
              <NumberField
                id="amort"
                label="Amortization"
                suffix="years"
                step={1}
                min={5}
                value={product.amortizationYears}
                onChange={(amortizationYears) =>
                  onChange({ ...input, product: { ...product, amortizationYears } })
                }
              />
            </>
          ) : null}

          {product.product === 'heloc' ? (
            <>
              <NumberField
                id="heloc-limit"
                label="Requested HELOC limit"
                prefix="$"
                step={1000}
                value={product.requestedLimit}
                onChange={(requestedLimit) =>
                  onChange({ ...input, product: { ...product, requestedLimit } })
                }
              />
              <NumberField
                id="heloc-rate"
                label="HELOC contract rate"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractAnnualRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractAnnualRate: fromPercent(percent) } })
                }
              />
              <NumberField
                id="existing-balance"
                label="Existing mortgage balance"
                prefix="$"
                step={1000}
                value={product.existingMortgageBalance}
                onChange={(existingMortgageBalance) =>
                  onChange({ ...input, product: { ...product, existingMortgageBalance } })
                }
              />
              <NumberField
                id="existing-rate"
                label="Existing mortgage contract rate"
                suffix="%"
                step={0.01}
                value={ratePercent(product.existingMortgageContractRate)}
                onChange={(percent) =>
                  onChange({
                    ...input,
                    product: { ...product, existingMortgageContractRate: fromPercent(percent) },
                  })
                }
              />
              <NumberField
                id="existing-amort"
                label="Existing mortgage amortization"
                suffix="years"
                step={1}
                min={1}
                value={product.existingMortgageAmortizationYears}
                onChange={(existingMortgageAmortizationYears) =>
                  onChange({ ...input, product: { ...product, existingMortgageAmortizationYears } })
                }
              />
            </>
          ) : null}

          {product.product === 'unsecured_loan' ? (
            <>
              <NumberField
                id="loan-amount"
                label="Loan amount"
                prefix="$"
                step={500}
                value={product.loanAmount}
                onChange={(loanAmount) => onChange({ ...input, product: { ...product, loanAmount } })}
              />
              <NumberField
                id="loan-term"
                label="Term"
                suffix="months"
                step={1}
                min={12}
                value={product.termMonths}
                onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })}
              />
              <NumberField
                id="loan-rate"
                label="Contract rate"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractRate: fromPercent(percent) } })
                }
              />
            </>
          ) : null}

          {product.product === 'student_loc' ? (
            <>
              <NumberField
                id="student-limit"
                label="Requested limit"
                prefix="$"
                step={1000}
                value={product.requestedLimit}
                onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })}
              />
              <SelectField<StudentProgramType>
                id="program-type"
                label="Program"
                value={product.programType}
                onChange={(programType) => onChange({ ...input, product: { ...product, programType } })}
                options={[
                  { value: 'undergraduate', label: 'Undergraduate' },
                  { value: 'graduate', label: 'Graduate' },
                  { value: 'professional', label: 'Professional' },
                ]}
              />
              <NumberField
                id="student-rate"
                label="Contract rate"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractRate: fromPercent(percent) } })
                }
              />
            </>
          ) : null}

          {product.product === 'vehicle_loan' ? (
            <>
              <NumberField
                id="vehicle-price"
                label="Vehicle price"
                prefix="$"
                step={500}
                value={product.vehiclePrice}
                onChange={(vehiclePrice) => onChange({ ...input, product: { ...product, vehiclePrice } })}
              />
              <NumberField
                id="vehicle-down"
                label="Down payment or trade-in"
                prefix="$"
                step={250}
                value={product.downPaymentOrTradeIn}
                onChange={(downPaymentOrTradeIn) =>
                  onChange({ ...input, product: { ...product, downPaymentOrTradeIn } })
                }
              />
              <SelectField<VehicleCondition>
                id="vehicle-condition"
                label="Condition"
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
                id="vehicle-age"
                label="Vehicle age"
                suffix="years"
                step={1}
                min={0}
                value={product.vehicleCondition === 'new' ? 0 : product.vehicleAgeYears}
                onChange={(vehicleAgeYears) => onChange({ ...input, product: { ...product, vehicleAgeYears } })}
              />
              <NumberField
                id="vehicle-term"
                label="Term"
                suffix="months"
                step={1}
                min={36}
                value={product.termMonths}
                onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })}
              />
              <NumberField
                id="vehicle-rate"
                label="Contract rate"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractRate: fromPercent(percent) } })
                }
              />
            </>
          ) : null}

          {product.product === 'line_of_credit' ? (
            <>
              <SelectField<LineOfCreditSecurity>
                id="security"
                label="Security"
                value={product.security}
                onChange={(security) => onChange({ ...input, product: { ...product, security } })}
                options={[
                  { value: 'unsecured', label: 'Unsecured' },
                  { value: 'secured', label: 'Secured against property' },
                ]}
              />
              <NumberField
                id="loc-limit"
                label="Requested limit"
                prefix="$"
                step={500}
                value={product.requestedLimit}
                onChange={(requestedLimit) =>
                  onChange({ ...input, product: { ...product, requestedLimit } })
                }
              />
              <NumberField
                id="loc-rate"
                label="Contract rate"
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
                    id="loc-mortgage"
                    label="Existing mortgage balance"
                    prefix="$"
                    step={1000}
                    value={product.existingMortgageBalance}
                    onChange={(existingMortgageBalance) =>
                      onChange({ ...input, product: { ...product, existingMortgageBalance } })
                    }
                  />
                  <NumberField
                    id="loc-mortgage-rate"
                    label="Existing mortgage contract rate"
                    suffix="%"
                    step={0.01}
                    value={ratePercent(product.existingMortgageContractRate)}
                    onChange={(percent) =>
                      onChange({
                        ...input,
                        product: { ...product, existingMortgageContractRate: fromPercent(percent) },
                      })
                    }
                  />
                </>
              ) : null}
            </>
          ) : null}
        </div>
      </section>
    </div>
  )
}
