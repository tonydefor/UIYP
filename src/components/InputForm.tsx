import { creditBand } from '../lib/plainLanguage'
import {
  isNonRealEstateProduct,
  PROVINCE_OPTIONS,
  withProductClosingFeeDefaults,
} from '../lib/underwriting/closingCostDefaults'
import { createRentalProperty } from '../lib/underwriting/rental'
import type {
  LineOfCreditSecurity,
  MortgagePurpose,
  ProvinceCode,
  StudentProgramType,
  UnderwritingInput,
  VehicleCondition,
} from '../lib/underwriting/types'
import { NumberField, SelectField } from './fields'
import { TermTooltip } from './TermTooltip'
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
        <h2 className="font-serif text-lg text-ink">2. Your income & credit</h2>
        <p className="mt-2 text-sm text-slate-600">Income before tax, and bills you already pay.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {borrower.employmentStatus === 'salaried' ? (
            <NumberField
              blankZero
              id="primary-income"
              label="Your yearly income, before tax"
              prefix="$"
              step={1000}
              value={borrower.primaryGrossAnnualIncome}
              onChange={(primaryGrossAnnualIncome) => updateBorrower({ primaryGrossAnnualIncome })}
              hint="Salary or wages for a year, before deductions."
            />
          ) : null}
          <NumberField
            blankZero
            id="co-income"
            label="Partner's yearly income, before tax"
            prefix="$"
            step={1000}
            value={borrower.coBorrowerGrossAnnualIncome}
            onChange={(coBorrowerGrossAnnualIncome) => updateBorrower({ coBorrowerGrossAnnualIncome })}
            hint="Only if someone else is applying with you. Use 0 if it's just you."
          />
          <div>
            <NumberField
              blankZero
              id="credit"
              label="Credit score"
              step={1}
              min={300}
              value={borrower.creditScore}
              onChange={(creditScore) => updateBorrower({ creditScore })}
              hint="A number from your credit report, usually between 300 and 900."
            />
            {borrower.creditScore >= 300 ? (
            <p className="mt-1 text-xs font-medium text-forest">
              {creditBand(borrower.creditScore).label}
              <span className="font-normal text-muted"> — {creditBand(borrower.creditScore).note}</span>
            </p>
            ) : null}
          </div>
          <NumberField
            blankZero
            id="debts"
            label="Your other monthly payments"
            prefix="$"
            step={25}
            value={borrower.monthlyOtherDebts}
            onChange={(monthlyOtherDebts) => updateBorrower({ monthlyOtherDebts })}
            hint="Credit card minimums, car payments, student loans, and similar bills."
          />
        </div>
        <label className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-white p-3 text-sm">
          <input
            id="self-employed"
            className="mt-1 accent-forest"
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
          <span>
            <span className="font-medium">Self-employed?</span>
            <span className="mt-0.5 block text-xs text-muted">
              Use your income from Line 15000 of your last two <TermTooltip termId="cra" /> tax notices.
            </span>
          </span>
        </label>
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
            <span>
              <span className="font-medium">
                Adding a <TermTooltip termId="co_signer">co-signer</TermTooltip>?
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                Someone who promises to help pay if you cannot. Their income and debts are counted too.
              </span>
            </span>
          </label>
          {borrower.coSigner.enabled ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <NumberField
                id="co-signer-income"
                label="Co-signer's yearly income, before tax"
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
                label="Co-signer's monthly housing cost"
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
        </div>
      </section>

      {borrower.employmentStatus === 'self_employed' ? (
        <SelfEmployedCard
          profile={input.selfEmployed}
          onChange={(selfEmployed) => onChange({ ...input, selfEmployed })}
        />
      ) : null}

      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <label className="flex items-start gap-2 text-sm">
          <input
            id="owns-rentals"
            className="mt-1 accent-forest"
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
          <span>
            <span className="font-medium">Own rental properties?</span>
            <span className="mt-0.5 block text-xs text-muted">
              Rent you collect can help, and the mortgages on those homes count as debt.
            </span>
          </span>
        </label>
        {input.rentalProperties.length > 0 ? (
          <div className="mt-4">
            <RentalPortfolio
              properties={input.rentalProperties}
              method={input.rentalIncomeMethod}
              onChange={(rentalProperties, rentalIncomeMethod) =>
                onChange({ ...input, rentalProperties, rentalIncomeMethod })
              }
            />
          </div>
        ) : null}
      </section>

      {isNonRealEstateProduct(product) ? null : (
      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h2 className="font-serif text-lg text-ink">3. Loan & property details</h2>
        <p className="mt-2 text-sm text-slate-600">Only what this loan needs.</p>
        <h3 className="mt-4 text-sm font-medium">Cash needed on closing day</h3>
        <p className="mt-1 text-sm text-muted">Down payment, land transfer tax, and legal or insurance fees.</p>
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
              <span>The home is in Toronto (extra city land-transfer tax)</span>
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
              <span>First home I'm buying (possible tax rebate)</span>
            </label>
          ) : null}
          {product.product === 'mortgage' && product.purpose === 'purchase' ? (
            <label className="flex items-start gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm">
              <input
                id="new-build"
                className="mt-1 accent-forest"
                type="checkbox"
                checked={input.closingCosts.isNewBuild === true}
                onChange={(event) => updateClosingCosts({ isNewBuild: event.target.checked })}
              />
              <span>This is a newly built home</span>
            </label>
          ) : null}
          {product.product === 'mortgage' && product.purpose === 'purchase' && input.closingCosts.isToronto ? (
            <SelectField<'single_family' | 'other'>
              id="toronto-property-kind"
              label="Toronto property type"
              value={input.closingCosts.torontoPropertyKind ?? 'single_family'}
              onChange={(torontoPropertyKind) => updateClosingCosts({ torontoPropertyKind })}
              options={[
                { value: 'single_family', label: 'House with 1 or 2 units' },
                { value: 'other', label: 'Condo or other home' },
              ]}
            />
          ) : null}
          {product.product !== 'line_of_credit' || product.security === 'secured' ? (
            <>
              <NumberField
                id="legal-title"
                label={
                  product.product === 'mortgage' && product.purpose === 'purchase'
                    ? 'Lawyer and title insurance estimate'
                    : 'Lawyer, payout, and appraisal estimate'
                }
                prefix="$"
                step={50}
                value={input.closingCosts.legalAndTitle}
                onChange={(legalAndTitle) => updateClosingCosts({ legalAndTitle })}
              />
              {product.product === 'mortgage' && product.purpose === 'purchase' ? (
                <NumberField
                  id="appraisal-inspection"
                  label="Home appraisal and inspection estimate"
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
          <h3 className="text-sm font-medium text-ink">The home</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <NumberField
              blankZero
              id="value"
              label="Home price or value"
              hint="What you expect to pay, or what the home is worth today."
              prefix="$"
              step={5000}
              value={property.propertyValue}
              onChange={(propertyValue) => updateProperty({ propertyValue })}
            />
            <NumberField
              blankZero
              id="tax"
              label="Property tax each month"
              prefix="$"
              step={10}
              value={property.monthlyPropertyTax}
              onChange={(monthlyPropertyTax) => updateProperty({ monthlyPropertyTax })}
            />
            <NumberField
              blankZero
              id="heat"
              label="Heating each month"
              prefix="$"
              step={10}
              value={property.monthlyHeating}
              onChange={(monthlyHeating) => updateProperty({ monthlyHeating })}
            />
            <NumberField
              id="condo"
              label="Condo fees each month"
              prefix="$"
              step={10}
              value={property.monthlyCondoFees}
              onChange={(monthlyCondoFees) => updateProperty({ monthlyCondoFees })}
              hint="Leave at 0 if it is not a condo. Lenders usually count half of this fee."
            />
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
          <h2 className="font-serif text-lg text-ink">3. Loan & property details</h2>
          <p className="mt-2 text-sm text-slate-600">Only what this loan needs.</p>
          <h3 className="mt-4 text-sm font-medium text-ink">Where you live now</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <NumberField
              id="occupancy"
              label="Rent or housing payment each month"
              hint="What you pay to live somewhere today."
              prefix="$"
              step={25}
              value={property.monthlyOccupancyCost}
              onChange={(monthlyOccupancyCost) => updateProperty({ monthlyOccupancyCost })}
            />
          </div>
        </section>
      )}

      <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
        <h3 className="text-sm font-medium text-ink">The loan itself</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {product.product === 'mortgage' ? (
            <>
              <SelectField<MortgagePurpose>
                id="purpose"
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
              {product.purpose === 'purchase' ? (
                <NumberField
                  id="down"
                  label="Down payment"
                  hint="Cash you put in on day one. The mortgage covers the rest."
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
                  label="New mortgage amount"
                  hint="How much you want the new mortgage to be."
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
                label="Interest rate you were quoted"
                suffix="%"
                step={0.01}
                value={ratePercent(product.contractAnnualRate)}
                onChange={(percent) =>
                  onChange({ ...input, product: { ...product, contractAnnualRate: fromPercent(percent) } })
                }
              />
              <NumberField
                id="amort"
                label="Years to pay it off"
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
                label="How much you want available"
                prefix="$"
                step={1000}
                value={product.requestedLimit}
                onChange={(requestedLimit) =>
                  onChange({ ...input, product: { ...product, requestedLimit } })
                }
              />
              <NumberField
                id="heloc-rate"
                label="Interest rate on the line"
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
                label="Years left on that mortgage"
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
              <SelectField<'unsecured' | 'secured'>
                id="loan-security"
                label="Is an asset backing this loan?"
                value={product.security ?? 'unsecured'}
                onChange={(security) => onChange({ ...input, product: { ...product, security } })}
                options={[
                  { value: 'unsecured', label: 'No — just my income and credit' },
                  { value: 'secured', label: 'Yes — tied to an asset' },
                ]}
              />
              <NumberField
                id="loan-amount"
                label="How much you want to borrow"
                prefix="$"
                step={500}
                value={product.loanAmount}
                onChange={(loanAmount) => onChange({ ...input, product: { ...product, loanAmount } })}
              />
              <NumberField
                id="loan-term"
                label="Months to pay it off"
                suffix="months"
                step={1}
                min={12}
                value={product.termMonths}
                onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })}
              />
              <NumberField
                id="loan-rate"
                label="Interest rate you were quoted"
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
                label="How much credit you want"
                prefix="$"
                step={1000}
                value={product.requestedLimit}
                onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })}
              />
              <SelectField<StudentProgramType>
                id="program-type"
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
                id="student-rate"
                label="Interest rate you were quoted"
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
                label="Price of the vehicle"
                prefix="$"
                step={500}
                value={product.vehiclePrice}
                onChange={(vehiclePrice) => onChange({ ...input, product: { ...product, vehiclePrice } })}
              />
              <NumberField
                id="vehicle-down"
                label="Cash down or trade-in value"
                prefix="$"
                step={250}
                value={product.downPaymentOrTradeIn}
                onChange={(downPaymentOrTradeIn) =>
                  onChange({ ...input, product: { ...product, downPaymentOrTradeIn } })
                }
              />
              <SelectField<VehicleCondition>
                id="vehicle-condition"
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
                id="vehicle-age"
                label="How old the vehicle is"
                suffix="years"
                step={1}
                min={0}
                value={product.vehicleCondition === 'new' ? 0 : product.vehicleAgeYears}
                onChange={(vehicleAgeYears) => onChange({ ...input, product: { ...product, vehicleAgeYears } })}
              />
              <NumberField
                id="vehicle-term"
                label="Months to pay it off"
                suffix="months"
                step={1}
                min={36}
                value={product.termMonths}
                onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })}
              />
              <NumberField
                id="vehicle-rate"
                label="Interest rate you were quoted"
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
                label="Is your home backing this line?"
                value={product.security}
                onChange={(security) => onChange({ ...input, product: { ...product, security } })}
                options={[
                  { value: 'unsecured', label: 'No — just my income and credit' },
                  { value: 'secured', label: 'Yes — tied to my home' },
                ]}
              />
              <NumberField
                id="loc-limit"
                label="How much credit you want"
                prefix="$"
                step={500}
                value={product.requestedLimit}
                onChange={(requestedLimit) =>
                  onChange({ ...input, product: { ...product, requestedLimit } })
                }
              />
              <NumberField
                id="loc-rate"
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
