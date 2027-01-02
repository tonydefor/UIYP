import { useCallback, useMemo, useRef, useState } from 'react'
import {
  BORROWER_RESULT_NOTE,
  borrowerHeadlineCards,
  borrowerNextStepTip,
  verdictCopy,
} from '../lib/plainLanguage'
import { productUsesCollateral } from '../lib/underwriting/collateral'
import { isNonRealEstateProduct, PROVINCE_OPTIONS, withProductClosingFeeDefaults } from '../lib/underwriting/closingCostDefaults'
import { exampleTierForFits } from '../lib/underwriting/lenderDirectory'
import { detailsMissingMessage } from '../lib/caseReady'
import { collectionReportNote } from '../lib/underwriting/creditReport'
import { SAMPLE_PRESETS } from '../lib/underwriting/presets'
import { BENCHMARK_RULES_EFFECTIVE_DATE } from '../lib/underwriting/constants'
import type { ApprovalCondition } from '../lib/underwriting/approvalConditions'
import type {
  MortgagePurpose,
  ProductKind,
  ProvinceCode,
  TierUnlockLever,
  UnderwritingInput,
  UnderwritingReport,
} from '../lib/underwriting/types'
import { ApprovalConditionsCard } from './ApprovalConditionsCard'
import { CollateralPanel } from './CollateralPanel'
import { CreditImportPanel } from './CreditImportPanel'
import { DebtPayoutPanel } from './DebtPayoutPanel'
import { NumberField, SelectField } from './fields'
import { LenderBadgeRow } from './LenderBadges'
import { PersonalDetails } from './PersonalDetails'

type FlowStep = 'start' | 'details' | 'import' | 'review' | 'debts' | 'collateral' | 'result'

type BorrowerFlowProps = {
  input: UnderwritingInput
  report: UnderwritingReport
  levers: TierUnlockLever[]
  activePreset: string
  conditions: readonly ApprovalCondition[]
  checkedConditionIds: readonly string[]
  onChange: (input: UnderwritingInput) => void
  onSwitchProduct: (kind: ProductKind) => void
  onApplyPreset: (id: string) => void
  onStartOver: () => void
  onPrintSummary: () => void
  onToggleCondition: (id: string) => void
  onCheckAllConditions: () => void
  onResetConditions: () => void
}

const PRODUCT_ICONS: Record<ProductKind, string> = {
  mortgage: '/icons/mortgage-icon-4ba6add5.svg',
  heloc: '/icons/home-equity-line-of-credit-icon-cf6b0d37.svg',
  line_of_credit: '/icons/line-of-credit-icon-a333147c.svg',
  unsecured_loan: '/icons/personal-loan-icon-ad095036.svg',
  student_loc: '/icons/student-line-of-credit-icon-1b5c28be.svg',
  vehicle_loan: '/icons/car-loan-icon-5e14c078.svg',
}

const PRODUCT_COPY: Record<ProductKind, { title: string; subtitle: string }> = {
  mortgage: { title: 'Mortgage', subtitle: 'Buy or refinance a home' },
  heloc: { title: 'Home equity line of credit', subtitle: 'Borrow against your home' },
  line_of_credit: { title: 'Line of credit', subtitle: 'Borrow as you need it' },
  unsecured_loan: { title: 'Personal loan', subtitle: 'Borrow a fixed amount' },
  student_loc: { title: 'Student line of credit', subtitle: 'Cover school costs' },
  vehicle_loan: { title: 'Car loan', subtitle: 'Finance a vehicle' },
}

function ratePercent(decimalRate: number): number {
  return Math.round(decimalRate * 10_000) / 100
}

export function BorrowerFlow(props: BorrowerFlowProps) {
  const { input, report, activePreset, onChange, onSwitchProduct, onApplyPreset, onStartOver } = props
  const [step, setStep] = useState<FlowStep>('start')
  const [imported, setImported] = useState(false)
  const [samplesOpen, setSamplesOpen] = useState(false)
  const [debtsEntered, setDebtsEntered] = useState(Boolean(activePreset))
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const applyReviewRef = useRef<(() => void) | null>(null)
  const registerApply = useCallback((apply: (() => void) | null) => {
    applyReviewRef.current = apply
  }, [])
  const secured = productUsesCollateral(input)
  const steps = useMemo(() => {
    const list: { id: FlowStep; label: string }[] = [
      { id: 'details', label: 'Your details' },
      { id: 'import', label: 'Credit report' },
    ]
    if (imported) list.push({ id: 'review', label: 'Review report' })
    list.push({ id: 'debts', label: 'Monthly debts' })
    if (secured) list.push({ id: 'collateral', label: 'Collateral' })
    list.push({ id: 'result', label: 'Estimate' })
    return list
  }, [imported, secured])

  const stepIndex = steps.findIndex((item) => item.id === step)

  function updateInput(next: UnderwritingInput) {
    onChange(next)
    if (!detailsError?.includes('payment was not found')) return
    const unresolved = (next.debts ?? []).some((debt) => debt.paymentUnread && !debt.paidOut)
    if (!unresolved) setDetailsError(null)
  }

  function goNext() {
    if (step === 'details') {
      const message = detailsMissingMessage(input, debtsEntered || Boolean(activePreset))
      if (message) {
        setDetailsError(message)
        return
      }
      setDetailsError(null)
      setStep('import')
    }
    else if (step === 'import') setStep(imported ? 'review' : 'debts')
    else if (step === 'review') {
      applyReviewRef.current?.()
      setStep('debts')
    }
    else if (step === 'debts') {
      if ((input.debts ?? []).some((debt) => debt.paymentUnread && !debt.paidOut)) {
        setDetailsError('Enter a payment, choose no payment, or leave out each account whose payment was not found.')
        return
      }
      setDetailsError(null)
      setStep(secured ? 'collateral' : 'result')
    }
    else if (step === 'collateral') setStep('result')
  }

  function goBack() {
    if (step === 'details') setStep('start')
    else if (step === 'import') setStep('details')
    else if (step === 'review') setStep('import')
    else if (step === 'debts') setStep(imported ? 'review' : 'import')
    else if (step === 'collateral') setStep('debts')
    else if (step === 'result') setStep(secured ? 'collateral' : 'debts')
  }

  if (step === 'start') {
    return (
      <div className="mx-auto w-full max-w-[1152px]" data-testid="borrower-start">
        <section className="rounded-[16px] bg-[#eff6ff] p-5 sm:p-[34px]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-bold tracking-[0.06em] text-[#1d4ed8]">CANADIAN BORROWING ESTIMATES</p>
              <h2 className="mt-2 text-[32px] font-bold leading-[37px] tracking-[-0.025em] text-[#0f2d5c] sm:text-[52px] sm:leading-[58px]">
                Let&apos;s check your estimate
              </h2>
              <p className="mt-3 max-w-xl text-[15px] leading-[23px] text-[#1e293b]">
                Pick what you&apos;d like to borrow for. We&apos;ll ask a few simple questions, then show where you stand.
              </p>
            </div>
            <div className="hidden w-[243px] rounded-[13px] bg-white p-[18px] lg:block">
              <p className="text-[11px] font-bold tracking-[0.06em] text-[#1d4ed8]">WHAT TO EXPECT</p>
              <ol className="mt-2 space-y-2 text-[13px] text-[#1e293b]">
                <li><span className="mr-2 font-semibold text-[#1d4ed8]">01</span>Choose a product</li>
                <li><span className="mr-2 font-semibold text-[#1d4ed8]">02</span>Tell us about yourself</li>
                <li><span className="mr-2 font-semibold text-[#1d4ed8]">03</span>Get your estimate</li>
              </ol>
            </div>
          </div>
        </section>
        <div className="mt-6 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[24px] font-semibold leading-[30px] text-[#0f2d5c]">What would you like to borrow for?</h3>
            <p className="mt-1 text-[13px] text-[#475569]">Choose one to get started.</p>
          </div>
          <button type="button" className="text-[13px] font-semibold text-[#1d4ed8]" onClick={() => setSamplesOpen((open) => !open)}>
            Try a sample
          </button>
        </div>
        {samplesOpen ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`rounded-[20px] border px-3 py-1 text-[13px] ${activePreset === preset.id ? 'border-[#1d4ed8] bg-[#eff6ff]' : 'border-[#cbd5e1]'}`}
                onClick={() => onApplyPreset(preset.id)}
              >
                {preset.name}
              </button>
            ))}
          </div>
        ) : null}
        <div className="mt-4 grid grid-cols-2 gap-[10px] lg:grid-cols-3">
          {(Object.keys(PRODUCT_COPY) as ProductKind[]).map((kind) => (
            <button
              key={kind}
              type="button"
              className="relative flex min-h-[120px] flex-col items-start rounded-[16px] border border-[#cbd5e1] bg-white px-4 py-4 text-left lg:min-h-[108px]"
              onClick={() => {
                onSwitchProduct(kind)
                setStep('details')
              }}
            >
              <img src={PRODUCT_ICONS[kind]} alt="" width={28} height={28} className="h-7 w-7" />
              <span className="mt-3 block pr-5 text-[17px] font-semibold leading-[23px] text-[#0f2d5c]">{PRODUCT_COPY[kind].title}</span>
              <span className="mt-1 block text-[13px] leading-[19px] text-[#475569]">{PRODUCT_COPY[kind].subtitle}</span>
              <img src="/icons/chev-3e47fcbf.svg" alt="" width={16} height={16} className="absolute right-4 top-1/2 -translate-y-1/2" />
            </button>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-2 text-[13px] text-[#475569]">
          <img src="/icons/privacy-lock-c3defafa.svg" alt="" width={16} height={16} />
          Checking your estimate will not affect your credit score.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[800px]" data-testid={step === 'result' ? 'borrower-result' : 'borrower-input'}>
      <div className="flex items-end justify-between gap-3">
        <p className="text-[11px] font-bold tracking-[0.06em] text-[#1d4ed8]">
          STEP {Math.max(1, stepIndex + 1)} OF {steps.length}
        </p>
        <p className="text-[13px] text-[#475569]">{steps[stepIndex]?.label}</p>
      </div>
      <div className="mt-2 flex gap-[5px]" aria-hidden="true">
        {steps.map((item, index) => (
          <span
            key={item.id}
            className={`h-1 flex-1 rounded-[4px] ${index <= stepIndex ? 'bg-[#1d4ed8]' : 'bg-[#94a3b8]'}`}
          />
        ))}
      </div>
      <p className="sr-only">
        Step {Math.max(1, stepIndex + 1)} of {steps.length}: {steps[stepIndex]?.label}
      </p>

      {step === 'details' ? (
        <DetailsStep
          input={input}
          debtsEntered={debtsEntered || Boolean(activePreset)}
          error={detailsError}
          onDebtsEntered={() => setDebtsEntered(true)}
          onChange={onChange}
        />
      ) : null}
      {step === 'import' ? (
        <div className="mt-6">
          <h2 className="text-[32px] font-bold leading-[37px] text-[#0f2d5c] sm:text-[40px] sm:leading-[46px]">Import credit report</h2>
          <p className="mt-2 text-[15px] leading-[23px] text-[#475569]">Optional. Use a report you already have, or enter your debts yourself.</p>
        </div>
      ) : null}
      {step === 'review' ? (
        <div className="mt-6">
          <h2 className="text-[32px] font-bold leading-[37px] text-[#0f2d5c] sm:text-[40px] sm:leading-[46px]">Review credit report</h2>
          <p className="mt-2 text-[15px] leading-[23px] text-[#475569]">Check the accounts below. Correct anything unclear, or leave out an account that isn’t yours.</p>
        </div>
      ) : null}
      <div className={step === 'import' || step === 'review' ? 'mt-4' : 'hidden'}>
        <CreditImportPanel
          input={input}
          section={step === 'review' ? 'review' : 'import'}
          onApply={(next) => {
            onChange(next)
            setImported(true)
            setDebtsEntered(true)
          }}
          onParsed={() => setImported(true)}
          onRegisterApply={registerApply}
        />
        {step === 'import' ? (
          <button type="button" className="mt-4 text-[13px] font-semibold text-[#1d4ed8]" onClick={() => setStep('debts')}>
            Enter debts manually
          </button>
        ) : null}
      </div>
      {step === 'debts' ? (
        <div className="mt-6">
          <h2 className="text-[32px] font-bold leading-[37px] text-[#0f2d5c] sm:text-[40px] sm:leading-[46px]">Debts</h2>
          <p className="mt-2 text-[15px] text-[#475569]">Mark any debt you&apos;ll fully pay off before taking on the new loan.</p>
          <div className="mt-4">
            <DebtPayoutPanel input={input} report={report} onChange={updateInput} />
          </div>
          {detailsError ? <p className="mt-3 text-[13px] text-[#991b1b]">{detailsError}</p> : null}
        </div>
      ) : null}
      {step === 'collateral' ? (
        <div className="mt-6">
          <h2 className="text-[32px] font-bold leading-[37px] text-[#0f2d5c] sm:text-[40px] sm:leading-[46px]">Collateral</h2>
          <p className="mt-2 text-[15px] text-[#475569]">Optional. Add an asset you could use to secure a loan, like a home or a vehicle.</p>
          <div className="mt-4">
            <CollateralPanel input={input} report={report} onChange={onChange} />
          </div>
        </div>
      ) : null}
      {step === 'result' ? <ResultStep {...props} /> : null}

      <div className="mt-6 flex flex-col-reverse gap-1 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" className="min-h-[44px] text-[13px] font-semibold text-[#1d4ed8]" onClick={goBack}>
          ← Back
        </button>
        {step !== 'result' ? (
          <button
            type="button"
            className="min-h-[44px] w-full rounded-[10px] bg-[#1d4ed8] px-[18px] text-[13px] font-semibold text-white sm:w-auto"
            onClick={goNext}
          >
            {step === 'collateral' || (step === 'debts' && !secured) ? 'See my estimate' : step === 'review' ? 'Confirm and continue' : 'Continue'}
          </button>
        ) : (
          <button
            type="button"
            className="min-h-[44px] w-full rounded-[10px] bg-[#1d4ed8] px-[18px] text-[13px] font-semibold text-white sm:w-auto"
            onClick={() => {
              onStartOver()
              setImported(false)
              setDebtsEntered(false)
              setDetailsError(null)
              setStep('start')
            }}
          >
            Start a new estimate
          </button>
        )}
      </div>
    </div>
  )
}

function DetailsStep({
  input,
  debtsEntered,
  error,
  onDebtsEntered,
  onChange,
}: {
  input: UnderwritingInput
  debtsEntered: boolean
  error: string | null
  onDebtsEntered: () => void
  onChange: (input: UnderwritingInput) => void
}) {
  const { borrower, property, product } = input
  return (
    <div className="mt-6">
      <p className="text-[13px] font-semibold text-[#1d4ed8]">{PRODUCT_COPY[product.product].title}</p>
      <h2 className="mt-2 text-[32px] font-bold leading-[37px] text-[#0f2d5c] sm:text-[40px] sm:leading-[46px]">Your details</h2>
      <p className="mt-2 text-[15px] text-[#475569]">A few basics help us estimate what you could borrow. Every value below is editable.</p>
      <div className="mt-4 grid gap-4 rounded-[16px] border border-[#cbd5e1] p-5 sm:grid-cols-2">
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
                  requestedAmount: purpose === 'purchase' ? Math.max(0, property.propertyValue - product.downPayment) : product.requestedAmount,
                }
                onChange({ ...input, product: nextProduct, closingCosts: withProductClosingFeeDefaults(input.closingCosts, product, nextProduct) })
              }}
              options={[
                { value: 'purchase', label: 'Buying a home' },
                { value: 'refinance', label: 'Refinancing a home I own' },
              ]}
            />
            <NumberField id="borrower-value" label="Home price or value" prefix="$" blankZero value={property.propertyValue} onChange={(propertyValue) => onChange({ ...input, property: { ...property, propertyValue }, product: product.purpose === 'purchase' ? { ...product, requestedAmount: Math.max(0, propertyValue - product.downPayment) } : product })} />
            {product.purpose === 'purchase' ? (
              <NumberField id="borrower-down" label="Down payment" prefix="$" blankZero value={product.downPayment} onChange={(downPayment) => onChange({ ...input, product: { ...product, downPayment, requestedAmount: Math.max(0, property.propertyValue - downPayment) } })} />
            ) : (
              <NumberField id="borrower-refi" label="New mortgage amount" prefix="$" blankZero value={product.requestedAmount} onChange={(requestedAmount) => onChange({ ...input, product: { ...product, requestedAmount } })} />
            )}
            <NumberField id="borrower-rate" label="Example rate" suffix="%" step={0.01} hint="Example rate only. Your lender’s rate may differ." value={ratePercent(product.contractAnnualRate)} onChange={(percent) => onChange({ ...input, product: { ...product, contractAnnualRate: percent / 100 } })} />
            <NumberField id="borrower-amort" label="Years to pay it off" value={product.amortizationYears} onChange={(amortizationYears) => onChange({ ...input, product: { ...product, amortizationYears } })} />
            <SelectField<ProvinceCode> id="borrower-province" label="Province" value={input.closingCosts.province} onChange={(province) => onChange({ ...input, closingCosts: { ...input.closingCosts, province } })} options={PROVINCE_OPTIONS} />
            {product.purpose === 'purchase' ? (
              <>
                <label className="flex items-start gap-2 rounded-[10px] border border-[#cbd5e1] px-3 py-2 text-[13px]">
                  <input id="borrower-ftb" className="mt-1" type="checkbox" checked={input.closingCosts.isFirstTimeBuyer} onChange={(event) => onChange({ ...input, closingCosts: { ...input.closingCosts, isFirstTimeBuyer: event.target.checked } })} />
                  <span>I am a first-time buyer</span>
                </label>
                <label className="flex items-start gap-2 rounded-[10px] border border-[#cbd5e1] px-3 py-2 text-[13px]">
                  <input id="borrower-new-build" className="mt-1" type="checkbox" checked={input.closingCosts.isNewBuild === true} onChange={(event) => onChange({ ...input, closingCosts: { ...input.closingCosts, isNewBuild: event.target.checked } })} />
                  <span>This is a newly built home</span>
                </label>
              </>
            ) : null}
            {product.purpose === 'purchase' && input.closingCosts.province === 'ON' ? (
              <label className="flex items-start gap-2 rounded-[10px] border border-[#cbd5e1] px-3 py-2 text-[13px]">
                <input id="borrower-toronto" className="mt-1" type="checkbox" checked={input.closingCosts.isToronto} onChange={(event) => onChange({ ...input, closingCosts: { ...input.closingCosts, isToronto: event.target.checked } })} />
                <span>The home is in Toronto</span>
              </label>
            ) : null}
            {product.purpose === 'purchase' && input.closingCosts.isToronto ? (
              <SelectField<'single_family' | 'other'>
                id="borrower-toronto-kind"
                label="Toronto property type"
                value={input.closingCosts.torontoPropertyKind ?? 'single_family'}
                onChange={(torontoPropertyKind) => onChange({ ...input, closingCosts: { ...input.closingCosts, torontoPropertyKind } })}
                options={[
                  { value: 'single_family', label: 'House with 1 or 2 units' },
                  { value: 'other', label: 'Condo or other home' },
                ]}
              />
            ) : null}
          </>
        ) : null}
        {product.product === 'heloc' ? (
          <>
            <NumberField id="borrower-heloc-value" label="Home value" prefix="$" blankZero value={property.propertyValue} onChange={(propertyValue) => onChange({ ...input, property: { ...property, propertyValue } })} />
            <NumberField id="borrower-heloc-limit" label="How much you want available" prefix="$" blankZero value={product.requestedLimit} onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })} />
            <NumberField id="borrower-heloc-balance" label="Mortgage still owing" prefix="$" blankZero value={product.existingMortgageBalance} onChange={(existingMortgageBalance) => onChange({ ...input, product: { ...product, existingMortgageBalance } })} />
            <NumberField id="borrower-heloc-rate" label="Example rate on the line" suffix="%" step={0.01} hint="Example rate only. Your lender’s rate may differ." value={ratePercent(product.contractAnnualRate)} onChange={(percent) => onChange({ ...input, product: { ...product, contractAnnualRate: percent / 100 } })} />
          </>
        ) : null}
        {product.product === 'line_of_credit' ? (
          <>
            <SelectField id="borrower-security" label="Is your home backing this line?" value={product.security} onChange={(security) => onChange({ ...input, product: { ...product, security } })} options={[{ value: 'unsecured', label: 'No' }, { value: 'secured', label: 'Yes' }]} />
            <NumberField id="borrower-loc-limit" label="How much credit you want" prefix="$" blankZero value={product.requestedLimit} onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })} />
            <NumberField id="borrower-loc-rate" label="Example rate" suffix="%" step={0.01} hint="Example rate only. Your lender’s rate may differ." value={ratePercent(product.contractAnnualRate)} onChange={(percent) => onChange({ ...input, product: { ...product, contractAnnualRate: percent / 100 } })} />
          </>
        ) : null}
        {product.product === 'unsecured_loan' ? (
          <>
            <SelectField id="borrower-loan-security" label="Is an asset backing this loan?" value={product.security ?? 'unsecured'} onChange={(security) => onChange({ ...input, product: { ...product, security } })} options={[{ value: 'unsecured', label: 'No' }, { value: 'secured', label: 'Yes' }]} />
            <NumberField id="borrower-loan-amount" label="Loan amount" prefix="$" blankZero value={product.loanAmount} onChange={(loanAmount) => onChange({ ...input, product: { ...product, loanAmount } })} />
            <NumberField id="borrower-loan-term" label="Months to pay it off" value={product.termMonths} onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })} />
            <NumberField id="borrower-loan-rate" label="Example rate" suffix="%" step={0.01} hint="Example rate only. Your lender’s rate may differ." value={ratePercent(product.contractRate)} onChange={(percent) => onChange({ ...input, product: { ...product, contractRate: percent / 100 } })} />
          </>
        ) : null}
        {product.product === 'student_loc' ? (
          <>
            <NumberField id="borrower-student-limit" label="How much credit you want" prefix="$" blankZero value={product.requestedLimit} onChange={(requestedLimit) => onChange({ ...input, product: { ...product, requestedLimit } })} />
            <NumberField id="borrower-student-rate" label="Example rate" suffix="%" step={0.01} hint="Example rate only. Your lender’s rate may differ." value={ratePercent(product.contractRate)} onChange={(percent) => onChange({ ...input, product: { ...product, contractRate: percent / 100 } })} />
          </>
        ) : null}
        {product.product === 'vehicle_loan' ? (
          <>
            <NumberField id="borrower-vehicle-price" label="Price of the vehicle" prefix="$" blankZero value={product.vehiclePrice} onChange={(vehiclePrice) => onChange({ ...input, product: { ...product, vehiclePrice } })} />
            <NumberField id="borrower-vehicle-down" label="Cash down or trade-in" prefix="$" blankZero value={product.downPaymentOrTradeIn} onChange={(downPaymentOrTradeIn) => onChange({ ...input, product: { ...product, downPaymentOrTradeIn } })} />
            <NumberField id="borrower-vehicle-term" label="Months to pay it off" value={product.termMonths} onChange={(termMonths) => onChange({ ...input, product: { ...product, termMonths } })} />
            <NumberField id="borrower-vehicle-rate" label="Example rate" suffix="%" step={0.01} hint="Example rate only. Your lender’s rate may differ." value={ratePercent(product.contractRate)} onChange={(percent) => onChange({ ...input, product: { ...product, contractRate: percent / 100 } })} />
          </>
        ) : null}
        <NumberField id="borrower-income" label="Yearly income before tax" prefix="$" blankZero value={borrower.primaryGrossAnnualIncome} onChange={(primaryGrossAnnualIncome) => onChange({ ...input, borrower: { ...borrower, primaryGrossAnnualIncome } })} />
        <NumberField id="borrower-partner-income" label="Partner yearly income before tax" prefix="$" blankZero hint="Optional." value={borrower.coBorrowerGrossAnnualIncome} onChange={(coBorrowerGrossAnnualIncome) => onChange({ ...input, borrower: { ...borrower, coBorrowerGrossAnnualIncome } })} />
        <NumberField id="borrower-credit" label="Credit score" blankZero hint="Not sure of your score? You can check your credit report in the next step." value={borrower.creditScore} onChange={(creditScore) => onChange({ ...input, borrower: { ...borrower, creditScore } })} />
        <NumberField id="borrower-debts" label="Monthly debt payments" prefix="$" blankZero={!debtsEntered} value={borrower.monthlyOtherDebts} onChange={(monthlyOtherDebts) => { onDebtsEntered(); onChange({ ...input, borrower: { ...borrower, monthlyOtherDebts } }) }} />
        {isNonRealEstateProduct(product) ? (
          <NumberField id="borrower-occupancy" label="Rent or housing payment each month" prefix="$" blankZero value={property.monthlyOccupancyCost} onChange={(monthlyOccupancyCost) => onChange({ ...input, property: { ...property, monthlyOccupancyCost } })} />
        ) : null}
      </div>
      {error ? <p className="mt-3 text-[13px] font-semibold text-[#991b1b]" role="alert">{error}</p> : null}
      <details className="mt-4 rounded-[12px] border border-[#cbd5e1] px-3 py-[5px]">
        <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-[13px] font-semibold text-[#0f2d5c]">
          <span>More loan and home details</span>
          <span aria-hidden="true" className="text-[17px] text-[#1d4ed8]">+</span>
        </summary>
        <div className="grid gap-3 pb-3 sm:grid-cols-2">
          {!isNonRealEstateProduct(product) ? (
            <>
              <NumberField id="borrower-tax" label="Property tax each month" prefix="$" blankZero value={property.monthlyPropertyTax} onChange={(monthlyPropertyTax) => onChange({ ...input, property: { ...property, monthlyPropertyTax } })} />
              <NumberField id="borrower-heat" label="Heating each month" prefix="$" blankZero value={property.monthlyHeating} onChange={(monthlyHeating) => onChange({ ...input, property: { ...property, monthlyHeating } })} />
              <NumberField id="borrower-condo" label="Condo fees each month" prefix="$" blankZero value={property.monthlyCondoFees} onChange={(monthlyCondoFees) => onChange({ ...input, property: { ...property, monthlyCondoFees } })} />
            </>
          ) : null}
        </div>
      </details>
      <div className="mt-3">
        <PersonalDetails input={input} title="Personal details" onChange={onChange} />
      </div>
    </div>
  )
}

function ResultStep({
  report,
  levers,
  conditions,
  checkedConditionIds,
  activePreset,
  onPrintSummary,
  onToggleCondition,
  onCheckAllConditions,
  onResetConditions,
}: BorrowerFlowProps) {
  const verdict = verdictCopy(report)
  const cards = borrowerHeadlineCards(report)
  const exampleTier = exampleTierForFits({
    A: report.tiers.find((tier) => tier.tier === 'A')?.fit ?? 'not_applicable',
    B: report.tiers.find((tier) => tier.tier === 'B')?.fit ?? 'not_applicable',
    C: report.tiers.find((tier) => tier.tier === 'C')?.fit ?? 'not_applicable',
  })
  const tone = verdict.headline === 'You likely fit major bank guidelines' ? 'bg-[#f0fdf4]' : verdict.headline === 'Not a fit yet' ? 'bg-[#fef2f2]' : 'bg-[#fffbeb]'
  const badge = verdict.headline === 'You likely fit major bank guidelines' ? 'Major bank guidelines' : verdict.headline === 'Not a fit yet' ? 'Not a fit yet' : verdict.headline === 'You may fit private lender guidelines' ? 'Private lenders' : 'Alternative lenders'
  const badgeTone = verdict.headline === 'You likely fit major bank guidelines' ? 'bg-white text-[#166534]' : verdict.headline === 'Not a fit yet' ? 'bg-white text-[#991b1b]' : 'bg-white text-[#854d0e]'
  const collections = report.input.creditCollections ?? []
  const [showAllDocuments, setShowAllDocuments] = useState(false)
  const visibleConditions = showAllDocuments ? conditions : conditions.slice(0, 4)

  return (
    <div className="mt-6 space-y-4">
      {activePreset ? (
        <p className="inline-flex rounded-[20px] bg-[#eff6ff] px-[10px] py-[5px] text-[13px] font-semibold text-[#1d4ed8]">Sample data</p>
      ) : null}
      <section className={`rounded-[16px] p-5 ${tone}`}>
        <p className={`inline-flex rounded-[20px] px-[10px] py-[5px] text-[13px] font-semibold ${badgeTone}`}>{badge}</p>
        <h2 className="mt-3 text-[32px] font-bold leading-[37px] text-[#0f2d5c] sm:text-[52px] sm:leading-[58px]">{verdict.headline}</h2>
        <p className="mt-3 text-[13px] text-[#475569]">{BORROWER_RESULT_NOTE}</p>
        <p className="mt-2 text-[13px] text-[#475569]" data-testid="rules-as-of">Rules as of {BENCHMARK_RULES_EFFECTIVE_DATE}</p>
        {verdict.reasons.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px] text-[#0f2d5c]" data-testid="verdict-reasons">
            {verdict.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
      </section>
      <dl className="grid gap-3 rounded-[16px] border border-[#cbd5e1] p-5 sm:grid-cols-3">
        {cards.map((card) => (
          <div key={card.id}>
            <dt className="text-[13px] font-semibold text-[#475569]">{card.label}</dt>
            <dd className="mt-1 text-[28px] font-bold tracking-[-0.02em] text-[#0f2d5c]">{card.value}</dd>
          </div>
        ))}
      </dl>
      {report.debtPayout.items.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-3" data-testid="borrower-payout-summary">
          <p className="rounded-[16px] bg-[#eff6ff] p-4 text-[13px]">Debt share before<br /><strong className="text-[28px]">{report.debtPayout.before.tdsPercent.toFixed(1)}%</strong></p>
          <p className="rounded-[16px] bg-[#eff6ff] p-4 text-[13px]">Debt share after<br /><strong className="text-[28px]">{report.debtPayout.after.tdsPercent.toFixed(1)}%</strong></p>
          <p className="rounded-[16px] bg-[#eff6ff] p-4 text-[13px]">Payout total<br /><strong className="text-[28px]">{report.debtPayout.items.some((item) => item.balance === null) ? 'Balance still needed' : `$${report.debtPayout.totalPayoutBalance.toLocaleString('en-CA')}`}</strong></p>
        </div>
      ) : null}
      {collections.length > 0 ? (
        <p className="rounded-[16px] border border-[#cbd5e1] p-4 text-[15px] text-[#0f2d5c]" data-testid="collection-note">
          {collectionReportNote(collections)}
        </p>
      ) : null}
      <section className="rounded-[16px] bg-[#eff6ff] p-5">
        <p className="text-[11px] font-bold tracking-[0.06em] text-[#1d4ed8]">ONE HELPFUL TIP</p>
        <p className="mt-2 text-[15px] text-[#1e293b]">{borrowerNextStepTip(report, levers)}</p>
      </section>
      <div className={exampleTier ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-4'}>
        {exampleTier ? (
          <section className="rounded-[16px] border border-[#cbd5e1] p-5">
            <h3 className="text-[17px] font-semibold">Example lenders</h3>
            <p className="mt-1 text-[13px] text-[#475569]">Examples only. Not approvals or partnerships.</p>
            <LenderBadgeRow tier={exampleTier} />
          </section>
        ) : null}
        <ApprovalConditionsCard
          conditions={visibleConditions}
          checkedIds={checkedConditionIds}
          idPrefix="borrower"
          compact
          onToggle={onToggleCondition}
          onCheckAll={onCheckAllConditions}
          onReset={onResetConditions}
          footer={
            conditions.length > 4 ? (
              <button type="button" className="mt-3 text-[13px] font-semibold text-[#1d4ed8]" onClick={() => setShowAllDocuments((open) => !open)}>
                {showAllDocuments ? 'Show fewer' : 'Show all'}
              </button>
            ) : null
          }
        />
      </div>
      <details className="rounded-[12px] border border-[#cbd5e1] px-3 py-2">
        <summary className="cursor-pointer text-[13px] font-semibold text-[#1d4ed8]">Guideline references</summary>
        <p className="mt-2 text-[13px] text-[#475569]">
          Illustrative estimate based on public Canadian guidelines, not a formal lender approval. Housing and debt shares, the safety-buffer rate, and loan size versus value are explained in the Glossary.
        </p>
      </details>
      <button type="button" className="text-[13px] font-semibold text-[#1d4ed8]" onClick={onPrintSummary}>
        Print / save summary
      </button>
    </div>
  )
}
