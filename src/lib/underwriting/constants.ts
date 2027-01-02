/** Illustrative public Canadian benchmark figures used by this pre-qualification tool. */

export const OSFI_QUALIFYING_FLOOR = 0.0525
export const OSFI_STRESS_BUFFER = 0.02

export const HELOC_STANDALONE_MAX_LTV = 0.65
export const COMBINED_SECURED_MAX_LTV = 0.8
export const UNINSURED_MAX_LTV = 0.8
export const INSURED_PURCHASE_MAX_LTV = 0.95
export const REFINANCE_MAX_LTV = 0.8
export const INSURED_PURCHASE_PRICE_CAP = 1_500_000

export const MIN_DOWN_PAYMENT_FIRST_TIER_CAP = 500_000
export const MIN_DOWN_PAYMENT_FIRST_TIER_RATE = 0.05
export const MIN_DOWN_PAYMENT_SECOND_TIER_RATE = 0.1
export const MIN_DOWN_PAYMENT_HIGH_RATIO_PRICE = 1_500_000
export const MIN_DOWN_PAYMENT_HIGH_RATIO_RATE = 0.2

export const CMHC_LTV_80 = 80
export const CMHC_LTV_85 = 85
export const CMHC_LTV_90 = 90
export const CMHC_LTV_95 = 95
export const CMHC_PREMIUM_80_01_TO_85 = 0.028
export const CMHC_PREMIUM_85_01_TO_90 = 0.031
export const CMHC_PREMIUM_90_01_TO_95 = 0.04

export const CONDO_FEE_INCLUSION_RATE = 0.5
export const LOC_UNSECURED_PAYMENT_RATE = 0.03
export const HELOC_ILLUSTRATIVE_AMORTIZATION_YEARS = 25
export const SECURED_LOC_ILLUSTRATIVE_AMORTIZATION_YEARS = 25

export const A_TIER_CREDIT_PASS = 680
export const A_TIER_CREDIT_WARN = 650
export const A_TIER_GDS_MAX = 39
export const A_TIER_TDS_MAX = 44

export const B_TIER_CREDIT_PASS = 580
export const B_TIER_CREDIT_WARN = 550
export const B_TIER_GDS_MAX = 50
export const B_TIER_TDS_MAX = 50
export const B_TIER_LTV_MAX = 80

export const C_TIER_LTV_PASS = 75
export const C_TIER_LTV_WARN = 80
export const C_TIER_CREDIT_WARN = 550
export const C_TIER_RATIO_WARN = 50
export const C_TIER_RATIO_FAIL = 65

export const DEFAULT_AMORTIZATION_YEARS = 25
export const DEFAULT_HEATING_MONTHLY = 150
export const SOLE_PROP_GROSS_UP_RATE = 0.15
export const RENTAL_ADD_BACK_RATE = 0.5
export const RENTAL_OFFSET_RATE = 0.8

export const DEFAULT_PURCHASE_LEGAL_AND_TITLE = 1_800
export const DEFAULT_PURCHASE_APPRAISAL_AND_INSPECTION = 900
export const DEFAULT_REFINANCE_CLOSING_FEES = 1_500
export const LENDER_CLOSING_COST_BUFFER_RATE = 0.015

export const ONTARIO_FTHB_REBATE_MAX = 4_000
export const TORONTO_FTHB_REBATE_MAX = 4_475
export const BC_FTHB_EXEMPTION_MAX = 8_000
export const BC_FTHB_FULL_EXEMPTION_PRICE = 835_000
export const BC_FTHB_PHASE_OUT_PRICE = 860_000
export const BC_FTHB_FIRST_TIER_VALUE = 500_000

export const UNSECURED_LOAN_A_CAP = 75_000
export const UNSECURED_LOAN_B_CAP = 50_000
export const UNSECURED_LOAN_C_CAP = 20_000
export const UNSECURED_LOAN_C_CREDIT_PASS = 500
export const UNSECURED_LOAN_C_TDS_MAX = 55
export const UNSECURED_LOAN_DEFAULT_TERM_MONTHS = 60

export const STUDENT_LOC_UNDERGRAD_CAP = 60_000
export const STUDENT_LOC_GRADUATE_CAP = 100_000
export const STUDENT_LOC_PROFESSIONAL_CAP = 250_000
export const STUDENT_LOC_PAYMENT_RATE = 0.03
export const STUDENT_LOC_LOW_INCOME_ANNUAL = 40_000

export const VEHICLE_A_PTI_MAX = 15
export const VEHICLE_B_PTI_MAX = 20
export const VEHICLE_C_PTI_MAX = 25
export const VEHICLE_A_LTV_MAX = 110
export const VEHICLE_B_LTV_MAX = 125
export const VEHICLE_C_LTV_MAX = 130
export const VEHICLE_A_MAX_AGE = 7
export const VEHICLE_B_MAX_AGE = 10
export const VEHICLE_C_MAX_AGE = 12
export const VEHICLE_C_TDS_MAX = 55
export const VEHICLE_DEFAULT_TERM_MONTHS = 60

/** Effective date of the public benchmark rules used in this tool, including Toronto MLTT. */
export const BENCHMARK_RULES_EFFECTIVE_DATE = 'April 1, 2026'

/** Extra CMHC premium for an insured amortization longer than 25 years. */
export const CMHC_AMORTIZATION_SURCHARGE_RATE = 0.002
