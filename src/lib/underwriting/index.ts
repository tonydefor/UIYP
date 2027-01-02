export type {
  BorrowerPersonalDetails,
  BorrowerProfile,
  CoSignerProfile,
  CriterionResult,
  CriterionStatus,
  EmploymentStatus,
  EquityBreakdown,
  FitStatus,
  HelocRequest,
  LenderTierId,
  MaritalStatus,
  LenderTierResult,
  LineOfCreditRequest,
  LineOfCreditSecurity,
  MortgagePurpose,
  MortgageRequest,
  ProductKind,
  ProductRequest,
  PropertyProfile,
  RatioBreakdown,
  StressTestSummary,
  BindingConstraint,
  ClosingCostInputs,
  ClosingCostsReport,
  LandTransferTaxBreakdown,
  ProvinceCode,
  QualifyingIncomeBreakdown,
  RentalIncomeMethod,
  RentalPortfolioImpact,
  RentalProperty,
  RentalPropertyImpact,
  SelfEmployedAddBacks,
  SelfEmployedIncomeResult,
  SelfEmployedProfile,
  TierBorrowingPower,
  TierRatioSnapshot,
  TierUnlockLever,
  TierUnlockLeverKind,
  UnderwritingInput,
  UnderwritingReport,
  WhatIfAdjustments,
} from './types'

export { buildUnderwritingReport } from './report'
export type {
  BankImportSummary,
  BankTransaction,
  DetectedRecurringItem,
  SampleBankDataset,
  TransactionCategory,
} from './bankImport'
export {
  SAMPLE_BANK_DATASETS,
  SAMPLE_DATA_LABEL,
  analyzeBankTransactions,
  applySelectedImportItems,
  parseBankTransactionsCsv,
  summarizeBankCsv,
} from './bankImport'
export type {
  CreditApplyTarget,
  CreditTradeline,
  CreditTradelineStatus,
  CreditTradelineType,
  ParsedCreditReport,
  SampleCreditReport,
} from './creditReport'
export {
  CREDIT_SAMPLE_DATA_LABEL,
  REVOLVING_PAYMENT_RATE,
  SAMPLE_CREDIT_REPORTS,
  applyCreditReportToProfile,
  parseCreditReportInput,
} from './creditReport'
export type {
  CreditBureauAdapter,
  CreditBureauId,
  CriteriaOverrides,
  LenderCriteriaProvider,
  TierPolicyThresholds,
} from './providers'
export {
  createCustomCriteriaProvider,
  liveBankIntegrationBoundary,
  publicCanadianBenchmarkProvider,
  resolveCriteriaProvider,
  equifaxCanadaAdapter,
  transUnionCanadaAdapter,
} from './providers'
export type {
  MatrixAmortizationYears,
  RateCompounding,
  RateTermConfig,
  RateTermId,
  RateTermOverrides,
  RenewalShockResult,
  RenewalShockRow,
  TermMatrixRow,
  TermSimulation,
} from './amortizationMatrix'
export {
  CMHC_30YR_SURCHARGE_NOTE,
  CMHC_30YR_SURCHARGE_RATE,
  DEFAULT_RENEWAL_RATE_DELTAS_PCT,
  FIXED_3YR_SPREAD,
  RENEWAL_RATE_FLOOR,
  VARIABLE_5YR_SPREAD,
  computeAmortizationMatrix,
  computeRenewalShock,
  defaultRateTermConfigs,
  simulateMortgageTerm,
} from './amortizationMatrix'
export { qualifyingAnnualRate, canadianMonthlyRate, stressTestFloorApplied } from './rates'
export { monthlyMortgagePayment, principalFromMonthlyPayment } from './mortgageMath'
export { monthlyInstallmentPayment, principalFromMonthlyInstallment } from './installmentMath'
export { minimumDownPayment, downPaymentMeetsMinimum, loanToValuePercent } from './downPayment'
export { cmhcPremiumRate, cmhcPremiumAmount, insuredPrincipal } from './insurance'
export { availableHelocRoom } from './heloc'
export {
  gdsPercent,
  tdsPercent,
  monthlyHousingCosts,
  includedCondoFees,
  unsecuredLocMonthlyPayment,
} from './ratios'
export { scoreLenderTiers } from './scoring'
export { borrowingPowerByTier, borrowingPowerForTier } from './borrowingPower'
export { applyWhatIf, EMPTY_WHAT_IF, tierUnlockLevers, whatIfSummary } from './whatIf'
export { computeSelfEmployedQualifyingIncome } from './selfEmployed'
export { computeRentalPortfolioImpact, computeRentalPropertyImpact, rentalCarryingCost } from './rental'
export { qualifyingIncomeBreakdown, tierMonthlyDebts, tierMonthlyIncome } from './qualifying'
export {
  coSignerAnnualIncome,
  coSignerMonthlyObligations,
  disabledCoSigner,
  effectiveCreditScore,
} from './coSigner'
export {
  computeClosingCosts,
  computeLandTransferTax,
  ontarioLandTransferTax,
  torontoMunicipalLandTransferTax,
  britishColumbiaPropertyTransferTax,
  cmhcPstRate,
} from './closingCosts'
export type { ApprovalCondition, ConditionCategory } from './approvalConditions'
export {
  APPROVAL_CONDITIONS_DISCLAIMER,
  CONDITION_CATEGORY_LABEL,
  buildApprovalConditions,
  formatApprovalConditionsMarkdown,
} from './approvalConditions'
export {
  formatCad,
  formatCadExact,
  formatPercent,
  formatRate,
} from './format'
export type {
  CreateSavedScenarioOptions,
  SavedScenario,
  ScenarioComparison,
  ScenarioComparisonEntry,
  ScenarioMetricDeltas,
  ScenarioMetricSnapshot,
  ScenarioStorage,
  ScenarioTierSnapshot,
} from './scenarios'
export {
  BROKER_SUMMARY_DISCLAIMER,
  MAX_SAVED_SCENARIOS,
  SAVED_SCENARIOS_STORAGE_KEY,
  cloneUnderwritingInput,
  compareScenarios,
  createSavedScenario,
  defaultScenarioName,
  formatBrokerSummaryText,
  formatGeneratedAt,
  formatSignedCad,
  formatSignedCadExact,
  formatSignedPercent,
  formatSignedRate,
  loadSavedScenarios,
  persistSavedScenarios,
  clearSavedScenarios,
  productLabel,
  serializeScenarioExport,
} from './scenarios'
