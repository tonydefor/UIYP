/** Domain data shapes for Canadian mortgage, HELOC, and line-of-credit pre-qualification. */

export type EmploymentStatus = 'salaried' | 'self_employed'

export type ProductKind =
  | 'mortgage'
  | 'heloc'
  | 'line_of_credit'
  | 'unsecured_loan'
  | 'student_loc'
  | 'vehicle_loan'

export type MortgagePurpose = 'purchase' | 'refinance'

export type LineOfCreditSecurity = 'unsecured' | 'secured'

export type LenderTierId = 'A' | 'B' | 'C'

export type FitStatus = 'strong_fit' | 'borderline' | 'unlikely' | 'not_applicable'

export type CriterionStatus = 'pass' | 'warn' | 'fail' | 'not_applicable'

export type CoSignerProfile = {
  enabled: boolean
  annualIncome: number
  creditScore: number
  monthlyHousingCost: number
  monthlyDebtObligations: number
}

export type MaritalStatus = 'single' | 'married' | 'common-law' | 'divorced' | 'widowed' | ''

/** Optional contact details for the printable report. Never includes a SIN or bank login. */
export type BorrowerPersonalDetails = {
  fullName: string
  dateOfBirth: string
  streetAddress: string
  city: string
  postalCode: string
  maritalStatus: MaritalStatus
  email?: string
  phone?: string
}

export type BorrowerProfile = {
  primaryGrossAnnualIncome: number
  coBorrowerGrossAnnualIncome: number
  employmentStatus: EmploymentStatus
  creditScore: number
  monthlyOtherDebts: number
  coSigner: CoSignerProfile
}

export type PropertyProfile = {
  propertyValue: number
  monthlyPropertyTax: number
  monthlyHeating: number
  monthlyCondoFees: number
  /** Rent or other occupancy cost used when the product is an unsecured line of credit. */
  monthlyOccupancyCost: number
}

export type MortgageRequest = {
  product: 'mortgage'
  purpose: MortgagePurpose
  requestedAmount: number
  downPayment: number
  contractAnnualRate: number
  amortizationYears: number
}

export type HelocRequest = {
  product: 'heloc'
  requestedLimit: number
  contractAnnualRate: number
  existingMortgageBalance: number
  existingMortgageContractRate: number
  existingMortgageAmortizationYears: number
}

export type LineOfCreditRequest = {
  product: 'line_of_credit'
  security: LineOfCreditSecurity
  requestedLimit: number
  contractAnnualRate: number
  existingMortgageBalance: number
  existingMortgageContractRate: number
  existingMortgageAmortizationYears: number
}

export type StudentProgramType = 'undergraduate' | 'graduate' | 'professional'

export type VehicleCondition = 'new' | 'used'

export type UnsecuredLoanRequest = {
  product: 'unsecured_loan'
  loanAmount: number
  termMonths: number
  /** Annual contract rate as a decimal, entered in the UI as a percent. */
  contractRate: number
  /** Omitted or unsecured keeps the existing personal-loan estimate. */
  security?: 'unsecured' | 'secured'
}

export type StudentLocRequest = {
  product: 'student_loc'
  requestedLimit: number
  programType: StudentProgramType
  /** Annual contract rate as a decimal, entered in the UI as a percent. */
  contractRate: number
}

export type VehicleLoanRequest = {
  product: 'vehicle_loan'
  vehiclePrice: number
  downPaymentOrTradeIn: number
  vehicleCondition: VehicleCondition
  vehicleAgeYears: number
  termMonths: number
  /** Annual contract rate as a decimal, entered in the UI as a percent. */
  contractRate: number
}

export type ProductRequest =
  | MortgageRequest
  | HelocRequest
  | LineOfCreditRequest
  | UnsecuredLoanRequest
  | StudentLocRequest
  | VehicleLoanRequest

export type SelfEmployedAddBacks = {
  ccaDepreciation: number
  businessUseOfHome: number
  applySolePropGrossUp15Pct: boolean
}

export type SelfEmployedProfile = {
  noaYear1Net: number
  noaYear2Net: number
  addBacks: SelfEmployedAddBacks
  bTierStatedIncome: number
}

export type RentalIncomeMethod = 'add_back_50' | 'rental_offset_80'

export type RentalProperty = {
  id: string
  label: string
  propertyValue: number
  mortgageBalance: number
  grossMonthlyRent: number
  monthlyMortgagePayment: number
  monthlyPropertyTax: number
  monthlyHeating: number
  monthlyCondoFees: number
}

export type SelfEmployedIncomeResult = {
  decliningIncome: boolean
  baseNoaIncome: number
  ccaAddBack: number
  businessUseOfHomeAddBack: number
  solePropGrossUp: number
  aTierVerifiedIncome: number
  bTierStatedIncome: number
  bTierQualifyingIncome: number
}

export type RentalPropertyImpact = {
  id: string
  label: string
  monthlyCarryingCost: number
  monthlyIncomeAdd: number
  monthlyDebtAdd: number
  netMonthlyImpact: number
  equity: number
  ltvPercent: number | null
}

export type RentalPortfolioImpact = {
  method: RentalIncomeMethod
  properties: RentalPropertyImpact[]
  monthlyIncomeAdd: number
  monthlyDebtAdd: number
  totalEquity: number
  totalPropertyValue: number
  totalMortgageBalance: number
}

export type QualifyingIncomeBreakdown = {
  employmentStatus: EmploymentStatus
  salariedPrimaryIncome: number
  coBorrowerIncome: number
  coSignerIncome: number
  coSignerMonthlyObligations: number
  effectiveCreditScore: number
  primaryCreditScore: number
  selfEmployed: SelfEmployedIncomeResult | null
  rentalMonthlyIncomeAdd: number
  rentalMonthlyDebtAdd: number
  aTierAnnualIncome: number
  bTierAnnualIncome: number
  aTierMonthlyIncome: number
  bTierMonthlyIncome: number
}

export type TierRatioSnapshot = {
  tier: LenderTierId
  grossAnnualIncome: number
  grossMonthlyIncome: number
  monthlyQualifyingDebtPayments: number
  gdsPercent: number
  tdsPercent: number
}

export type ProvinceCode = 'ON' | 'BC' | 'AB' | 'QC' | 'MB' | 'SK' | 'NS' | 'NB' | 'NL' | 'PE'

export type TorontoPropertyKind = 'single_family' | 'other'

export type ClosingCostInputs = {
  province: ProvinceCode
  isToronto: boolean
  isFirstTimeBuyer: boolean
  /** Default false. 30-year insured mortgages need a first-time buyer or a new build. */
  isNewBuild: boolean
  /** Toronto luxury MLTT brackets apply only to one- or two-unit single-family homes. */
  torontoPropertyKind: TorontoPropertyKind
  legalAndTitle: number
  appraisalAndInspection: number
}

export type CreditFileFlags = {
  openCollection: boolean
  severeRating: boolean
  pastDue: boolean
  late90Last24Months: boolean
  reasons: string[]
}

export type LandTransferTaxBreakdown = {
  provincialTax: number
  municipalTax: number
  provincialRebate: number
  municipalRebate: number
  netLandTransferTax: number
  note: string
}

export type ClosingCostsReport = {
  landTransferTax: LandTransferTaxBreakdown
  cmhcPstRate: number
  cmhcPstAmount: number
  legalAndTitle: number
  appraisalAndInspection: number
  totalClosingCosts: number
  downPayment: number
  totalCashToClose: number
  lenderClosingCostBuffer15Pct: number
  applicable: boolean
  note: string
}

export type DebtKind = 'revolving' | 'installment' | 'mortgage' | 'housing' | 'other'

export type DebtSource = 'manual' | 'credit_import' | 'bank_import' | 'existing_mortgage' | 'collateral_lien'

export type PayoutFunding = 'loan_proceeds' | 'borrower_funds'

/** One liability that can be counted in debt service or marked as being paid out. */
export type DebtItem = {
  id: string
  label: string
  kind: DebtKind
  monthlyPayment: number
  /** Imported balance with no readable payment. Not treated as zero until the borrower chooses. */
  paymentUnread?: boolean
  /** Null when the balance was not provided. Never guessed as zero. */
  balance: number | null
  /** True when this payment is already inside the GDS housing numerator. */
  countsInGds: boolean
  /** True when this payment is inside the TDS debt numerator before any payout. */
  includedInDebtService: boolean
  paidOut: boolean
  payoutFunding: PayoutFunding | null
  source: DebtSource
  /** Stable key used so a second credit-file import replaces the same tradeline. */
  importKey?: string
}

export type CollateralKind = 'real_estate' | 'vehicle' | 'cash_gic_investments' | 'equipment' | 'other'

export type PropertyOccupancy = 'owner_occupied' | 'rental' | 'second_home' | ''

export type CollateralAsset = {
  id: string
  kind: CollateralKind
  description: string
  estimatedValue: number
  lienBalance: number
  lienMonthlyPayment: number | null
  /** Debt id whose payout also clears this lien. */
  lienDebtId?: string
  propertyType?: string
  occupancy?: PropertyOccupancy
  address?: string
  vehicleYear?: number | null
  make?: string
  model?: string
  odometerKm?: number | null
  vin?: string
  /** Primary property and vehicle values stay on the existing product inputs. */
  sourceOfTruth: 'property' | 'vehicle' | 'additional'
}

export type UnderwritingInput = {
  borrower: BorrowerProfile
  /** Optional. Stays in the browser and is omitted from the report when blank. */
  personal?: BorrowerPersonalDetails
  property: PropertyProfile
  product: ProductRequest
  selfEmployed: SelfEmployedProfile
  rentalProperties: RentalProperty[]
  rentalIncomeMethod: RentalIncomeMethod
  closingCosts: ClosingCostInputs
  /** Itemized debts. When omitted, monthlyOtherDebts stays the single debt total. */
  debts?: DebtItem[]
  /** Extra pledged assets. The subject property or vehicle stays on the existing inputs. */
  collateral?: CollateralAsset[]
  /** Collections seen on an imported credit file. Kept even when left out of monthly debts. */
  creditCollections?: { lender: string; balance: number | null; rating: string | null }[]
  /** Derogatory credit-file flags used to keep A-tier fit honest. */
  creditFileFlags?: CreditFileFlags
}

export type StressTestSummary = {
  contractAnnualRate: number
  qualifyingAnnualRate: number
  floorApplied: boolean
  contractMonthlyPayment: number
  qualifyingMonthlyPayment: number
}

export type EquityBreakdown = {
  propertyValue: number
  loanAmount: number
  existingMortgageBalance: number
  revolvingAmount: number
  downPayment: number
  ltvPercent: number | null
  combinedLtvPercent: number | null
  equityAmount: number | null
  equityPercent: number | null
  cmhcPremiumRate: number
  cmhcPremiumAmount: number
  insuredPrincipal: number
  minimumDownPayment: number | null
  minimumDownPaymentMet: boolean | null
  availableHelocRoom: number | null
}

export type RatioBreakdown = {
  grossAnnualIncome: number
  grossMonthlyIncome: number
  contractMonthlyPayment: number
  qualifyingMonthlyPayment: number
  existingMortgageQualifyingPayment: number
  revolvingQualifyingPayment: number
  monthlyPropertyTax: number
  monthlyHeating: number
  condoFeesIncluded: number
  monthlyHousingCosts: number
  monthlyOtherDebts: number
  monthlyQualifyingDebtPayments: number
  gdsPercent: number
  tdsPercent: number
}

export type CriterionResult = {
  id: string
  label: string
  status: CriterionStatus
  actual: string
  threshold: string
  detail: string
}

export type LenderTierResult = {
  tier: LenderTierId
  name: string
  fit: FitStatus
  score: number
  criteria: CriterionResult[]
  notes: string[]
}

export type BindingConstraint =
  | 'gds'
  | 'tds'
  | 'ltv'
  | 'down_payment'
  | 'credit_score'
  | 'loan_cap'
  | 'pti'
  | 'vehicle_age'
  | 'not_applicable'

export type TierBorrowingPower = {
  tier: LenderTierId
  applicable: boolean
  eligible: boolean
  maxBorrowingAmount: number
  maxPurchasePrice: number | null
  bindingConstraint: BindingConstraint
  reason: string
}

export type WhatIfAdjustments = {
  monthlyDebtReduction: number
  extraDownPayment: number
  annualIncomeIncrease: number
  creditScoreIncrease: number
}

export type TierUnlockLeverKind =
  | 'monthly_debt_paydown'
  | 'extra_down_payment'
  | 'annual_income_increase'
  | 'credit_score_points'

export type TierUnlockLever = {
  kind: TierUnlockLeverKind
  amount: number
  targetTier: LenderTierId
  label: string
  detail: string
  clearsTargetAlone: boolean
}

export type ConsumerCreditSummary = {
  product: 'unsecured_loan' | 'student_loc' | 'vehicle_loan'
  loanAmount: number
  termMonths: number | null
  contractMonthlyPayment: number
  qualifyingMonthlyPayment: number
  inSchoolInterestOnlyPayment: number | null
  ptiPercent: number | null
  vehicleLtvPercent: number | null
  vehicleAgeYears: number | null
  programCap: number | null
  effectiveCreditScore: number
  coSignerApplied: boolean
  note: string
}

export type RatioSnapshot = {
  gdsPercent: number
  tdsPercent: number
  monthlyHousingCosts: number
  monthlyOtherDebts: number
}

export type DebtPayoutSummary = {
  items: DebtItem[]
  totalPayoutBalance: number
  proceedsPayoutBalance: number
  borrowerFundedPayoutBalance: number
  monthlyDebtRemoved: number
  monthlyHousingRemoved: number
  requestedAmount: number
  proceedsShortfall: number
  before: RatioSnapshot
  after: RatioSnapshot
}

export type CollateralSummary = {
  applicable: boolean
  assets: CollateralAsset[]
  totalValue: number
  totalLiens: number
  netEquity: number
  /** Illustrative loan plus remaining liens, divided by pledged value. Not a lender advance rate. */
  loanToValuePercent: number | null
  note: string
}

export type UnderwritingReport = {
  input: UnderwritingInput
  employmentNote: string
  stressTest: StressTestSummary
  equity: EquityBreakdown
  ratios: RatioBreakdown
  bTierRatios: TierRatioSnapshot
  incomeBreakdown: QualifyingIncomeBreakdown
  rentalPortfolio: RentalPortfolioImpact
  closingCosts: ClosingCostsReport
  consumerCredit: ConsumerCreditSummary | null
  maxEstimatedMortgageATier: number | null
  borrowingPower: TierBorrowingPower[]
  tiers: LenderTierResult[]
  warnings: string[]
  debtPayout: DebtPayoutSummary
  collateral: CollateralSummary
}
