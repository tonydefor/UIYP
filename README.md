# Ratio — Your Underwriter in Your Pocket

Canadian mortgage, HELOC, and line-of-credit pre-qualification tool.

All criteria are illustrative public Canadian benchmark guidelines, not guaranteed lender approvals, and not legal, tax, or licensed mortgage-broker advice. No credit pull or live bank connection occurs.

## Scripts

```bash
npm install
npm test
npm run typecheck
npm run build
npm run dev
```

## Domain

Underwriting math lives in `src/lib/underwriting/` as pure TypeScript functions. The React UI recalculates from those functions as inputs change.

Illustrative rules include OSFI B-20 stress testing, Canadian semi-annual compounding, CMHC purchase premiums, GDS/TDS with 50% condo-fee inclusion, HELOC 65%/80% LTV caps, the unsecured 3% payment rule, and A/B/C lender-tier scoring.
