export type GlossaryCategory = 'ratios' | 'documents' | 'products' | 'lenders' | 'costs_taxes' | 'credit'

export type GlossaryTermId =
  | 'gds'
  | 'tds'
  | 'ltv'
  | 'pti'
  | 'heloc'
  | 'loc'
  | 'osfi'
  | 'cmhc'
  | 'pst'
  | 'noa'
  | 't1'
  | 't4'
  | 'loe'
  | 'ltt'
  | 'apr'
  | 'prime'
  | 'a_tier'
  | 'b_tier'
  | 'c_tier'
  | 'equifax'
  | 'transunion'
  | 'stress_test'
  | 'amortization'
  | 'co_signer'
  | 'equity'
  | 'stated_income'
  | 'fintrac'
  | 'pad'
  | 'ppsa'
  | 'avm'
  | 'mls'
  | 'cra'
  | 'bfs'
  | 'pipeda'

export type GlossaryEntry = {
  id: GlossaryTermId
  term: string
  fullName: string
  shortExplanation: string
  category: GlossaryCategory
  typicalBenchmark?: string
}

export const GLOSSARY_CATEGORY_LABEL: Record<GlossaryCategory | 'all', string> = {
  all: 'All',
  ratios: 'Ratios',
  documents: 'Documents',
  products: 'Products',
  lenders: 'Lenders',
  costs_taxes: 'Costs & Taxes',
  credit: 'Credit',
}

export const GLOSSARY: readonly GlossaryEntry[] = [
  {
    id: 'gds',
    term: 'GDS',
    fullName: 'Gross Debt Service',
    shortExplanation:
      'The share of your pre-tax income that would go to housing: mortgage, heat, property tax, and half of condo fees. Picture it as “how much of my paycheque is the home?”',
    category: 'ratios',
    typicalBenchmark: 'Illustrative major-bank guideline: under 39%.',
  },
  {
    id: 'tds',
    term: 'TDS',
    fullName: 'Total Debt Service',
    shortExplanation:
      'Housing costs plus your other monthly payments, such as car loans, credit cards, and student loans, divided by pre-tax income.',
    category: 'ratios',
    typicalBenchmark: 'Illustrative major-bank guideline: under 44%.',
  },
  {
    id: 'ltv',
    term: 'LTV',
    fullName: 'Loan-to-Value',
    shortExplanation:
      'The loan divided by the home or vehicle value. A $400,000 mortgage on a $500,000 home is 80% LTV. Combined LTV adds a home-equity line on top of the mortgage.',
    category: 'ratios',
    typicalBenchmark: 'Illustrative insured purchases can go to 95%. Many uninsured loans stop at 80%.',
  },
  {
    id: 'pti',
    term: 'PTI',
    fullName: 'Payment-to-Income',
    shortExplanation:
      'The loan payment divided by your gross monthly income. Used here for car loans, where the car payment is the main bill being tested.',
    category: 'ratios',
    typicalBenchmark: 'Illustrative major-bank car guideline: payment at or under 15% of gross income.',
  },
  {
    id: 'stress_test',
    term: 'Stress Test',
    fullName: 'OSFI B-20 safety-buffer test',
    shortExplanation:
      'Canadian banks check whether you could still afford the payment if rates rose. They use the higher of your rate plus 2 percentage points, or 5.25%.',
    category: 'ratios',
    typicalBenchmark: 'Illustrative floor: 5.25%, or contract rate + 2%, whichever is higher.',
  },
  {
    id: 'amortization',
    term: 'Amortization',
    fullName: 'Amortization period',
    shortExplanation:
      'How many years you would take to pay the loan down to zero if the payment never changed. A longer amortization means a smaller payment and more interest over time.',
    category: 'products',
  },
  {
    id: 'equity',
    term: 'Equity',
    fullName: 'Home equity',
    shortExplanation:
      'The part of the home you own outright: value minus the loans against it. More equity usually means more room to borrow, especially with private lenders.',
    category: 'ratios',
  },
  {
    id: 'heloc',
    term: 'HELOC',
    fullName: 'Home Equity Line of Credit',
    shortExplanation:
      'A reusable line of credit secured by your home. You can borrow, repay, and borrow again, up to a limit based on your home’s value and existing mortgage.',
    category: 'products',
    typicalBenchmark: 'Illustrative cap: 65% of the home on its own, and 80% when combined with the mortgage.',
  },
  {
    id: 'loc',
    term: 'LOC',
    fullName: 'Line of Credit',
    shortExplanation:
      'A credit limit you can draw from as needed and pay interest only on what you use. An unsecured line is not tied to your home.',
    category: 'products',
    typicalBenchmark: 'Illustrative unsecured payment used in this tool: 3% of the limit each month.',
  },
  {
    id: 'co_signer',
    term: 'Co-signer',
    fullName: 'Co-signer or guarantor',
    shortExplanation:
      'Someone who agrees to be responsible for the loan with you. Lenders count their income, and also their housing costs and other debts.',
    category: 'products',
  },
  {
    id: 'osfi',
    term: 'OSFI',
    fullName: 'Office of the Superintendent of Financial Institutions',
    shortExplanation:
      'The federal regulator that sets the mortgage stress-test rule used by banks. This tool copies that public rule as an illustration, not as a bank’s own policy.',
    category: 'lenders',
  },
  {
    id: 'prime',
    term: 'Prime',
    fullName: 'Prime rate',
    shortExplanation:
      'A benchmark interest rate banks publish. Variable-rate loans are often described as prime plus or minus a bit. This tool asks for the rate you were quoted, not today’s prime.',
    category: 'lenders',
  },
  {
    id: 'a_tier',
    term: 'A-Tier',
    fullName: 'Major banks and credit unions',
    shortExplanation:
      'The strictest, usually cheapest group: big banks and credit unions. They want stronger credit, documented income, and ratios inside tight limits.',
    category: 'lenders',
    typicalBenchmark: 'Illustrative guides: credit 680+, housing share 39%, total debt share 44%.',
  },
  {
    id: 'b_tier',
    term: 'B-Tier',
    fullName: 'Alternative lenders',
    shortExplanation:
      'Lenders who can be more flexible on credit or on how income is proven. The rate is often higher than a major bank.',
    category: 'lenders',
    typicalBenchmark: 'Illustrative guides: credit 580+, housing and total debt share 50%, loan size up to 80% of value.',
  },
  {
    id: 'c_tier',
    term: 'C-Tier',
    fullName: 'Private lenders',
    shortExplanation:
      'Shorter-term loans that lean more on how much equity is in the home than on a perfect credit file. Treat this as a bridge, not a forever mortgage.',
    category: 'lenders',
    typicalBenchmark: 'Illustrative guide: loan size around 75% of the home’s value.',
  },
  {
    id: 'cmhc',
    term: 'CMHC',
    fullName: 'Canada Mortgage and Housing Corporation',
    shortExplanation:
      'A federal insurer. If your down payment is under 20%, a lender often needs default insurance from CMHC, Sagen, or Canada Guaranty. The premium can be added to the mortgage.',
    category: 'costs_taxes',
    typicalBenchmark: 'Illustrative premiums rise as the loan gets larger relative to the home, up to 95% loan-to-value.',
  },
  {
    id: 'pst',
    term: 'PST',
    fullName: 'Provincial sales tax on mortgage insurance',
    shortExplanation:
      'Some provinces charge sales tax on the CMHC-style insurance premium. That tax is paid in cash on closing day. It is not added to the mortgage.',
    category: 'costs_taxes',
    typicalBenchmark: 'Illustrative rates in this tool include 8% in Ontario and 0% in several other provinces.',
  },
  {
    id: 'ltt',
    term: 'LTT',
    fullName: 'Land transfer tax',
    shortExplanation:
      'A provincial tax when you buy a home, based on the price. Toronto adds a second municipal land transfer tax. First-time buyers may get a rebate.',
    category: 'costs_taxes',
  },
  {
    id: 'apr',
    term: 'APR',
    fullName: 'Annual percentage rate',
    shortExplanation:
      'The interest rate plus certain loan fees, expressed as a yearly percentage, so loans are easier to compare. The rate you type here is the contract rate before that fuller APR.',
    category: 'costs_taxes',
  },
  {
    id: 'noa',
    term: 'NOA',
    fullName: 'Notice of Assessment',
    shortExplanation:
      'The summary the Canada Revenue Agency sends after you file your taxes. Line 15000 is the total income figure lenders often ask self-employed people to use.',
    category: 'documents',
  },
  {
    id: 't1',
    term: 'T1',
    fullName: 'T1 General tax return',
    shortExplanation:
      'Your full personal income-tax return. Self-employed borrowers are often asked for the last two years, not just the short notice.',
    category: 'documents',
  },
  {
    id: 't4',
    term: 'T4',
    fullName: 'T4 slip',
    shortExplanation:
      'The slip your employer issues showing wages for the year. Lenders usually want the last one or two years, matching your tax notice.',
    category: 'documents',
  },
  {
    id: 'loe',
    term: 'LOE',
    fullName: 'Letter of employment',
    shortExplanation:
      'A letter from your employer, usually dated within 30 days, confirming your job title, start date, pay, and that you are not on probation.',
    category: 'documents',
  },
  {
    id: 'fintrac',
    term: 'FINTRAC',
    fullName: 'Financial Transactions and Reports Analysis Centre of Canada',
    shortExplanation:
      'The federal agency that requires lenders to confirm who you are. In practice that means two pieces of valid Canadian identification, including photo ID.',
    category: 'documents',
  },
  {
    id: 'pad',
    term: 'PAD',
    fullName: 'Pre-authorized debit',
    shortExplanation:
      'Permission for the lender to take the payment from your bank account automatically. They usually want a void cheque or a direct-deposit form with it.',
    category: 'documents',
  },
  {
    id: 'ppsa',
    term: 'PPSA',
    fullName: 'Personal Property Security Act',
    shortExplanation:
      'The provincial registry where a car lender records its lien, so everyone can see the lender has a claim on that vehicle until the loan is paid.',
    category: 'documents',
  },
  {
    id: 'avm',
    term: 'AVM',
    fullName: 'Automated valuation model',
    shortExplanation:
      'A computer estimate of a home’s value. Some straightforward bank files accept it. Unusual, uninsured, or refinance files more often need a full appraisal.',
    category: 'documents',
  },
  {
    id: 'mls',
    term: 'MLS',
    fullName: 'Multiple Listing Service',
    shortExplanation:
      'The shared listing system real-estate agents use. Lenders may ask for the listing sheet along with the signed purchase agreement.',
    category: 'documents',
  },
  {
    id: 'equifax',
    term: 'Equifax',
    fullName: 'Equifax Canada',
    shortExplanation:
      'One of Canada’s two main credit bureaus. This app can read a report you paste or upload on this device. It does not pull your credit itself.',
    category: 'credit',
  },
  {
    id: 'transunion',
    term: 'TransUnion',
    fullName: 'TransUnion Canada',
    shortExplanation:
      'The other main Canadian credit bureau. A pasted or uploaded summary stays on this device. There is no live connection.',
    category: 'credit',
  },
  {
    id: 'stated_income',
    term: 'Stated Income',
    fullName: 'Stated or bank-statement income',
    shortExplanation:
      'Income you declare from deposits or your books when tax-return income is lower. Alternative lenders sometimes use it. Major banks usually will not.',
    category: 'credit',
  },
  {
    id: 'bfs',
    term: 'BFS',
    fullName: 'Bank-statement income',
    shortExplanation:
      'A way of estimating self-employed income from business bank deposits instead of the tax return alone. In this tool it is the stated-income figure for alternative lenders.',
    category: 'credit',
  },
  {
    id: 'cra',
    term: 'CRA',
    fullName: 'Canada Revenue Agency',
    shortExplanation:
      'The federal tax agency. Lenders look for your notices of assessment and that you do not owe tax arrears.',
    category: 'documents',
  },
  {
    id: 'pipeda',
    term: 'PIPEDA',
    fullName: 'Personal Information Protection and Electronic Documents Act',
    shortExplanation:
      'Canada’s federal private-sector privacy law. A live credit-bureau connection would need your consent and a proper purpose. This version does not connect.',
    category: 'credit',
  },
]

const BY_ID: Record<GlossaryTermId, GlossaryEntry> = Object.fromEntries(
  GLOSSARY.map((entry) => [entry.id, entry]),
) as Record<GlossaryTermId, GlossaryEntry>

export function getGlossaryEntry(id: GlossaryTermId): GlossaryEntry {
  return BY_ID[id]
}

/** Labels that do not contain the acronym itself, mapped to the terms they mean. */
const LABEL_TERMS: Record<string, readonly GlossaryTermId[]> = {
  'Letter of Employment': ['loe'],
  'Stress GDS / TDS': ['stress_test', 'gds', 'tds'],
  'Projected TDS': ['tds'],
  'A-tier max GDS': ['a_tier', 'gds'],
  'A-tier max TDS': ['a_tier', 'tds'],
  'B-tier max GDS': ['b_tier', 'gds'],
  'B-tier max TDS': ['b_tier', 'tds'],
  'C-tier max LTV': ['c_tier', 'ltv'],
  'Rental TDS debt add / month': ['tds'],
  'Portfolio TDS debt add': ['tds'],
  'TDS debt shortfall': ['tds'],
  'B-tier GDS / TDS': ['b_tier', 'gds', 'tds'],
  'Vehicle LTV': ['ltv'],
  'TDS qualifying payment': ['tds'],
  'Insured purchase LTV': ['ltv', 'cmhc'],
  'Uninsured purchase LTV': ['ltv'],
  'Refinance LTV': ['ltv'],
  'HELOC standalone LTV': ['heloc', 'ltv'],
  'Combined mortgage + HELOC LTV': ['heloc', 'ltv'],
  'Combined secured LTV': ['ltv'],
  'Combined LTV': ['ltv'],
  'Property Appraisal': ['avm'],
  'Purchase & Sale Agreement': ['mls'],
  "2 Most Recent Years' Full T1 Generals & Notices of Assessment": ['t1', 'noa'],
  'Government-Issued Photo ID (FINTRAC)': ['fintrac'],
  'Payment-to-income': ['pti'],
  'Income verification': ['noa', 'stated_income'],
}

export function glossaryIdsForLabel(label: string): GlossaryTermId[] {
  const mapped = LABEL_TERMS[label]
  if (mapped) {
    return [...mapped]
  }
  const hits: GlossaryTermId[] = []
  const haystack = ` ${label} `
  const ordered = [...GLOSSARY].sort((a, b) => b.term.length - a.term.length)
  for (const entry of ordered) {
    const pattern = new RegExp(`(?:^|[^A-Za-z0-9])${escapeRegExp(entry.term)}(?:[^A-Za-z0-9]|$)`, 'i')
    if (pattern.test(haystack)) {
      hits.push(entry.id)
    }
  }
  return hits
}

export function filterGlossaryTerms(query: string, category: GlossaryCategory | 'all' = 'all'): GlossaryEntry[] {
  const needle = query.trim().toLowerCase()
  return GLOSSARY.filter((entry) => {
    if (category !== 'all' && entry.category !== category) {
      return false
    }
    if (!needle) {
      return true
    }
    const benchmark = entry.typicalBenchmark?.toLowerCase() ?? ''
    return (
      entry.term.toLowerCase().includes(needle) ||
      entry.fullName.toLowerCase().includes(needle) ||
      entry.shortExplanation.toLowerCase().includes(needle) ||
      benchmark.includes(needle)
    )
  })
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
