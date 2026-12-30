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

## Cloudflare Worker

The Worker is named `uiyp` and serves the production files in `dist/`. It has no server code and no bindings.

Workers Builds should use:

1. Build command: `npm run build`
2. Deploy command: `npx wrangler deploy`

Use Node 22.19.0 or newer. `.nvmrc` pins Node 22.23.4 for Workers Builds, which is new enough for Wrangler 4.177.0. Wrangler 4.177.0 is pinned in `package.json`. Workers Builds installs dependencies from `package-lock.json` before the build command.

To check a deploy without publishing:

```bash
npm ci
npm run build
npx wrangler deploy --dry-run
```

To serve the built files locally:

```bash
npm run build
npx wrangler dev
```

## Domain

Underwriting math lives in `src/lib/underwriting/` as pure TypeScript functions. The React UI recalculates from those functions as inputs change.

Illustrative rules include OSFI B-20 stress testing, Canadian semi-annual compounding, CMHC purchase premiums, GDS/TDS with 50% condo-fee inclusion, HELOC 65%/80% LTV caps, the unsecured 3% payment rule, and A/B/C lender-tier scoring.
