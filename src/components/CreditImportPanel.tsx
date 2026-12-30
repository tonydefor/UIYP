import { useMemo, useState } from 'react'
import { extractCreditFile } from '../lib/creditFileExtract'
import {
  SAMPLE_CREDIT_REPORTS,
  applyCreditReportToProfile,
  markLowConfidence,
  parseCreditReportInput,
  parseRatingCode,
  ratingCodeMeaning,
  redactSin,
} from '../lib/underwriting/creditReport'
import type { CreditApplyTarget, CreditTradeline, ParsedCreditReport } from '../lib/underwriting/creditReport'
import { formatCadExact, formatPercent } from '../lib/underwriting/format'
import type { UnderwritingInput } from '../lib/underwriting/types'

type CreditImportPanelProps = {
  input: UnderwritingInput
  onApply: (next: UnderwritingInput) => void
  compact?: boolean
}

function utilization(item: CreditTradeline): string {
  const limit = item.creditLimit ?? item.highCredit
  if (limit === null || limit === undefined || limit <= 0) {
    return 'Not found'
  }
  return formatPercent((item.balance / limit) * 100)
}

function isDelinquent(item: CreditTradeline): boolean {
  return (
    (item.pastDueAmount ?? 0) > 0 ||
    (item.late30Count ?? 0) > 0 ||
    (item.late60Count ?? 0) > 0 ||
    (item.late90Count ?? 0) > 0 ||
    item.status === 'collection' ||
    item.status === 'late_30' ||
    item.status === 'late_60' ||
    item.status === 'late_90_plus' ||
    (item.ratingCode.rating ?? 0) >= 2
  )
}

function numberOrBlank(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function parseRatingFromInput(value: string) {
  return value.trim() ? parseRatingCode(value) : { raw: null, prefix: null, rating: null }
}

export function CreditImportPanel({ input, onApply, compact = false }: CreditImportPanelProps) {
  const [report, setReport] = useState<ParsedCreditReport | null>(null)
  const [preview, setPreview] = useState('')
  const [label, setLabel] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [target, setTarget] = useState<CreditApplyTarget>('borrower')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedDebt = useMemo(() => {
    if (!report) return 0
    return report.tradelines
      .filter((item) => selectedIds.includes(item.id) && item.type !== 'mortgage')
      .reduce((sum, item) => sum + item.monthlyPayment, 0)
  }, [report, selectedIds])

  function loadText(text: string, nextLabel: string, usedOcr: boolean) {
    const redacted = redactSin(text)
    const parsed = parseCreditReportInput(redacted.text)
    const next = usedOcr ? markLowConfidence(parsed, redacted.text) : parsed
    setReport(next)
    setPreview(redacted.text)
    setLabel(nextLabel)
    setSelectedIds(next.tradelines.filter((item) => item.selectedByDefault).map((item) => item.id))
    setError(null)
    setStatus(null)
  }

  async function onFile(file: File) {
    setBusy(true)
    setError(null)
    setStatus('Reading the file in this browser…')
    const extracted = await extractCreditFile(file)
    setBusy(false)
    if (extracted.error) {
      setReport(null)
      setPreview('')
      setStatus(null)
      setError(extracted.error)
      return
    }
    loadText(extracted.text, file.name, extracted.usedOcr)
    setStatus(extracted.warnings[0] ?? 'Review the accounts before applying them.')
  }

  function updateTradeline(id: string, patch: Partial<CreditTradeline>) {
    setReport((current) => {
      if (!current) return current
      return {
        ...current,
        tradelines: current.tradelines.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      }
    })
  }

  return (
    <section className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5" data-testid="credit-import">
      <h3 className="text-xl font-bold tracking-tight text-blue-950">Import your credit report</h3>
      <p className="mt-2 text-sm text-slate-600">
        PDF, Word, photo, JSON, or text. The file stays in this browser.
      </p>
      {!compact ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {SAMPLE_CREDIT_REPORTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="rounded-full border border-blue-100 bg-white px-3 py-1.5 text-sm text-blue-800"
              onClick={() => loadText(sample.rawText, sample.name, false)}
            >
              {sample.name}
            </button>
          ))}
        </div>
      ) : null}
      <label
        className="mt-4 flex cursor-pointer flex-col items-center rounded-2xl border border-dashed border-blue-300 bg-blue-50/60 px-4 py-6 text-center"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          const file = event.dataTransfer.files[0]
          if (file) void onFile(file)
        }}
      >
        <span className="text-base font-semibold text-blue-950">Drop a credit file here</span>
        <span className="mt-1 text-sm text-slate-600">PDF, Word, photo, JSON, or text. It stays in this browser.</span>
        <input
          className="mt-3 block w-full max-w-xs text-sm"
          type="file"
          accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.heic,.json,.txt,application/pdf,image/*"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void onFile(file)
          }}
        />
      </label>
      {busy ? <p className="mt-3 text-sm font-medium text-blue-800">Reading the file in this browser…</p> : null}
      {status ? <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-950">{status}</p> : null}
      {error ? <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900">{error}</p> : null}

      {report ? (
        <div className="mt-4 space-y-3" data-testid="credit-import-review">
          <p className="text-sm font-medium text-blue-950">{label ?? 'Credit report review'}</p>
          <p className="text-sm text-slate-600">
            Score {report.creditScore || 'unknown'} · selected monthly debts {formatCadExact(selectedDebt)}
          </p>
          {report.warnings.map((warning) => (
            <p key={warning} className="text-sm text-blue-900">
              {warning}
            </p>
          ))}
          <div className="space-y-3">
            {report.tradelines.map((item) => (
              <article key={item.id} className="rounded-2xl border border-blue-100 p-4" data-testid="credit-account-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm font-semibold text-blue-950">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      aria-label={`Include ${item.lender}`}
                      onChange={() =>
                        setSelectedIds((current) =>
                          current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id],
                        )
                      }
                    />
                    <input
                      className="rounded-md border border-blue-100 px-2 py-1"
                      value={item.lender}
                      aria-label={`Creditor ${item.lender}`}
                      onChange={(event) => updateTradeline(item.id, { lender: event.target.value })}
                    />
                  </label>
                  {isDelinquent(item) ? (
                    <p className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-sm font-medium text-rose-900">
                      <span aria-hidden="true">!</span> Late or past due
                    </p>
                  ) : (
                    <p className="text-sm text-slate-600">No late payment found</p>
                  )}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="text-sm">
                    Credit limit
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      type="number"
                      value={numberOrBlank(item.creditLimit ?? item.highCredit)}
                      placeholder="Not found"
                      aria-label={`Limit for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, {
                          creditLimit: event.target.value === '' ? undefined : Number(event.target.value),
                          highCredit: event.target.value === '' ? null : Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    Balance
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      type="number"
                      value={item.balance}
                      aria-label={`Balance for ${item.lender}`}
                      onChange={(event) => updateTradeline(item.id, { balance: Number(event.target.value) })}
                    />
                  </label>
                  <p className="text-sm">
                    Utilization
                    <span className="mt-1 block font-medium text-blue-950">{utilization(item)}</span>
                  </p>
                  <label className="text-sm">
                    Monthly payment
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      type="number"
                      value={item.monthlyPayment}
                      aria-label={`Payment for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { monthlyPayment: Number(event.target.value), paymentEstimated: false })
                      }
                    />
                    {item.paymentEstimated ? <span className="text-xs text-slate-500">Estimated at 3% of the balance</span> : null}
                  </label>
                  <label className="text-sm">
                    Past due
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      type="number"
                      value={numberOrBlank(item.pastDueAmount)}
                      placeholder="Not found"
                      aria-label={`Past due for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { pastDueAmount: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    30 days late
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      type="number"
                      value={numberOrBlank(item.late30Count)}
                      placeholder="Not found"
                      aria-label={`30 days late for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { late30Count: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    60 days late
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      type="number"
                      value={numberOrBlank(item.late60Count)}
                      placeholder="Not found"
                      aria-label={`60 days late for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { late60Count: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    90 days late
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      type="number"
                      value={numberOrBlank(item.late90Count)}
                      placeholder="Not found"
                      aria-label={`90 days late for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { late90Count: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-sm sm:col-span-2">
                    Payment history
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      value={item.paymentHistory ?? ''}
                      placeholder="Not found"
                      aria-label={`Payment history for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { paymentHistory: event.target.value.trim() ? event.target.value : null })
                      }
                    />
                  </label>
                  <label className="text-sm">
                    Rating code
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-2 py-1"
                      value={item.ratingCode.raw ?? ''}
                      placeholder="Not found"
                      aria-label={`Rating for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, {
                          ratingCode: parseRatingFromInput(event.target.value),
                          suggestedRating: null,
                        })
                      }
                    />
                    <span className="mt-1 block text-xs text-slate-600">{ratingCodeMeaning(item.ratingCode)}</span>
                  </label>
                </div>
                {item.suggestedRating ? (
                  <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-950">
                    <p>
                      The rating was read as 11. For this installment account, confirm {item.suggestedRating.raw} if that is
                      right. It has not been applied.
                    </p>
                    <button
                      type="button"
                      className="mt-2 rounded-full bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white"
                      onClick={() =>
                        updateTradeline(item.id, { ratingCode: item.suggestedRating!, suggestedRating: null })
                      }
                    >
                      Confirm {item.suggestedRating.raw}
                    </button>
                  </div>
                ) : null}
                {item.lowConfidenceFields.length > 0 ? <p className="mt-2 text-xs text-blue-800">Check these OCR fields before applying.</p> : null}
              </article>
            ))}
          </div>
          {preview ? (
            <details className="rounded-xl border border-blue-100 p-3">
              <summary className="cursor-pointer text-sm font-medium text-blue-950">Extracted text</summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-xs text-slate-600">{preview}</pre>
            </details>
          ) : null}
          <label className="block text-sm" htmlFor="credit-apply-target">
            Apply to
            <select
              id="credit-apply-target"
              className="mt-1 w-full rounded-md border border-blue-100 px-3 py-2 sm:w-64"
              value={target}
              onChange={(event) => setTarget(event.target.value as CreditApplyTarget)}
            >
              <option value="borrower">You</option>
              <option value="co_signer">Co-signer</option>
            </select>
          </label>
          <button
            type="button"
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            onClick={() => {
              onApply(applyCreditReportToProfile(input, report, selectedIds, target))
              setStatus('Applied. Importing the same file again replaces these accounts instead of adding them twice.')
            }}
          >
            Apply reviewed accounts
          </button>
        </div>
      ) : null}
    </section>
  )
}
