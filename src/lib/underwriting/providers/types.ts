import type { LenderTierId, ProductKind } from '../types'

export type TierPolicyThresholds = {
  minCreditScore: number
  warnCreditScore: number
  maxGdsPct?: number
  maxTdsPct: number
  maxPtiPct?: number
  maxLtvPct?: number
  maxLoanCap?: number
}

export type LenderCriteriaSourceType = 'public_benchmark' | 'custom_override' | 'live_feed_placeholder'

export type LenderCriteriaProvider = {
  id: string
  name: string
  sourceType: LenderCriteriaSourceType
  description: string
  disclaimer: string
  getTierPolicy(productType: ProductKind, tier: LenderTierId): TierPolicyThresholds
}

export type CriteriaOverrides = {
  aMinCreditScore?: number
  aMaxGdsPct?: number
  aMaxTdsPct?: number
  bMinCreditScore?: number
  bMaxGdsPct?: number
  bMaxTdsPct?: number
  cMaxLtvPct?: number
}

export type LiveBankConnectionStatus = {
  connected: false
  label: 'Not connected (planned)'
  detail: string
}

export interface LiveBankIntegrationBoundary {
  readonly id: 'live_bank_feeds'
  readonly status: LiveBankConnectionStatus
  listAccounts(): Promise<never>
  fetchTransactions(): Promise<never>
}
