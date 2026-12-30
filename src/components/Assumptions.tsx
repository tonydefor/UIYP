import { TermCluster } from './TermTooltip'

export function Assumptions() {
  return (
    <details className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <summary className="cursor-pointer font-serif text-lg">See the underwriting math</summary>
      <TermCluster ids={['gds', 'tds', 'ltv', 'pti', 'osfi', 'stress_test', 'cmhc', 'pst', 'ltt', 'heloc', 'noa', 'equifax', 'transunion', 'pipeda', 'a_tier', 'b_tier', 'c_tier']} />
      <div className="mt-4 space-y-3 text-sm leading-6 text-muted">
        <p>
          Every figure in this tool is an illustrative public Canadian benchmark. It is not a lender policy, approval, or
          substitute for licensed advice.
        </p>
        <p>
          Lender criteria come from a pluggable LenderCriteriaProvider. The default provider encodes illustrative public
          Canadian guidelines. Custom policy overrides can replace selected A/B/C thresholds locally. Live bank feeds are
          not connected. Bank-statement CSV import is local only and does not open a bank connection. Credit reports are
          parsed locally from pasted or uploaded Equifax Canada and TransUnion Canada summaries. If a revolving tradeline
          omits a monthly payment, the illustrative fallback is 3% of the balance. CreditBureauAdapter marks Equifax
          Canada and TransUnion Canada as not connected until bureau onboarding, permissible purpose, borrower consent,
          and a PIPEDA backend exist.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Salaried gross monthly income = (primary + co-borrower + enabled co-signer gross annual income) / 12, plus any rental income add. A co-signer also adds their own monthly housing cost and non-housing debts to TDS on every product. GDS for a mortgage or HELOC still uses the subject-property housing cost divided by combined qualifying income. Vehicle payment-to-income uses combined qualifying income when a co-signer is enabled. Effective credit is the higher of the primary and co-signer scores. For an A-tier mortgage or HELOC, a co-signer score of 680 or higher does not silently clear a primary score below 650; that file stays borderline.
          </li>
          <li>
            Self-employed A-tier base income uses the declining-income rule: if the latest NOA year is lower than the
            prior year, use the latest year; otherwise use the 2-year average. Eligible illustrative add-backs are CCA,
            business-use-of-home, and an optional 15% sole-prop gross-up on that base.
          </li>
          <li>
            Self-employed B-tier qualifying income = max(A-tier verified income, stated or bank-statement income) when
            stated income is greater than zero. A-tier still scores strictly on verified NOA income, which is why the two
            tiers can diverge.
          </li>
          <li>
            Rental carrying cost = mortgage payment + property tax + heating + 50% of condo fees. The 50% add-back method
            adds 50% of gross rent to monthly qualifying income and 100% of carrying cost to TDS debts. The 80% rental
            offset method uses net = (gross rent × 80%) − carrying cost; a surplus is added to income and a shortfall is
            added to TDS debts.
          </li>
          <li>
            OSFI B-20 qualifying rate = max(5.25%, contract rate + 2.00%). Both the contract rate and qualifying rate are
            shown.
          </li>
          <li>
            Canadian fixed-rate monthly rate = (1 + annual rate / 2) ^ (1/6) − 1. Payments use standard amortization on
            that monthly rate.
          </li>
          <li>
            The mortgage amortization matrix compares 3-year fixed, 5-year fixed, and 5-year variable terms on 25-year and
            30-year amortizations. Default illustrative spreads are 5-year fixed = current contract rate, 3-year fixed =
            contract rate + 0.15%, and 5-year variable = contract rate + 0.35%. Fixed rows use semi-annual compounding.
            Variable rows use monthly compounding at annual rate / 12. These are editable illustrations, not live quotes.
          </li>
          <li>
            An insured purchase above 80% LTV adds the standard CMHC premium to principal. A 30-year insured row also adds
            an illustrative +0.20% CMHC premium surcharge used here as the public first-time buyer / new-build benchmark.
            The surcharge is not applied at or below 80% LTV or on a refinance.
          </li>
          <li>
            Renewal shock re-amortizes the balance remaining after the selected term over the leftover amortization
            (amortization years minus term years). Rate shifts of −1% to +3%, and any custom renewal rate, are floored at
            0.50%. Projected TDS uses that renewal payment with the current income, housing costs, and debts.
          </li>
          <li>
            Minimum down payment: 5% of the first $500,000, plus 10% of the portion from $500,000 to $1,500,000; 20% when
            the purchase price is $1,500,000 or more.
          </li>
          <li>
            CMHC purchase premiums: 2.80% for 80.01–85% LTV, 3.10% for 85.01–90%, 4.00% for 90.01–95%. The premium is
            added to principal when LTV is above 80%. Refinance is treated as conventional and capped at 80% LTV.
          </li>
          <li>
            Housing costs for GDS = qualifying mortgage payment + qualifying HELOC or secured-line payment where relevant
            + property tax + heating + 50% of condo fees.
          </li>
          <li>
            GDS = housing costs / gross monthly income. TDS = (housing costs + other monthly debts) / gross monthly
            income. Unsecured line-of-credit 3% payments are added to the TDS debt load.
          </li>
          <li>
            HELOC room = max(0, min(property value × 65%, property value × 80% − existing mortgage balance)). HELOC
            qualifying payment is an illustrative 25-year amortization of the requested limit at the OSFI rate.
          </li>
          <li>
            Unsecured lines of credit use a 3% of requested limit monthly payment in TDS. Secured lines use the
            stress-tested 25-year amortization payment.
          </li>
          <li>
            A-tier: credit ≥ 680 (warn 650–679), GDS ≤ 39%, TDS ≤ 44%, LTV ≤ 95% insured purchase / ≤ 80% uninsured or
            refinance / HELOC ≤ 65% and combined ≤ 80%. Self-employed A-tier files are scored on verified NOA income.
          </li>
          <li>
            B-tier: credit ≥ 580 (warn 550–579), GDS ≤ 50%, TDS ≤ 50%, LTV ≤ 80%. Alternative income verification is
            allowed, usually with a higher rate and fees.
          </li>
          <li>
            C-tier: equity-driven private lending, LTV ≤ 75% (warn 75.01–80%). Unsecured lines are marked not applicable
            because private C-tier lenders are typically equity-secured.
          </li>
          <li>
            Max borrowing power inverts the Canadian payment formula at the OSFI qualifying rate, then takes the lowest of
            the income-supported amount, the tier LTV or equity cap, and, for purchases, the current down payment under
            the minimum down payment schedule. Purchase estimates hold the entered tax, heating, and condo fees constant.
          </li>
          <li>
            What-if levers solve the smallest debt paydown, extra down payment, income increase, or credit-score gain that
            would clear the next better tier. Self-employed income increases raise the latest NOA year and any stated
            B-tier income. Extra down payment also updates cash to close, including CMHC PST if LTV falls to 80% or below.
          </li>
          <li>
            Ontario land transfer tax: 0.5% to $55,000, 1.0% to $250,000, 1.5% to $400,000, 2.0% to $2,000,000, and 2.5%
            above $2,000,000. First-time buyers may receive up to $4,000. Toronto adds municipal LTT on the same lower
            brackets, then 2.5% to $3,000,000, 3.5% to $4,000,000, 4.5% to $5,000,000, 5.5% to $10,000,000, 6.5% to
            $20,000,000, and 7.5% above $20,000,000, with a first-time buyer rebate of up to $4,475.
          </li>
          <li>
            BC property transfer tax: 1% to $200,000, 2% to $2,000,000, 3% to $3,000,000, and 5% above $3,000,000.
            First-time buyers can be exempt on the first $500,000, up to $8,000, when the price is $835,000 or less, with a
            linear phase-out from $835,000 to $860,000.
          </li>
          <li>
            Quebec welcome tax uses the illustrative standard brackets 0.5% to $58,900, 1.0% to $294,600, and 1.5% above
            $294,600. Montreal has higher municipal tiers. Alberta uses Land Titles fees instead of a percentage tax.
            Manitoba, Saskatchewan, Nova Scotia, New Brunswick, Newfoundland and Labrador, and PEI use the provincial
            schedules documented in the closing-cost note.
          </li>
          <li>
            CMHC PST is cash due at closing and is never added to mortgage principal: Ontario 8%, Quebec 9%, Saskatchewan
            6%, Manitoba 7%, and 0% in the other listed provinces. PST falls to $0 when LTV is 80% or below because no
            CMHC premium applies.
          </li>
          <li>
            Default closing-fee estimates are $1,800 legal and title plus $900 appraisal and inspection on a purchase, and
            $1,500 legal, discharge, and appraisal on a refinance or HELOC. Cash to close is down payment plus closing
            costs on a purchase. The 1.5% lender closing-cost buffer is a liquid-funds reference, not an extra charge.
            Personal loans, student lines of credit, and vehicle loans have no real-estate closing costs.
          </li>
          <li>
            Unsecured personal loans, student lines, and vehicle loans use monthly compounding: monthly rate = annual rate
            / 12, and payment = P × r / (1 − (1 + r)^−n). The inverse formula solves the principal supported by a monthly
            payment. These payments flow into TDS. Housing cost for these products is the entered rent or occupancy
            payment.
          </li>
          <li>
            Unsecured personal loan caps are illustrative: A-tier $75,000 with TDS ≤ 44% and credit ≥ 680, B-tier $50,000
            with TDS ≤ 50% and credit ≥ 580, and C-tier $20,000 with TDS ≤ 55% and credit ≥ 500. B-tier and C-tier usually
            carry a higher rate.
          </li>
          <li>
            Student LOC in-school interest-only payment = limit × annual rate / 12, shown as cash flow only. TDS uses 3% of
            the limit. Program caps are undergraduate $60,000, graduate $100,000, and professional $250,000. A co-signer
            adds income and uses the higher of borrower or co-signer credit. Undergraduate files with standalone income
            below $40,000 and no co-signer are flagged. C-tier is not applicable.
          </li>
          <li>
            Vehicle loan amount = price − down payment or trade-in. Payment-to-income = vehicle payment / gross monthly
            income. A-tier benchmarks are PTI ≤ 15%, LTV ≤ 110%, and age ≤ 7 years. B-tier uses 20%, 125%, and 10 years.
            C-tier uses 25%, 130%, and 12 years, with TDS ≤ 55%.
          </li>
        </ul>
      </div>
    </details>
  )
}
