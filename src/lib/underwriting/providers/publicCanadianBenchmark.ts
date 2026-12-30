import {
  A_TIER_CREDIT_PASS,
  A_TIER_CREDIT_WARN,
  A_TIER_GDS_MAX,
  A_TIER_TDS_MAX,
  B_TIER_CREDIT_PASS,
  B_TIER_CREDIT_WARN,
  B_TIER_GDS_MAX,
  B_TIER_LTV_MAX,
  B_TIER_TDS_MAX,
  C_TIER_CREDIT_WARN,
  C_TIER_LTV_PASS,
  C_TIER_RATIO_FAIL,
  HELOC_STANDALONE_MAX_LTV,
  UNINSURED_MAX_LTV,
  UNSECURED_LOAN_A_CAP,
  UNSECURED_LOAN_B_CAP,
  UNSECURED_LOAN_C_CAP,
  UNSECURED_LOAN_C_CREDIT_PASS,
  UNSECURED_LOAN_C_TDS_MAX,
  VEHICLE_A_LTV_MAX,
  VEHICLE_A_PTI_MAX,
  VEHICLE_B_LTV_MAX,
  VEHICLE_B_PTI_MAX,
  VEHICLE_C_LTV_MAX,
  VEHICLE_C_PTI_MAX,
  VEHICLE_C_TDS_MAX,
} from '../constants'
import type { LenderTierId, ProductKind } from '../types'
import type { LenderCriteriaProvider, TierPolicyThresholds } from './types'

export const PUBLIC_BENCHMARK_DISCLAIMER =
  'Illustrative public Canadian guidelines. Not a lender policy, approval, live bank quote, or credit decision.'

function securedPolicy(productType: ProductKind, tier: LenderTierId): TierPolicyThresholds {
  if (tier === 'A') {
    return {
      minCreditScore: A_TIER_CREDIT_PASS,
      warnCreditScore: A_TIER_CREDIT_WARN,
      maxGdsPct: A_TIER_GDS_MAX,
      maxTdsPct: A_TIER_TDS_MAX,
      maxLtvPct: productType === 'heloc' ? HELOC_STANDALONE_MAX_LTV * 100 : UNINSURED_MAX_LTV * 100,
    }
  }
  if (tier === 'B') {
    return {
      minCreditScore: B_TIER_CREDIT_PASS,
      warnCreditScore: B_TIER_CREDIT_WARN,
      maxGdsPct: B_TIER_GDS_MAX,
      maxTdsPct: B_TIER_TDS_MAX,
      maxLtvPct: B_TIER_LTV_MAX,
    }
  }
  return {
    minCreditScore: C_TIER_CREDIT_WARN,
    warnCreditScore: C_TIER_CREDIT_WARN,
    maxGdsPct: 50,
    maxTdsPct: C_TIER_RATIO_FAIL,
    maxLtvPct: C_TIER_LTV_PASS,
  }
}

function unsecuredLoanPolicy(tier: LenderTierId): TierPolicyThresholds {
  if (tier === 'A') {
    return {
      minCreditScore: A_TIER_CREDIT_PASS,
      warnCreditScore: A_TIER_CREDIT_WARN,
      maxTdsPct: A_TIER_TDS_MAX,
      maxLoanCap: UNSECURED_LOAN_A_CAP,
    }
  }
  if (tier === 'B') {
    return {
      minCreditScore: B_TIER_CREDIT_PASS,
      warnCreditScore: B_TIER_CREDIT_WARN,
      maxTdsPct: B_TIER_TDS_MAX,
      maxLoanCap: UNSECURED_LOAN_B_CAP,
    }
  }
  return {
    minCreditScore: UNSECURED_LOAN_C_CREDIT_PASS,
    warnCreditScore: UNSECURED_LOAN_C_CREDIT_PASS,
    maxTdsPct: UNSECURED_LOAN_C_TDS_MAX,
    maxLoanCap: UNSECURED_LOAN_C_CAP,
  }
}

function studentLocPolicy(tier: LenderTierId): TierPolicyThresholds {
  if (tier === 'A') {
    return {
      minCreditScore: A_TIER_CREDIT_PASS,
      warnCreditScore: A_TIER_CREDIT_WARN,
      maxTdsPct: A_TIER_TDS_MAX,
    }
  }
  if (tier === 'B') {
    return {
      minCreditScore: B_TIER_CREDIT_PASS,
      warnCreditScore: B_TIER_CREDIT_WARN,
      maxTdsPct: B_TIER_TDS_MAX,
    }
  }
  return {
    minCreditScore: C_TIER_CREDIT_WARN,
    warnCreditScore: C_TIER_CREDIT_WARN,
    maxTdsPct: C_TIER_RATIO_FAIL,
  }
}

function vehiclePolicy(tier: LenderTierId): TierPolicyThresholds {
  if (tier === 'A') {
    return {
      minCreditScore: A_TIER_CREDIT_PASS,
      warnCreditScore: A_TIER_CREDIT_WARN,
      maxTdsPct: A_TIER_TDS_MAX,
      maxPtiPct: VEHICLE_A_PTI_MAX,
      maxLtvPct: VEHICLE_A_LTV_MAX,
    }
  }
  if (tier === 'B') {
    return {
      minCreditScore: B_TIER_CREDIT_PASS,
      warnCreditScore: B_TIER_CREDIT_WARN,
      maxTdsPct: B_TIER_TDS_MAX,
      maxPtiPct: VEHICLE_B_PTI_MAX,
      maxLtvPct: VEHICLE_B_LTV_MAX,
    }
  }
  return {
    minCreditScore: C_TIER_CREDIT_WARN,
    warnCreditScore: C_TIER_CREDIT_WARN,
    maxTdsPct: VEHICLE_C_TDS_MAX,
    maxPtiPct: VEHICLE_C_PTI_MAX,
    maxLtvPct: VEHICLE_C_LTV_MAX,
  }
}

export const publicCanadianBenchmarkProvider: LenderCriteriaProvider = {
  id: 'public_canadian_benchmark',
  name: 'Public Canadian Benchmarks',
  sourceType: 'public_benchmark',
  description: 'Illustrative public Canadian guidelines currently used by this pre-qualification tool.',
  disclaimer: PUBLIC_BENCHMARK_DISCLAIMER,
  getTierPolicy(productType, tier) {
    if (productType === 'unsecured_loan') {
      return unsecuredLoanPolicy(tier)
    }
    if (productType === 'student_loc') {
      return studentLocPolicy(tier)
    }
    if (productType === 'vehicle_loan') {
      return vehiclePolicy(tier)
    }
    return securedPolicy(productType, tier)
  },
}
