export type CreditBureauId = 'equifax_ca' | 'transunion_ca'

export type CreditBureauAdapter = {
  id: CreditBureauId
  name: string
  status: 'not_connected'
  requirementsSummary: string
}

const REQUIREMENTS_SUMMARY =
  'A future soft-pull needs commercial bureau onboarding, a permissible purpose, borrower KYC and consent, and a PIPEDA-compliant backend. This tool never submits a credit pull, never collects a SIN, and never calls a bureau.'

export const equifaxCanadaAdapter: CreditBureauAdapter = {
  id: 'equifax_ca',
  name: 'Equifax Canada',
  status: 'not_connected',
  requirementsSummary: REQUIREMENTS_SUMMARY,
}

export const transUnionCanadaAdapter: CreditBureauAdapter = {
  id: 'transunion_ca',
  name: 'TransUnion Canada',
  status: 'not_connected',
  requirementsSummary: REQUIREMENTS_SUMMARY,
}

export const CREDIT_BUREAU_ADAPTERS: CreditBureauAdapter[] = [equifaxCanadaAdapter, transUnionCanadaAdapter]

export const CREDIT_BUREAU_NOT_CONNECTED_LABEL = 'Not connected (requires bureau onboarding)'
