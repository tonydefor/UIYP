import type { UnderwritingInput, UnderwritingReport } from './types'

export type ConditionCategory =
  | 'income'
  | 'property_collateral'
  | 'down_payment_funds'
  | 'credit_debt'
  | 'identity_compliance'
  | 'co_signer'
  | 'education'

export type ApprovalCondition = {
  /** Stable key. Numeric edits must not change it, so checkbox state can survive recalculation. */
  id: string
  category: ConditionCategory
  title: string
  detail: string
  triggerBadge?: string
}

export const CONDITION_CATEGORY_LABEL: Record<ConditionCategory, string> = {
  income: 'Income',
  property_collateral: 'Property & collateral',
  down_payment_funds: 'Down payment & funds',
  credit_debt: 'Credit & debt',
  identity_compliance: 'Identity & compliance',
  co_signer: 'Co-signer',
  education: 'Education',
}

export const APPROVAL_CONDITIONS_DISCLAIMER =
  'Illustrative Canadian lender conditions checklist — actual commitment conditions vary by lender and deal.'

const INSURED_LTV_BADGE = 'Insured LTV > 80%'
const SELF_EMPLOYED_BADGE = 'Self-employed'
const RENTAL_BADGE = 'Rental'
const CO_SIGNER_BADGE = 'Co-signer'
const CONDO_BADGE = 'Condo'
const CREDIT_REVIEW_BADGE = 'Credit review'
const CREDIT_REVIEW_SCORE = 680

function condition(
  id: string,
  category: ConditionCategory,
  title: string,
  detail: string,
  triggerBadge?: string,
): ApprovalCondition {
  return triggerBadge === undefined ? { id, category, title, detail } : { id, category, title, detail, triggerBadge }
}

function mortgageConditions(input: UnderwritingInput, report: UnderwritingReport): ApprovalCondition[] {
  const purpose = input.product.product === 'mortgage' ? input.product.purpose : 'purchase'
  const ltv = report.equity.ltvPercent
  const items: ApprovalCondition[] = [
    condition(
      'mortgage.property_appraisal',
      'property_collateral',
      'Property Appraisal',
      'Full appraisal or automated valuation (AVM), as the lender tier allows. A full appraisal is typically required for uninsured purchases, refinances, and B- or C-tier files.',
    ),
    condition(
      'mortgage.purchase_and_sale',
      'property_collateral',
      'Purchase & Sale Agreement',
      purpose === 'purchase'
        ? 'Signed agreement of purchase and sale, MLS listing, and waivers or condition removals.'
        : 'Refinance files use the current mortgage statement and payout quote. Provide the original purchase agreement only if the lender still asks for it.',
    ),
    condition(
      'mortgage.down_payment_verification',
      'down_payment_funds',
      'Down Payment & Closing Costs Verification',
      '90-day bank or investment statement history for the down payment and cash to close. Include a signed gift letter, donor identification, and proof the gift was deposited when any portion is gifted.',
    ),
    condition(
      'mortgage.insurance_and_tax',
      'property_collateral',
      'Property Insurance Binder & Municipal Property Tax Bill',
      'Home insurance binder showing the lender as first mortgagee, plus the current municipal property tax bill confirming the amount and that taxes are not in arrears.',
    ),
    condition(
      'mortgage.solicitor_title',
      'property_collateral',
      'Solicitor / Real Estate Lawyer Instructions & Title Insurance',
      'Lender instructions to the real estate lawyer, executed mortgage documents, and title insurance or a title opinion acceptable to the lender.',
    ),
  ]

  if (input.property.monthlyCondoFees > 0) {
    items.push(
      condition(
        'mortgage.condo_status_certificate',
        'property_collateral',
        'Condo Status Certificate & Reserve Fund Study',
        'Current status certificate, reserve fund study, declaration, and bylaws showing no special assessment or budget shortfall that would affect the unit.',
        CONDO_BADGE,
      ),
    )
  }

  if (ltv !== null && ltv > 80) {
    items.push(
      condition(
        'mortgage.default_insurance',
        'property_collateral',
        'Mortgage Default Insurance Approval (CMHC / Sagen / Canada Guaranty)',
        'Insurer approval and premium quote for this high-ratio mortgage. Standard insured purchases stop at 95% LTV and properties under $1,500,000. Refinances are not default-insured.',
        INSURED_LTV_BADGE,
      ),
    )
  }

  return items
}

function helocConditions(): ApprovalCondition[] {
  return [
    condition(
      'heloc.appraisal_title_search',
      'property_collateral',
      'Full Property Appraisal & Title Search',
      'Appraisal and title search confirming current home value, the existing mortgage balance, and that the line stays within 65% standalone LTV and 80% combined LTV.',
    ),
    condition(
      'heloc.mortgage_statement',
      'property_collateral',
      'Most Recent Mortgage Statement',
      'Current mortgage statement showing the balance, payment, rate, and that the first mortgage is in good standing.',
    ),
    condition(
      'heloc.insurance_and_tax',
      'property_collateral',
      'Property Insurance Binder & Municipal Property Tax Statement',
      'Insurance binder naming the HELOC lender, and a municipal tax statement showing taxes are current with no arrears.',
    ),
    condition(
      'heloc.collateral_charge',
      'property_collateral',
      'Solicitor / Legal Registration of Collateral Charge',
      'Instructions to register the collateral charge, including postponement or priority confirmation against the existing mortgage when required.',
    ),
  ]
}

function lineOfCreditConditions(): ApprovalCondition[] {
  return [
    condition(
      'loc.credit_bureau_utilization',
      'credit_debt',
      'Credit Bureau Verification & Revolving Utilization Review',
      'Signed credit consent and a current bureau report reviewing revolving balances, limits, and utilization against the requested line.',
    ),
    condition(
      'loc.pad_credit_agreement',
      'credit_debt',
      'Void Cheque / Pre-Authorized Debit (PAD) Authorization & Signed Credit Agreement',
      'Void cheque or direct-deposit form, signed PAD authorization, and the signed unsecured line of credit agreement.',
    ),
  ]
}

function personalLoanConditions(): ApprovalCondition[] {
  return [
    condition(
      'personal_loan.credit_bureau_debt_service',
      'credit_debt',
      'Credit Bureau Verification & Debt-Service Review',
      'Signed credit consent and a current bureau report used to review installment debt service against the requested loan.',
    ),
    condition(
      'personal_loan.pad_loan_agreement',
      'credit_debt',
      'Void Cheque / PAD Authorization & Signed Promissory Note / Loan Agreement',
      'Void cheque or bank confirmation, signed pre-authorized debit authorization, and the signed promissory note or loan agreement.',
    ),
    condition(
      'personal_loan.debt_payout_statements',
      'credit_debt',
      'Debt Payout Statements',
      'Current payout statements, including per-diem interest, for any balances being consolidated so the lender can pay them out on funding.',
    ),
  ]
}

function studentLocConditions(): ApprovalCondition[] {
  return [
    condition(
      'student_loc.proof_of_enrolment',
      'education',
      'Official Proof of Enrolment',
      'Current academic-year confirmation of enrolment from an accredited Canadian institution, showing the program and full- or part-time status.',
    ),
    condition(
      'student_loc.tuition_and_graduation',
      'education',
      'Tuition Invoice / Program Cost Breakdown & Expected Graduation Date',
      'Tuition invoice or program cost breakdown, plus the expected graduation date used to set the in-school period and limit.',
    ),
    condition(
      'student_loc.banking_pad',
      'education',
      'Student Banking & Pre-Authorized Debit (PAD) Setup',
      'Student deposit account details and a signed PAD authorization for in-school interest and later principal payments.',
    ),
  ]
}

function vehicleLoanConditions(): ApprovalCondition[] {
  return [
    condition(
      'vehicle.bill_of_sale',
      'property_collateral',
      'Bill of Sale / Dealer Purchase Agreement',
      'Signed bill of sale showing the VIN, year, make, model, mileage, price, and the down payment or trade-in allowance.',
    ),
    condition(
      'vehicle.lien_search_valuation',
      'property_collateral',
      'Lien Search / PPSA Registration & Vehicle Valuation',
      'PPSA lien search and registration, plus a Canadian Black Book value or dealer invoice supporting the advance.',
    ),
    condition(
      'vehicle.insurance_binder',
      'property_collateral',
      'Comprehensive & Collision Auto Insurance Binder',
      'Binder for comprehensive and collision coverage naming the lender as lienholder and loss payee.',
    ),
    condition(
      'vehicle.licence_and_pad',
      'identity_compliance',
      "Valid Canadian Driver's Licence & Void Cheque / PAD Authorization",
      "A valid Canadian driver's licence, plus a void cheque and signed pre-authorized debit authorization.",
    ),
  ]
}

function productConditions(input: UnderwritingInput, report: UnderwritingReport): ApprovalCondition[] {
  switch (input.product.product) {
    case 'mortgage':
      return mortgageConditions(input, report)
    case 'heloc':
      return helocConditions()
    case 'line_of_credit':
      return lineOfCreditConditions()
    case 'unsecured_loan':
      return personalLoanConditions()
    case 'student_loc':
      return studentLocConditions()
    case 'vehicle_loan':
      return vehicleLoanConditions()
  }
}

function incomeConditions(input: UnderwritingInput): ApprovalCondition[] {
  if (input.borrower.employmentStatus === 'self_employed') {
    return [
      condition(
        'income.self_employed_t1_noa',
        'income',
        "2 Most Recent Years' Full T1 Generals & Notices of Assessment",
        'Complete T1 Generals for the two most recent tax years and the matching Notices of Assessment showing zero CRA tax arrears.',
        SELF_EMPLOYED_BADGE,
      ),
      condition(
        'income.self_employed_business_statements',
        'income',
        'Business Registration, Articles & Business Bank Statements',
        'Business registration or articles of incorporation, 6 to 12 months of business bank statements, and two years of financial statements if the business is incorporated. B-tier files may also include a stated-income declaration where the lender allows it.',
        SELF_EMPLOYED_BADGE,
      ),
    ]
  }

  return [
    condition(
      'income.pay_stubs',
      'income',
      'Recent Pay Stubs',
      '30 to 60 days of consecutive pay stubs showing year-to-date earnings, pay frequency, and the employer name.',
    ),
    condition(
      'income.t4_noa',
      'income',
      'Most Recent T4(s) and Notice of Assessment (NOA)',
      'The most recent one to two years of T4 slips and the matching CRA Notice of Assessment, with no outstanding personal tax arrears.',
    ),
    condition(
      'income.letter_of_employment',
      'income',
      'Letter of Employment',
      'Letter of employment dated within 30 days confirming job title, start date, base salary or guaranteed hours, and that the borrower is not on probation.',
    ),
  ]
}

function profileConditions(input: UnderwritingInput): ApprovalCondition[] {
  const items: ApprovalCondition[] = []

  if (input.rentalProperties.length > 0) {
    items.push(
      condition(
        'profile.rental_documentation',
        'property_collateral',
        'Rental Property Documentation',
        'Signed lease agreements, the T776 Statement of Real Estate Rentals, and current mortgage and property tax statements for each rental property.',
        RENTAL_BADGE,
      ),
    )
  }

  if (input.borrower.coSigner.enabled) {
    items.push(
      condition(
        'cosigner.photo_id',
        'co_signer',
        'Co-signer Government Photo ID',
        'Valid Canadian government-issued photo identification for the co-signer, for FINTRAC identity verification.',
        CO_SIGNER_BADGE,
      ),
      condition(
        'cosigner.income_documentation',
        'co_signer',
        'Co-signer Income Documentation',
        '30 to 60 days of pay stubs, a recent T4, and a letter of employment dated within 30 days, or two years of T1 Generals and Notices of Assessment if the co-signer is self-employed.',
        CO_SIGNER_BADGE,
      ),
      condition(
        'cosigner.credit_consent',
        'co_signer',
        'Co-signer Credit Consent',
        'Signed credit-bureau consent so the lender can review the co-signer’s credit report and score.',
        CO_SIGNER_BADGE,
      ),
      condition(
        'cosigner.housing_debt',
        'co_signer',
        'Co-signer Housing/Debt Verification',
        'Confirmation of the co-signer’s housing cost and other monthly debts, including mortgage or rent statements and liability statements where applicable.',
        CO_SIGNER_BADGE,
      ),
    )
  }

  const paidOut = (input.debts ?? []).filter((item) => item.paidOut)
  if (paidOut.length > 0) {
    items.push(
      condition(
        'profile.debt_payout_statement',
        'credit_debt',
        'Payout Statement for Debts Being Paid Out',
        'Current payout statement, including per-diem interest, for each debt marked as being paid out.',
        'Paid out',
      ),
      condition(
        'profile.debt_payout_proof',
        'credit_debt',
        'Proof the Paid-Out Account Is Paid and Closed',
        'Proof that each paid-out account was paid, and closed where the lender requires the account to be closed.',
        'Paid out',
      ),
    )
  }

  const extraCollateral = (input.collateral ?? []).filter((asset) => asset.sourceOfTruth === 'additional')
  if (extraCollateral.length > 0) {
    items.push(
      condition(
        'profile.collateral_appraisal',
        'property_collateral',
        'Collateral Appraisal or Valuation',
        'Appraisal, valuation, or statement supporting the estimated value of each additional pledged asset.',
        'Collateral',
      ),
      condition(
        'profile.collateral_ownership',
        'property_collateral',
        'Proof of Ownership or Registration',
        'Ownership, registration, or title documents for each additional pledged asset.',
        'Collateral',
      ),
      condition(
        'profile.collateral_insurance',
        'property_collateral',
        'Collateral Insurance',
        'Insurance binder covering each additional pledged asset, naming the lender where required.',
        'Collateral',
      ),
      condition(
        'profile.collateral_lien_search',
        'property_collateral',
        'Collateral Lien Search',
        'Lien search showing balances still owing on each additional pledged asset.',
        'Collateral',
      ),
    )
  }

  if ((input.creditCollections ?? []).length > 0) {
    const names = (input.creditCollections ?? []).map((item) => item.lender).join(', ')
    items.push(
      condition(
        'profile.collection_account',
        'credit_debt',
        'Collection on the credit report',
        `${names} ${((input.creditCollections ?? []).length === 1) ? 'is' : 'are'} listed as a collection. A lender will ask about ${((input.creditCollections ?? []).length === 1) ? 'it' : 'them'}, even if the monthly payment is left out of this estimate.`,
        'Collection',
      ),
    )
  }

  if (input.borrower.creditScore > 0 && input.borrower.creditScore < CREDIT_REVIEW_SCORE) {
    items.push(
      condition(
        'profile.credit_letter_of_explanation',
        'credit_debt',
        'Letter of Explanation for Credit History',
        'Written letter of explanation for past late payments, collections, or other adverse credit, with payout or satisfaction proof when a balance was resolved.',
        CREDIT_REVIEW_BADGE,
      ),
    )
  }

  items.push(
    condition(
      'identity.photo_id',
      'identity_compliance',
      'Government-Issued Photo ID (FINTRAC)',
      'Two pieces of valid Canadian government-issued identification, including photo ID, for FINTRAC identity verification.',
    ),
  )

  return items
}

export function buildApprovalConditions(
  input: UnderwritingInput,
  report: UnderwritingReport,
): ApprovalCondition[] {
  return [...productConditions(input, report), ...incomeConditions(input), ...profileConditions(input)]
}

export function formatApprovalConditionsMarkdown(
  conditions: readonly ApprovalCondition[],
  checkedIds: readonly string[] = [],
): string {
  const checked = new Set(checkedIds)
  const checkedCount = conditions.filter((item) => checked.has(item.id)).length
  const lines = [
    '## Conditions of Approval',
    APPROVAL_CONDITIONS_DISCLAIMER,
    `${checkedCount} of ${conditions.length} conditions checked`,
    '',
  ]

  for (const item of conditions) {
    const mark = checked.has(item.id) ? 'x' : ' '
    const badge = item.triggerBadge ? ` · ${item.triggerBadge}` : ''
    lines.push(`- [${mark}] ${item.title}${badge}`)
    lines.push(`  ${CONDITION_CATEGORY_LABEL[item.category]}. ${item.detail}`)
  }

  return lines.join('\n')
}
