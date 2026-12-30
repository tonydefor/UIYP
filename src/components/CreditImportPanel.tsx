import { useMemo, useState } from 'react'
import { extractCreditFile } from '../lib/creditFileExtract'
import {
  SAMPLE_CREDIT_REPORTS,
  applyCreditReportToProfile,
  markLowConfidence,
  parseCreditReportInput,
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

function moneyOrUnknown(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Unknown' : formatCadExact(value)
}

function utilization(item: CreditTradeline): string {
  const limit = item.creditLimit ?? item.highCredit
  if (limit === null || limit === undefined || limit <= 0) {
    return 'Unknown'
  }
  return formatPercent((item.balance / limit) * 100)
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
    const next = usedOcr ? markLowConfidence(parsed) : parsed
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
      <label className="mt-4 block text-sm font-medium text-blue-950">
        Choose a credit file
        <input
          className="mt-2 block w-full text-sm"
          type="file"
          accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.heic,.json,.txt,application/pdf,image/*"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void onFile(file)
          }}
        />
      </label>
      {busy ? <p className="mt-3 text-sm text-blue-800">Reading the file in this browser…</p> : null}
      {status ? <p className="mt-3 text-sm text-slate-600">{status}</p> : null}
      {error ? <p className="mt-3 text-sm text-rose-800">{error}</p> : null}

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
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2">Use</th>
                  <th className="px-2 py-2">Creditor</th>
                  <th className="px-2 py-2">Limit</th>
                  <th className="px-2 py-2">Balance</th>
                  <th className="px-2 py-2">Used</th>
                  <th className="px-2 py-2">Past due</th>
                  <th className="px-2 py-2">Rating</th>
                  <th className="px-2 py-2">Payment</th>
                </tr>
              </thead>
              <tbody>
                {report.tradelines.map((item) => (
                  <tr key={item.id} className="border-t border-blue-50 align-top">
                    <td className="px-2 py-2">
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
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className="w-36 rounded border border-blue-100 px-2 py-1"
                        value={item.lender}
                        aria-label={`Creditor ${item.lender}`}
                        onChange={(event) => updateTradeline(item.id, { lender: event.target.value })}
                      />
                      <p className="mt-1 text-xs text-slate-500">{item.type.replaceAll('_', ' ')}</p>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className="w-24 rounded border border-blue-100 px-2 py-1"
                        type="number"
                        value={item.creditLimit ?? ''}
                        placeholder="Unknown"
                        aria-label={`Limit for ${item.lender}`}
                        onChange={(event) =>
                          updateTradeline(item.id, {
                            creditLimit: event.target.value === '' ? undefined : Number(event.target.value),
                          })
                        }
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className="w-24 rounded border border-blue-100 px-2 py-1"
                        type="number"
                        value={item.balance}
                        aria-label={`Balance for ${item.lender}`}
                        onChange={(event) => updateTradeline(item.id, { balance: Number(event.target.value) })}
                      />
                    </td>
                    <td className="tabular px-2 py-2">{utilization(item)}</td>
                    <td className="px-2 py-2">{moneyOrUnknown(item.pastDueAmount)}</td>
                    <td className="px-2 py-2">
                      <p className="font-medium">{item.ratingCode.raw ?? 'Unknown'}</p>
                      <p className="text-xs text-slate-500">{ratingCodeMeaning(item.ratingCode)}</p>
                      {item.lowConfidenceFields.length > 0 ? (
                        <p className="text-xs text-blue-800">Check OCR</p>
                      ) : null}
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className="w-24 rounded border border-blue-100 px-2 py-1"
                        type="number"
                        value={item.monthlyPayment}
                        aria-label={`Payment for ${item.lender}`}
                        onChange={(event) =>
                          updateTradeline(item.id, {
                            monthlyPayment: Number(event.target.value),
                            paymentEstimated: false,
                          })
                        }
                      />
                      {item.paymentEstimated ? <p className="text-xs text-slate-500">Estimated 3%</p> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">
            {report.tradelines.map((item) => (
              <article key={item.id} className="rounded-xl border border-blue-100 p-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.id)}
                    onChange={() =>
                      setSelectedIds((current) =>
                        current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id],
                      )
                    }
                  />
                  {item.lender}
                </label>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Limit</dt>
                    <dd>{moneyOrUnknown(item.creditLimit ?? item.highCredit)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Balance</dt>
                    <dd>{formatCadExact(item.balance)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Used</dt>
                    <dd>{utilization(item)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Past due</dt>
                    <dd>{moneyOrUnknown(item.pastDueAmount)}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500">Rating</dt>
                    <dd>
                      {item.ratingCode.raw ?? 'Unknown'} · {ratingCodeMeaning(item.ratingCode)}
                    </dd>
                  </div>
                </dl>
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
