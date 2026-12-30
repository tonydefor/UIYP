import { useMemo, useState } from 'react'
import {
  SAMPLE_BANK_DATASETS,
  SAMPLE_DATA_LABEL,
  annualizeImportedIncome,
  applySelectedImportItems,
  summarizeBankCsv,
} from '../lib/underwriting/bankImport'
import {
  CREDIT_SAMPLE_DATA_LABEL,
  SAMPLE_CREDIT_REPORTS,
  applyCreditReportToProfile,
  parseCreditReportInput,
} from '../lib/underwriting/creditReport'
import { formatCadExact, formatPercent } from '../lib/underwriting/format'
import {
  CREDIT_BUREAU_ADAPTERS,
  CREDIT_BUREAU_NOT_CONNECTED_LABEL,
  liveBankIntegrationBoundary,
  publicCanadianBenchmarkProvider,
} from '../lib/underwriting/providers'
import type { CreditApplyTarget } from '../lib/underwriting/creditReport'
import type { DetectedRecurringItem } from '../lib/underwriting/bankImport'
import type { CriteriaOverrides, LenderCriteriaProvider } from '../lib/underwriting/providers'
import type { UnderwritingInput } from '../lib/underwriting/types'
import { extractCreditFile } from '../lib/creditFileExtract'
import { NumberField } from './fields'
import { TermCluster, TermLabel } from './TermTooltip'

type DataSourcesPanelProps = {
  input: UnderwritingInput
  overrides: CriteriaOverrides
  provider: LenderCriteriaProvider
  onOverridesChange: (overrides: CriteriaOverrides) => void
  onApplyImport: (next: UnderwritingInput) => void
}

type PolicyField = {
  key: keyof CriteriaOverrides
  label: string
  suffix: string
  fallback: number
}

function policyFields(product: UnderwritingInput['product']['product']): PolicyField[] {
  const aTier = publicCanadianBenchmarkProvider.getTierPolicy(product, 'A')
  const bTier = publicCanadianBenchmarkProvider.getTierPolicy(product, 'B')
  const cTier = publicCanadianBenchmarkProvider.getTierPolicy(product, 'C')
  const fields: PolicyField[] = [
    { key: 'aMinCreditScore', label: 'A-tier min credit', suffix: '', fallback: aTier.minCreditScore },
  ]
  if (aTier.maxGdsPct !== undefined) {
    fields.push({ key: 'aMaxGdsPct', label: 'A-tier max GDS', suffix: '%', fallback: aTier.maxGdsPct })
  }
  fields.push(
    { key: 'aMaxTdsPct', label: 'A-tier max TDS', suffix: '%', fallback: aTier.maxTdsPct },
    { key: 'bMinCreditScore', label: 'B-tier min credit', suffix: '', fallback: bTier.minCreditScore },
  )
  if (bTier.maxGdsPct !== undefined) {
    fields.push({ key: 'bMaxGdsPct', label: 'B-tier max GDS', suffix: '%', fallback: bTier.maxGdsPct })
  }
  fields.push(
    { key: 'bMaxTdsPct', label: 'B-tier max TDS', suffix: '%', fallback: bTier.maxTdsPct },
    { key: 'cMaxLtvPct', label: 'C-tier max LTV', suffix: '%', fallback: cTier.maxLtvPct ?? 75 },
  )
  return fields
}

export function DataSourcesPanel({
  input,
  overrides,
  provider,
  onOverridesChange,
  onApplyImport,
}: DataSourcesPanelProps) {
  const [tab, setTab] = useState<'policy' | 'import' | 'credit'>('policy')
  const [creditText, setCreditText] = useState('')
  const [creditLabel, setCreditLabel] = useState<string | null>(null)
  const [creditScoreMeta, setCreditScoreMeta] = useState<{ score?: number; confidence?: number }>({})
  const [selectedTradelineIds, setSelectedTradelineIds] = useState<string[]>([])
  const [creditTarget, setCreditTarget] = useState<CreditApplyTarget>('borrower')
  const creditReport = useMemo(
    () => (creditText.trim() ? parseCreditReportInput(creditText, creditScoreMeta.score, creditScoreMeta.confidence) : null),
    [creditText, creditScoreMeta],
  )
  const [csvText, setCsvText] = useState('')
  const [summaryLabel, setSummaryLabel] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [grossUpNetPayroll, setGrossUpNetPayroll] = useState(false)
  const summary = useMemo(() => (csvText.trim() ? summarizeBankCsv(csvText) : null), [csvText])
  const fields = policyFields(input.product.product)

  function loadCsv(text: string, label: string) {
    const nextSummary = summarizeBankCsv(text)
    setCsvText(text)
    setSummaryLabel(label)
    setSelectedIds(nextSummary.recurringItems.filter((item) => item.selectedByDefault).map((item) => item.id))
  }

  function toggleItem(id: string) {
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  function applySelected() {
    if (!summary) {
      return
    }
    const selected = summary.recurringItems.filter((item) => selectedIds.includes(item.id))
    onApplyImport(applySelectedImportItems(input, selected, { grossUpNetPayroll }))
  }

  function loadCreditReport(text: string, label: string, confirmedScore?: number, scoreConfidence?: number) {
    const parsed = parseCreditReportInput(text, confirmedScore, scoreConfidence)
    setCreditText(text)
    setCreditScoreMeta({ score: confirmedScore, confidence: scoreConfidence })
    setCreditLabel(label)
    setSelectedTradelineIds(parsed.tradelines.filter((item) => item.selectedByDefault).map((item) => item.id))
  }

  function toggleTradeline(id: string) {
    setSelectedTradelineIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function applyCreditReport() {
    if (!creditReport) {
      return
    }
    onApplyImport(applyCreditReportToProfile(input, creditReport, selectedTradelineIds, creditTarget))
  }

  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="font-serif text-lg">Import statements or customize rules</h2>
      <p className="mt-1 text-sm text-muted">
        Bring in a bank spreadsheet or a credit-report file from this device, or adjust the guideline numbers. Nothing is sent to a bank.
      </p>
      <TermCluster ids={['equifax', 'transunion', 'pipeda', 'a_tier', 'b_tier', 'c_tier', 'gds', 'tds', 'ltv']} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={`rounded-full px-3 py-2 text-sm ${tab === 'policy' ? 'bg-forest text-white' : 'border border-line bg-white'}`}
          onClick={() => setTab('policy')}
        >
          Customize the rules
        </button>
        <button
          type="button"
          className={`rounded-full px-3 py-2 text-sm ${tab === 'import' ? 'bg-forest text-white' : 'border border-line bg-white'}`}
          onClick={() => setTab('import')}
        >
          Bank statement file
        </button>
        <button
          type="button"
          className={`rounded-full px-3 py-2 text-sm ${tab === 'credit' ? 'bg-forest text-white' : 'border border-line bg-white'}`}
          onClick={() => setTab('credit')}
        >
          Credit report file
        </button>
      </div>

      {tab === 'credit' ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {CREDIT_BUREAU_ADAPTERS.map((adapter) => (
              <span key={adapter.id} className="rounded-full border border-line bg-paper px-3 py-1 text-xs text-muted">
                {adapter.name}: {CREDIT_BUREAU_NOT_CONNECTED_LABEL}
              </span>
            ))}
          </div>
          <p className="text-sm text-muted">{CREDIT_BUREAU_ADAPTERS[0].requirementsSummary}</p>
          <p className="text-sm text-muted">
            {CREDIT_SAMPLE_DATA_LABEL}. Parsing stays in this browser. No SIN, credit pull, or bureau network call is
            used.
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_CREDIT_REPORTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="rounded-md border border-line bg-white px-3 py-2 text-left text-sm"
                onClick={() => loadCreditReport(sample.rawText, sample.name)}
              >
                {sample.name}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Upload .json or .txt</span>
            <input
              type="file"
              accept=".json,.txt,.pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,application/json,text/plain,application/pdf,image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) {
                  return
                }
                void extractCreditFile(file).then((extracted) => {
                  if (extracted.error) {
                    loadCreditReport('', file.name)
                    return
                  }
                  loadCreditReport(extracted.text, file.name, extracted.confirmedScore, extracted.scoreConfidence)
                })
              }}
            />
          </label>
          <label className="block text-sm" htmlFor="credit-report-paste">
            <span className="mb-1 block font-medium">Paste report JSON/text</span>
            <textarea
              id="credit-report-paste"
              className="min-h-28 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
              value={creditText}
              onChange={(event) => setCreditText(event.target.value)}
              placeholder="Paste a local Equifax Canada or TransUnion Canada summary"
            />
          </label>
          <button
            type="button"
            className="rounded-md border border-line bg-white px-3 py-2 text-sm"
            onClick={() => loadCreditReport(creditText, 'Pasted credit report')}
          >
            Analyze pasted report
          </button>

          {creditReport ? (
            <div className="space-y-3">
              <p className="text-sm font-medium">{creditLabel ?? 'Credit report preview'}</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted">Bureau</dt>
                  <dd>{creditReport.bureau === 'equifax_ca' ? 'Equifax Canada' : 'TransUnion Canada'}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted">Credit score</dt>
                  <dd className="tabular">{creditReport.creditScore || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted">Revolving utilization</dt>
                  <dd className="tabular">{formatPercent(creditReport.revolvingUtilizationPct)}</dd>
                </div>
              </dl>
              {creditReport.derogatoryFlags.length > 0 ? (
                <div className="rounded-md border border-amber/30 bg-amber-soft px-3 py-2 text-sm text-amber">
                  {creditReport.derogatoryFlags.map((flag) => (
                    <p key={flag}>{flag}</p>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted">No derogatory flags detected.</p>
              )}
              {creditReport.warnings.map((warning) => (
                <p key={warning} className="text-sm text-amber">
                  {warning}
                </p>
              ))}
              <p className="text-sm text-muted">
                Mortgage tradelines stay unchecked because the subject-property housing cost is calculated separately.
                Revolving payments marked estimated use the illustrative 3% of balance benchmark.
              </p>
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="text-xs uppercase tracking-wide text-muted">
                      <th className="px-3 py-2">Use</th>
                      <th className="px-3 py-2">Tradeline</th>
                      <th className="px-3 py-2">Balance</th>
                      <th className="px-3 py-2">Monthly payment</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {creditReport.tradelines.map((item) => (
                      <tr key={item.id} className="border-t border-line">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selectedTradelineIds.includes(item.id)}
                            onChange={() => toggleTradeline(item.id)}
                            aria-label={`Select ${item.lender}`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium">{item.lender}</p>
                          <p className="text-xs text-muted">{item.type.replaceAll('_', ' ')}</p>
                        </td>
                        <td className="tabular px-3 py-2">{item.balance === null ? 'Not found' : formatCadExact(item.balance)}</td>
                        <td className="tabular px-3 py-2">
                          {item.monthlyPayment === null ? 'Not found' : formatCadExact(item.monthlyPayment)}
                          {item.paymentEstimated ? ' · estimated 3%' : ''}
                        </td>
                        <td className="px-3 py-2">{item.status.replaceAll('_', ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="block text-sm" htmlFor="credit-apply-target">
                <span className="mb-1 block font-medium">Apply to</span>
                <select
                  id="credit-apply-target"
                  className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest sm:w-64"
                  value={creditTarget}
                  onChange={(event) => setCreditTarget(event.target.value as CreditApplyTarget)}
                >
                  <option value="borrower">Primary Borrower</option>
                  <option value="co_signer">Co-signer</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-md bg-forest px-3 py-2 text-sm text-white"
                  onClick={applyCreditReport}
                >
                  Apply selected to profile
                </button>
                <button
                  type="button"
                  className="rounded-md border border-line bg-white px-3 py-2 text-sm"
                  onClick={() => {
                    setCreditText('')
                    setCreditLabel(null)
                    setSelectedTradelineIds([])
                    setCreditTarget('borrower')
                  }}
                >
                  Clear
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : tab === 'policy' ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">Active provider: {provider.name}</p>
              <p className="text-sm text-muted">{provider.disclaimer}</p>
            </div>
            <span className="rounded-full border border-line bg-paper px-3 py-1 text-xs text-muted">
              Live Bank Feeds: {liveBankIntegrationBoundary.status.label}
            </span>
          </div>
          <p className="text-sm text-muted">{liveBankIntegrationBoundary.status.detail}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((field) => (
              <NumberField
                key={field.key}
                id={`policy-${field.key}`}
                label={<TermLabel label={field.label} />}
                suffix={field.suffix || undefined}
                step={field.suffix === '%' ? 0.5 : 1}
                value={overrides[field.key] ?? field.fallback}
                onChange={(value) => onOverridesChange({ ...overrides, [field.key]: value })}
              />
            ))}
          </div>
          <button
            type="button"
            className="text-sm text-forest"
            onClick={() => onOverridesChange({})}
          >
            Reset to Public Benchmarks
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-muted">
            {SAMPLE_DATA_LABEL}. Parsing stays in this browser. No bank login, credential, or live feed is used.
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_BANK_DATASETS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="rounded-md border border-line bg-white px-3 py-2 text-left text-sm"
                onClick={() => loadCsv(sample.csv, sample.name)}
              >
                {sample.name}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Upload .csv file</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) {
                  return
                }
                void file.text().then((text) => loadCsv(text, file.name))
              }}
            />
          </label>
          <label className="block text-sm" htmlFor="bank-csv-paste">
            <span className="mb-1 block font-medium">Paste CSV</span>
            <textarea
              id="bank-csv-paste"
              className="min-h-28 w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
              value={csvText}
              onChange={(event) => setCsvText(event.target.value)}
              placeholder="date,description,amount"
            />
          </label>
          <button
            type="button"
            className="rounded-md border border-line bg-white px-3 py-2 text-sm"
            onClick={() => loadCsv(csvText, 'Pasted CSV')}
          >
            Analyze pasted CSV
          </button>

          {summary ? (
            <div className="space-y-3">
              <p className="text-sm">
                {summaryLabel ?? 'CSV preview'} · {summary.totalRows} rows · {summary.skippedRows} skipped ·{' '}
                {summary.monthsCovered} month{summary.monthsCovered === 1 ? '' : 's'} covered
              </p>
              {summary.warnings.map((warning) => (
                <p key={warning} className="text-sm text-amber">
                  {warning}
                </p>
              ))}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={grossUpNetPayroll}
                  onChange={(event) => setGrossUpNetPayroll(event.target.checked)}
                />
                <span>
                  Gross up net payroll deposits by an illustrative 30% tax factor. Bank payroll deposits are net after
                  tax. Leave this off to use a direct net-to-annual estimate.
                </span>
              </label>
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="text-xs uppercase tracking-wide text-muted">
                      <th className="px-3 py-2">Use</th>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2">Monthly average</th>
                      <th className="px-3 py-2">Annualized / TDS impact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.recurringItems.map((item: DetectedRecurringItem) => (
                      <tr key={item.id} className="border-t border-line">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(item.id)}
                            onChange={() => toggleItem(item.id)}
                            aria-label={`Select ${item.label}`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium">{item.label}</p>
                          <p className="text-xs text-muted">
                            {item.category.replaceAll('_', ' ')} · {item.occurrences} occurrences
                          </p>
                        </td>
                        <td className="tabular px-3 py-2">{formatCadExact(item.monthlyAverage)}</td>
                        <td className="tabular px-3 py-2">
                          {item.isIncome
                            ? `${formatCadExact(annualizeImportedIncome(item.monthlyAverage, grossUpNetPayroll))} / yr`
                            : `${formatCadExact(item.monthlyAverage)} / mo debt`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-md bg-forest px-3 py-2 text-sm text-white"
                  onClick={applySelected}
                >
                  Apply selected to profile
                </button>
                <button
                  type="button"
                  className="rounded-md border border-line bg-white px-3 py-2 text-sm"
                  onClick={() => {
                    setCsvText('')
                    setSummaryLabel(null)
                    setSelectedIds([])
                    setGrossUpNetPayroll(false)
                  }}
                >
                  Clear
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}
