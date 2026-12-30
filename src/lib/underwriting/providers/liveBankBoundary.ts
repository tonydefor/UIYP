import type { LiveBankIntegrationBoundary } from './types'

export const LIVE_BANK_NOT_CONNECTED_LABEL = 'Not connected (planned)' as const

export const liveBankIntegrationBoundary: LiveBankIntegrationBoundary = {
  id: 'live_bank_feeds',
  status: {
    connected: false,
    label: LIVE_BANK_NOT_CONNECTED_LABEL,
    detail:
      'Live bank and Open Banking feeds are a planned boundary only. This tool never connects to a bank, never stores banking credentials, and never submits a credit pull.',
  },
  async listAccounts() {
    throw new Error('Live bank feeds are not connected.')
  },
  async fetchTransactions() {
    throw new Error('Live bank feeds are not connected.')
  },
}
