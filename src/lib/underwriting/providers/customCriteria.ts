import type { LenderTierId, ProductKind } from '../types'
import { publicCanadianBenchmarkProvider } from './publicCanadianBenchmark'
import type { CriteriaOverrides, LenderCriteriaProvider, TierPolicyThresholds } from './types'

const CREDIT_CAUTION_BAND = 30

function finiteOrUndefined(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) ? value : undefined
}

export function hasCriteriaOverrides(overrides: CriteriaOverrides): boolean {
  return Object.values(overrides).some((value) => value !== undefined && Number.isFinite(value))
}

function applyOverrides(
  base: TierPolicyThresholds,
  tier: LenderTierId,
  overrides: CriteriaOverrides,
): TierPolicyThresholds {
  if (tier === 'A') {
    const minCreditScore = finiteOrUndefined(overrides.aMinCreditScore) ?? base.minCreditScore
    return {
      ...base,
      minCreditScore,
      warnCreditScore:
        finiteOrUndefined(overrides.aMinCreditScore) !== undefined
          ? Math.max(300, minCreditScore - CREDIT_CAUTION_BAND)
          : base.warnCreditScore,
      maxGdsPct: finiteOrUndefined(overrides.aMaxGdsPct) ?? base.maxGdsPct,
      maxTdsPct: finiteOrUndefined(overrides.aMaxTdsPct) ?? base.maxTdsPct,
    }
  }

  if (tier === 'B') {
    const minCreditScore = finiteOrUndefined(overrides.bMinCreditScore) ?? base.minCreditScore
    return {
      ...base,
      minCreditScore,
      warnCreditScore:
        finiteOrUndefined(overrides.bMinCreditScore) !== undefined
          ? Math.max(300, minCreditScore - CREDIT_CAUTION_BAND)
          : base.warnCreditScore,
      maxGdsPct: finiteOrUndefined(overrides.bMaxGdsPct) ?? base.maxGdsPct,
      maxTdsPct: finiteOrUndefined(overrides.bMaxTdsPct) ?? base.maxTdsPct,
    }
  }

  const maxLtvPct = finiteOrUndefined(overrides.cMaxLtvPct)
  if (maxLtvPct === undefined) {
    return { ...base }
  }
  return {
    ...base,
    maxLtvPct,
  }
}

export function createCustomCriteriaProvider(overrides: CriteriaOverrides): LenderCriteriaProvider {
  const cleaned: CriteriaOverrides = {
    aMinCreditScore: finiteOrUndefined(overrides.aMinCreditScore),
    aMaxGdsPct: finiteOrUndefined(overrides.aMaxGdsPct),
    aMaxTdsPct: finiteOrUndefined(overrides.aMaxTdsPct),
    bMinCreditScore: finiteOrUndefined(overrides.bMinCreditScore),
    bMaxGdsPct: finiteOrUndefined(overrides.bMaxGdsPct),
    bMaxTdsPct: finiteOrUndefined(overrides.bMaxTdsPct),
    cMaxLtvPct: finiteOrUndefined(overrides.cMaxLtvPct),
  }

  return {
    id: 'custom_policy_overrides',
    name: 'Custom Policy Overrides',
    sourceType: 'custom_override',
    description: 'User-edited threshold overrides merged onto the illustrative public Canadian guidelines.',
    disclaimer:
      'Custom overrides are local illustrations only. They are not a lender policy, live bank feed, or credit decision.',
    getTierPolicy(productType: ProductKind, tier: LenderTierId) {
      return applyOverrides(publicCanadianBenchmarkProvider.getTierPolicy(productType, tier), tier, cleaned)
    },
  }
}

export function resolveCriteriaProvider(overrides: CriteriaOverrides = {}): LenderCriteriaProvider {
  return hasCriteriaOverrides(overrides)
    ? createCustomCriteriaProvider(overrides)
    : publicCanadianBenchmarkProvider
}
