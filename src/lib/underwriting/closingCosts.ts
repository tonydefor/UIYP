import {
  BC_FTHB_EXEMPTION_MAX,
  BC_FTHB_FIRST_TIER_VALUE,
  BC_FTHB_FULL_EXEMPTION_PRICE,
  BC_FTHB_PHASE_OUT_PRICE,
  LENDER_CLOSING_COST_BUFFER_RATE,
  ONTARIO_FTHB_REBATE_MAX,
  TORONTO_FTHB_REBATE_MAX,
} from './constants'
import { isNonRealEstateProduct, isPurchaseProduct } from './closingCostDefaults'
import { roundCents } from './mortgageMath'
import type {
  ClosingCostInputs,
  ClosingCostsReport,
  LandTransferTaxBreakdown,
  ProductRequest,
  ProvinceCode,
  TorontoPropertyKind,
} from './types'

type Bracket = {
  ceiling: number
  rate: number
}

const ONTARIO_BRACKETS: Bracket[] = [
  { ceiling: 55_000, rate: 0.005 },
  { ceiling: 250_000, rate: 0.01 },
  { ceiling: 400_000, rate: 0.015 },
  { ceiling: 2_000_000, rate: 0.02 },
  { ceiling: Number.POSITIVE_INFINITY, rate: 0.025 },
]

/**
 * City of Toronto MLTT schedule in force since April 1, 2026.
 * Luxury brackets apply only to one- or two-unit single-family homes.
 */
export const TORONTO_MLTT_EFFECTIVE_DATE = 'April 1, 2026'

const TORONTO_SINGLE_FAMILY_BRACKETS: Bracket[] = [
  { ceiling: 55_000, rate: 0.005 },
  { ceiling: 250_000, rate: 0.01 },
  { ceiling: 400_000, rate: 0.015 },
  { ceiling: 2_000_000, rate: 0.02 },
  { ceiling: 3_000_000, rate: 0.025 },
  { ceiling: 4_000_000, rate: 0.044 },
  { ceiling: 5_000_000, rate: 0.0545 },
  { ceiling: 10_000_000, rate: 0.065 },
  { ceiling: 20_000_000, rate: 0.0755 },
  { ceiling: Number.POSITIVE_INFINITY, rate: 0.086 },
]

const TORONTO_OTHER_BRACKETS: Bracket[] = [
  { ceiling: 55_000, rate: 0.005 },
  { ceiling: 250_000, rate: 0.01 },
  { ceiling: 400_000, rate: 0.015 },
  { ceiling: Number.POSITIVE_INFINITY, rate: 0.02 },
]

const BC_BRACKETS: Bracket[] = [
  { ceiling: 200_000, rate: 0.01 },
  { ceiling: 2_000_000, rate: 0.02 },
  { ceiling: 3_000_000, rate: 0.03 },
  { ceiling: Number.POSITIVE_INFINITY, rate: 0.05 },
]

const QUEBEC_BRACKETS: Bracket[] = [
  { ceiling: 58_900, rate: 0.005 },
  { ceiling: 294_600, rate: 0.01 },
  { ceiling: Number.POSITIVE_INFINITY, rate: 0.015 },
]

const MANITOBA_BRACKETS: Bracket[] = [
  { ceiling: 30_000, rate: 0 },
  { ceiling: 90_000, rate: 0.005 },
  { ceiling: 150_000, rate: 0.01 },
  { ceiling: 200_000, rate: 0.015 },
  { ceiling: Number.POSITIVE_INFINITY, rate: 0.02 },
]

const CMHC_PST_RATES: Record<ProvinceCode, number> = {
  ON: 0.08,
  QC: 0.09,
  SK: 0.06,
  MB: 0.07,
  BC: 0,
  AB: 0,
  NS: 0,
  NB: 0,
  NL: 0,
  PE: 0,
}

const CMHC_PST_LABELS: Record<ProvinceCode, string> = {
  ON: '8% Ontario PST',
  QC: '9% Quebec QST',
  SK: '6% Saskatchewan PST',
  MB: '7% Manitoba RST',
  BC: '0% — British Columbia does not charge PST on the CMHC premium',
  AB: '0% — Alberta does not charge PST on the CMHC premium',
  NS: '0% — Nova Scotia does not charge PST on the CMHC premium',
  NB: '0% — New Brunswick does not charge PST on the CMHC premium',
  NL: '0% — Newfoundland and Labrador does not charge PST on the CMHC premium',
  PE: '0% — Prince Edward Island does not charge PST on the CMHC premium',
}

export function cmhcPstRate(province: ProvinceCode): number {
  return CMHC_PST_RATES[province]
}

export function cmhcPstLabel(province: ProvinceCode): string {
  return CMHC_PST_LABELS[province]
}

export function bracketTax(amount: number, brackets: Bracket[]): number {
  const value = Math.max(0, amount)
  let tax = 0
  let previous = 0
  for (const bracket of brackets) {
    if (value <= previous) {
      break
    }
    const slice = Math.min(value, bracket.ceiling) - previous
    tax += slice * bracket.rate
    previous = bracket.ceiling
  }
  return roundCents(tax)
}

export function ontarioLandTransferTax(price: number): number {
  return bracketTax(price, ONTARIO_BRACKETS)
}

export function torontoMunicipalLandTransferTax(
  price: number,
  propertyKind: TorontoPropertyKind = 'single_family',
): number {
  return bracketTax(price, propertyKind === 'other' ? TORONTO_OTHER_BRACKETS : TORONTO_SINGLE_FAMILY_BRACKETS)
}

export function britishColumbiaPropertyTransferTax(price: number): number {
  return bracketTax(price, BC_BRACKETS)
}

export function quebecWelcomeTax(price: number): number {
  return bracketTax(price, QUEBEC_BRACKETS)
}

export function manitobaLandTransferTax(price: number): number {
  return bracketTax(price, MANITOBA_BRACKETS)
}

function albertaIncrementFee(amount: number): number {
  if (amount <= 0) {
    return 0
  }
  return 50 + Math.ceil(amount / 5_000) * 5
}

export function albertaTitleAndMortgageFees(propertyValue: number, mortgageAmount: number): number {
  return albertaIncrementFee(propertyValue) + albertaIncrementFee(mortgageAmount)
}

export function saskatchewanTitleTransferFee(price: number): number {
  if (price <= 500) {
    return 0
  }
  if (price <= 6_300) {
    return 25
  }
  return roundCents(price * 0.004)
}

export function newfoundlandRegistrationFee(price: number): number {
  if (price <= 0) {
    return 0
  }
  if (price <= 500) {
    return 100
  }
  return roundCents(100 + Math.ceil((price - 500) / 100) * 0.4)
}

export function novaScotiaDeedTransferTax(price: number): number {
  return roundCents(Math.max(0, price) * 0.015)
}

export function newBrunswickTransferTax(price: number): number {
  return roundCents(Math.max(0, price) * 0.01)
}

export function peiTransferTax(price: number): number {
  if (price <= 30_000) {
    return 0
  }
  return roundCents(price * 0.01)
}

function emptyLandTransferTax(note: string): LandTransferTaxBreakdown {
  return {
    provincialTax: 0,
    municipalTax: 0,
    provincialRebate: 0,
    municipalRebate: 0,
    netLandTransferTax: 0,
    note,
  }
}

function bcFirstTimeBuyerExemption(price: number, provincialTax: number): number {
  if (price <= 0 || provincialTax <= 0) {
    return 0
  }
  if (price <= BC_FTHB_FIRST_TIER_VALUE) {
    return provincialTax
  }
  if (price <= BC_FTHB_FULL_EXEMPTION_PRICE) {
    return Math.min(provincialTax, BC_FTHB_EXEMPTION_MAX)
  }
  if (price >= BC_FTHB_PHASE_OUT_PRICE) {
    return 0
  }
  const remaining = (BC_FTHB_PHASE_OUT_PRICE - price) / (BC_FTHB_PHASE_OUT_PRICE - BC_FTHB_FULL_EXEMPTION_PRICE)
  return roundCents(Math.min(provincialTax, BC_FTHB_EXEMPTION_MAX * remaining))
}

export function computeLandTransferTax(params: {
  province: ProvinceCode
  isToronto: boolean
  isFirstTimeBuyer: boolean
  purchasePrice: number
  mortgageAmount: number
  torontoPropertyKind?: TorontoPropertyKind
}): LandTransferTaxBreakdown {
  const price = Math.max(0, params.purchasePrice)
  const firstTimeBuyer = params.isFirstTimeBuyer
  let provincialTax = 0
  let municipalTax = 0
  let provincialRebate = 0
  let municipalRebate = 0
  let note = ''

  if (params.province === 'ON') {
    provincialTax = ontarioLandTransferTax(price)
    provincialRebate = firstTimeBuyer ? Math.min(provincialTax, ONTARIO_FTHB_REBATE_MAX) : 0
    if (params.isToronto) {
      municipalTax = torontoMunicipalLandTransferTax(price, params.torontoPropertyKind ?? 'single_family')
      municipalRebate = firstTimeBuyer ? Math.min(municipalTax, TORONTO_FTHB_REBATE_MAX) : 0
      note = firstTimeBuyer
        ? 'Ontario provincial LTT plus Toronto municipal LTT, with first-time buyer rebates of up to $4,000 provincial and $4,475 municipal.'
        : params.torontoPropertyKind === 'other'
          ? 'Ontario provincial LTT plus Toronto municipal LTT. Condos and other non-single-family homes stay at 2.0% above $400,000.'
          : 'Ontario provincial LTT plus Toronto municipal LTT. Single-family luxury tiers apply above $3,000,000.'
    } else {
      note = firstTimeBuyer
        ? 'Ontario provincial LTT with a first-time buyer rebate of up to $4,000.'
        : 'Ontario provincial LTT: 0.5% to $55,000, 1.0% to $250,000, 1.5% to $400,000, 2.0% to $2,000,000, and 2.5% above $2,000,000.'
    }
  } else if (params.province === 'BC') {
    provincialTax = britishColumbiaPropertyTransferTax(price)
    provincialRebate = firstTimeBuyer ? bcFirstTimeBuyerExemption(price, provincialTax) : 0
    note = firstTimeBuyer
      ? 'BC property transfer tax with the first-time buyer exemption on the first $500,000, full up to $835,000, phased out from $835,000 to $860,000.'
      : 'BC property transfer tax: 1% to $200,000, 2% to $2,000,000, 3% to $3,000,000, and 5% above $3,000,000.'
  } else if (params.province === 'QC') {
    provincialTax = quebecWelcomeTax(price)
    note =
      'Illustrative standard Quebec welcome-tax brackets: 0.5% to $58,900, 1.0% to $294,600, and 1.5% above $294,600. Montreal and some municipalities use higher tiers.'
  } else if (params.province === 'AB') {
    provincialTax = albertaTitleAndMortgageFees(price, params.mortgageAmount)
    note =
      'Alberta has no percentage land transfer tax. Illustrative Land Titles fees are $50 plus $5 per $5,000 or part of property value, plus $50 plus $5 per $5,000 or part of the mortgage amount.'
  } else if (params.province === 'MB') {
    provincialTax = manitobaLandTransferTax(price)
    note =
      'Manitoba land transfer tax: 0% to $30,000, 0.5% to $90,000, 1.0% to $150,000, 1.5% to $200,000, and 2.0% above $200,000. Manitoba has no standard first-time buyer LTT rebate.'
  } else if (params.province === 'SK') {
    provincialTax = saskatchewanTitleTransferFee(price)
    note =
      'Saskatchewan has no land transfer tax. Illustrative title transfer fee: $0 up to $500, $25 up to $6,300, then 0.4% of value.'
  } else if (params.province === 'NS') {
    provincialTax = novaScotiaDeedTransferTax(price)
    note =
      'Nova Scotia deed transfer tax is municipal. This tool uses a 1.5% illustrative benchmark; local rates can differ.'
  } else if (params.province === 'NB') {
    provincialTax = newBrunswickTransferTax(price)
    note = 'New Brunswick real property transfer tax benchmark: 1% of the purchase price.'
  } else if (params.province === 'NL') {
    provincialTax = newfoundlandRegistrationFee(price)
    note =
      'Newfoundland and Labrador has no land transfer tax. Illustrative Registry of Deeds fee: $100 plus $0.40 per $100 or part above $500.'
  } else {
    provincialTax = peiTransferTax(price)
    provincialRebate = firstTimeBuyer ? provincialTax : 0
    note = firstTimeBuyer
      ? 'PEI real property transfer tax is 1% above $30,000, with a full first-time buyer exemption in this illustrative benchmark.'
      : 'PEI real property transfer tax: 0% up to $30,000, then 1% of the purchase price.'
  }

  const netLandTransferTax = roundCents(
    Math.max(0, provincialTax - provincialRebate) + Math.max(0, municipalTax - municipalRebate),
  )

  return {
    provincialTax,
    municipalTax,
    provincialRebate,
    municipalRebate,
    netLandTransferTax,
    note,
  }
}

export function computeClosingCosts(params: {
  product: ProductRequest
  propertyValue: number
  closingCosts: ClosingCostInputs
  mortgageAmount: number
  downPayment: number
  cmhcPremiumAmount: number
}): ClosingCostsReport {
  const legalAndTitle = Math.max(0, params.closingCosts.legalAndTitle)
  const appraisalAndInspection = Math.max(0, params.closingCosts.appraisalAndInspection)
  const pstRate = cmhcPstRate(params.closingCosts.province)
  const bufferBase = Math.max(0, params.propertyValue)

  if (isNonRealEstateProduct(params.product)) {
    return {
      landTransferTax: emptyLandTransferTax(
        'Land transfer tax does not apply to unsecured loans, student lines of credit, vehicle loans, or unsecured lines of credit.',
      ),
      cmhcPstRate: pstRate,
      cmhcPstAmount: 0,
      legalAndTitle: 0,
      appraisalAndInspection: 0,
      totalClosingCosts: 0,
      downPayment: 0,
      totalCashToClose: 0,
      lenderClosingCostBuffer15Pct: 0,
      applicable: false,
      note: 'This product has no real-estate closing costs or cash-to-close requirement in this tool.',
    }
  }

  if (!isPurchaseProduct(params.product)) {
    const totalClosingCosts = roundCents(legalAndTitle + appraisalAndInspection)
    return {
      landTransferTax: emptyLandTransferTax(
        'Land transfer tax is not charged on a refinance, HELOC, or secured line of credit in this tool.',
      ),
      cmhcPstRate: pstRate,
      cmhcPstAmount: 0,
      legalAndTitle,
      appraisalAndInspection,
      totalClosingCosts,
      downPayment: 0,
      totalCashToClose: totalClosingCosts,
      lenderClosingCostBuffer15Pct: roundCents(bufferBase * LENDER_CLOSING_COST_BUFFER_RATE),
      applicable: true,
      note: 'Refinance, HELOC, and secured-line files use the editable legal, discharge, and appraisal fee estimate. Land transfer tax and CMHC PST do not apply.',
    }
  }

  const landTransferTax = computeLandTransferTax({
    province: params.closingCosts.province,
    isToronto: params.closingCosts.province === 'ON' && params.closingCosts.isToronto,
    isFirstTimeBuyer: params.closingCosts.isFirstTimeBuyer,
    purchasePrice: params.propertyValue,
    mortgageAmount: params.mortgageAmount,
    torontoPropertyKind: params.closingCosts.torontoPropertyKind ?? 'single_family',
  })
  const cmhcPstAmount = roundCents(Math.max(0, params.cmhcPremiumAmount) * pstRate)
  const downPayment = Math.max(0, params.downPayment)
  const totalClosingCosts = roundCents(
    landTransferTax.netLandTransferTax + cmhcPstAmount + legalAndTitle + appraisalAndInspection,
  )

  return {
    landTransferTax,
    cmhcPstRate: pstRate,
    cmhcPstAmount,
    legalAndTitle,
    appraisalAndInspection,
    totalClosingCosts,
    downPayment,
    totalCashToClose: roundCents(downPayment + totalClosingCosts),
    lenderClosingCostBuffer15Pct: roundCents(bufferBase * LENDER_CLOSING_COST_BUFFER_RATE),
    applicable: true,
    note: `CMHC PST is cash due at closing and is never added to mortgage principal. ${cmhcPstLabel(params.closingCosts.province)}.`,
  }
}
