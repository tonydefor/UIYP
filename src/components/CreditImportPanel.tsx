import { useEffect, useMemo, useState } from 'react'
import { extractCreditFile } from '../lib/creditFileExtract'
import {
  SAMPLE_CREDIT_REPORTS,
  applyCreditReportToProfile,
  markLowConfidence,
  parseCreditReportInput,
  parseRatingCode,
  ratingCodeMeaning,
  redactCreditText,
} from '../lib/underwriting/creditReport'
import type { CreditApplyTarget, CreditTradeline, ParsedCreditReport } from '../lib/underwriting/creditReport'
import { formatCadExact, formatPercent } from '../lib/underwriting/format'
import type { UnderwritingInput } from '../lib/underwriting/types'

type CreditImportPanelProps = {
  input: UnderwritingInput
  onApply: (next: UnderwritingInput) => void
  compact?: boolean
  section?: 'import' | 'review' | 'all'
  onParsed?: () => void
  onRegisterApply?: (apply: (() => void) | null) => void
}

function utilization(item: CreditTradeline): string {
  const limit = item.creditLimit
  if (item.balance === null || limit === null || limit === undefined || limit <= 0) {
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

const fieldClass =
  'mt-1 min-h-[46px] w-full rounded-[9px] border border-[#475569] bg-white px-3 text-[15px] text-[#1e293b]'

export function CreditImportPanel({
  input,
  onApply,
  compact = false,
  section = 'all',
  onParsed,
  onRegisterApply,
}: CreditImportPanelProps) {
  const [report, setReport] = useState<ParsedCreditReport | null>(null)
  const [preview, setPreview] = useState('')
  const [label, setLabel] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [target, setTarget] = useState<CreditApplyTarget>('borrower')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [samplesOpen, setSamplesOpen] = useState(false)
  const [editingIds, setEditingIds] = useState<string[]>([])
  const [compactReview, setCompactReview] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const update = () => setCompactReview(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const selectedDebt = useMemo(() => {
    if (!report) return 0
    return report.tradelines
      .filter((item) => selectedIds.includes(item.id) && item.type !== 'mortgage')
      .reduce((sum, item) => sum + (item.monthlyPayment ?? 0), 0)
  }, [report, selectedIds])

  function loadText(text: string, nextLabel: string, usedOcr: boolean, confirmedScore?: number, scoreConfidence?: number) {
    const redacted = redactCreditText(text)
    const parsed = parseCreditReportInput(text, confirmedScore, scoreConfidence)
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
    const extracted = await extractCreditFile(file, (message) => setStatus(message))
    setBusy(false)
    if (extracted.error) {
      setReport(null)
      setPreview('')
      setStatus(null)
      setError(extracted.error)
      return
    }
    loadText(extracted.text, file.name, extracted.usedOcr, extracted.confirmedScore, extracted.scoreConfidence)
    const parsed = parseCreditReportInput(extracted.text)
    if (parsed.tradelines.length === 0) {
      setError('We could read the file, but no accounts were clear enough to review.')
      setReport(null)
      return
    }
    setStatus(extracted.warnings[0] ?? 'Review the accounts before applying them.')
    onParsed?.()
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

  function applyReviewed() {
    if (!report) return
    const score = report.creditScore >= 300 && report.creditScore <= 900 ? report.creditScore : input.borrower.creditScore
    onApply(applyCreditReportToProfile(input, { ...report, creditScore: score }, selectedIds, target))
    setStatus('Applied. Importing the same file again replaces these accounts instead of adding them twice.')
  }

  useEffect(() => {
    onRegisterApply?.(report ? applyReviewed : null)
    return () => onRegisterApply?.(null)
  })

  const unreadable = Boolean(error?.includes('no accounts'))

  return (
    <section className="rounded-[16px] border border-[#cbd5e1] bg-white p-5" data-testid="credit-import">
      {section !== 'review' ? (
        <>
          {section === 'all' ? (
            <>
              <h3 className="text-[17px] font-semibold tracking-[-0.004em] text-[#0f2d5c]">Import your credit report</h3>
              <p className="mt-2 text-[13px] leading-[19px] text-[#475569]">
                Optional. Use a report you already have, or enter your debts yourself.
              </p>
            </>
          ) : null}
          {!compact ? (
            <div className="mt-3">
              <button
                type="button"
                className="text-[13px] font-semibold text-[#1d4ed8]"
                onClick={() => setSamplesOpen((open) => !open)}
              >
                Try a sample report
              </button>
              {samplesOpen ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {SAMPLE_CREDIT_REPORTS.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      className="rounded-[20px] border border-[#cbd5e1] px-3 py-1 text-[13px] text-[#0f2d5c]"
                      onClick={() => {
                        loadText(sample.rawText, sample.name, false)
                        onParsed?.()
                      }}
                    >
                      {sample.name}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <label
            className="mt-4 flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-[13px] border border-dashed border-[#1d4ed8] bg-[#eff6ff] px-4 py-6 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const file = event.dataTransfer.files[0]
              if (file) void onFile(file)
            }}
          >
            <img src="/icons/upload-5cc5f9b3.svg" alt="" width={25} height={25} />
            <span className="mt-2 text-[17px] font-semibold text-[#0f2d5c]">Drop your credit report here</span>
            <span className="mt-1 text-[13px] text-[#475569]">Supported files: PDF, Word, or image.</span>
            <span className="mt-3 inline-flex min-h-[44px] items-center rounded-[10px] bg-[#1d4ed8] px-[18px] text-[13px] font-semibold text-white">
              Choose file
            </span>
            <input
              className="sr-only"
              type="file"
              accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.heic,.json,.txt,application/pdf,image/*"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void onFile(file)
              }}
            />
          </label>
          <p className="mt-3 flex items-center gap-2 text-[13px] text-[#475569]">
            <img src="/icons/privacy-lock-1196d333.svg" alt="" width={16} height={16} />
            Your file stays on your device
          </p>
          {busy ? (
            <div className="mt-4 rounded-[13px] border border-[#1d4ed8] bg-[#eff6ff] px-4 py-8 text-center">
              <p className="text-[17px] font-semibold text-[#0f2d5c]">{status ?? 'Reading your credit report…'}</p>
              <p className="mt-1 text-[13px] text-[#475569]">This stays on your device.</p>
            </div>
          ) : null}
          {status ? <p className="mt-3 rounded-[12px] bg-[#eff6ff] px-3 py-2 text-[13px] text-[#0f2d5c]">{status}</p> : null}
          {error ? (
            <div
              className={`mt-4 rounded-[13px] border px-4 py-6 text-center ${
                unreadable ? 'border-[#854d0e] bg-[#fffbeb]' : 'border-[#991b1b] bg-[#fef2f2]'
              }`}
            >
              <p className={`text-[17px] font-semibold ${unreadable ? 'text-[#854d0e]' : 'text-[#991b1b]'}`}>
                {unreadable ? 'We could not read this report' : 'We couldn’t open that file'}
              </p>
              <p className="mt-1 text-[13px] text-[#475569]">{error}</p>
            </div>
          ) : null}
        </>
      ) : null}

      {report && section !== 'import' ? (
        <div className="mt-4 space-y-3" data-testid="credit-import-review">
          <p className="text-[13px] font-semibold text-[#0f2d5c]">{label ?? 'Credit report review'}</p>
          <p className="text-[13px] text-[#475569]">
            Score {report.creditScore || 'not found'} · selected monthly debts {formatCadExact(selectedDebt)}
          </p>
          <label className="block text-[13px] font-semibold text-[#0f2d5c]">
            {report.creditScore >= 300
              ? `The report's score ${report.creditScore} replaces the score you typed. You can edit it.`
              : `Score not found. Using the score already entered, ${input.borrower.creditScore || 'none'}. You can edit it.`}
            <input
              className={fieldClass}
              type="number"
              min={300}
              max={900}
              value={report.creditScore >= 300 ? report.creditScore : input.borrower.creditScore || ''}
              aria-label="Credit score used"
              onChange={(event) => {
                const creditScore = Number(event.target.value)
                setReport((current) => (current ? { ...current, creditScore } : current))
              }}
            />
          </label>
          {report.warnings.map((warning) => (
            <p key={warning} className="text-[13px] text-[#0f2d5c]">
              {warning}
            </p>
          ))}
          <div className="space-y-3">
            {[...report.tradelines].sort((left, right) => Number(Boolean(left.paidOrClosed)) - Number(Boolean(right.paidOrClosed))).map((item) => {
              const needsOpen = isDelinquent(item) || item.lowConfidenceFields.length > 0 || Boolean(item.suggestedRating) || item.status === 'collection' || Boolean(item.incomplete) || item.monthlyPayment === null
              const collapsed = (Boolean(item.paidOrClosed) || (compactReview && !needsOpen)) && !item.incomplete && !(item.checkNotes && item.checkNotes.length > 0) && !editingIds.includes(item.id)
              if (collapsed) {
                return (
                  <article key={item.id} className="rounded-[16px] border border-[#cbd5e1] p-4" data-testid="credit-account-card">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[15px] font-semibold text-[#0f2d5c]">{item.lender}</p>
                        <p className="mt-1 text-[13px] text-[#475569]">
                          Balance {item.balance === null ? 'Not found' : formatCadExact(item.balance)} · Payment {item.monthlyPayment === null ? 'Not found' : formatCadExact(item.monthlyPayment)} · Rating {item.ratingCode.raw ?? 'Not found'}
                        </p>
                      </div>
                      <button type="button" className="min-h-[44px] text-[13px] font-semibold text-[#1d4ed8]" onClick={() => setEditingIds((current) => [...current, item.id])}>
                        Edit
                      </button>
                    </div>
                  </article>
                )
              }
              return (
              <article key={item.id} className="rounded-[16px] border border-[#cbd5e1] p-5" data-testid="credit-account-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label className="flex min-w-0 flex-1 flex-col gap-[7px]">
                    <span className="text-[13px] font-semibold text-[#0f2d5c]">Creditor</span>
                    <input
                      className={fieldClass}
                      value={item.lender}
                      aria-label={`Creditor ${item.lender}`}
                      onChange={(event) => updateTradeline(item.id, { lender: event.target.value })}
                    />
                  </label>
                  {item.incomplete || item.lenderNeedsCheck ? (
                    <p className="rounded-[20px] bg-[#fffbeb] px-3 py-1 text-[13px] font-semibold text-[#854d0e]">{item.lenderNeedsCheck ? 'Check this lender' : 'Incomplete account'}</p>
                  ) : isDelinquent(item) ? (
                    <p className="rounded-[20px] bg-[#fef2f2] px-3 py-1 text-[13px] font-semibold text-[#991b1b]">
                      <span aria-hidden="true">!</span> Late or past due
                    </p>
                  ) : item.lowConfidenceFields.length > 0 || item.suggestedRating ? (
                    <p className="rounded-[20px] bg-[#fffbeb] px-3 py-1 text-[13px] font-semibold text-[#854d0e]">Needs review</p>
                  ) : (
                    <p className="rounded-[20px] bg-[#f0fdf4] px-3 py-1 text-[13px] font-semibold text-[#166534]">No late payment found</p>
                  )}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    High credit
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.highCredit)}
                      placeholder="Not found"
                      aria-label={`High credit for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { highCredit: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    Credit limit
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.creditLimit)}
                      placeholder="Not found"
                      aria-label={`Limit for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, {
                          creditLimit: event.target.value === '' ? undefined : Number(event.target.value),
                        })
                      }
                    />
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    Balance
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.balance)}
                      placeholder="Not found"
                      aria-label={`Balance for ${item.lender}`}
                      onChange={(event) => updateTradeline(item.id, { balance: event.target.value === '' ? null : Number(event.target.value) })}
                    />
                  </label>
                  <p className="text-[13px] font-semibold text-[#0f2d5c]">
                    Utilization
                    <span className="mt-1 block min-h-[46px] text-[15px] font-normal leading-[46px] text-[#1e293b]">{utilization(item)}</span>
                  </p>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    Monthly payment
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.monthlyPayment)}
                      placeholder="Not found"
                      aria-label={`Payment for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { monthlyPayment: event.target.value === '' ? null : Number(event.target.value), paymentEstimated: false })
                      }
                    />
                    {item.paymentEstimated ? <span className="mt-1 block font-normal text-[#475569]">Assumption: 3% of the balance</span> : null}
                    {item.paymentAmount != null ? (
                      <span className="mt-1 block font-normal text-[#475569]">
                        Report payment {formatCadExact(item.paymentAmount)}
                        {item.paymentFrequency === 'biweekly'
                          ? ' bi-weekly'
                          : item.paymentFrequency === 'weekly'
                            ? ' weekly'
                            : item.paymentFrequency === 'semimonthly'
                              ? ' semi-monthly'
                              : item.paymentFrequencyAssumed
                                ? ' · frequency not stated, treated as monthly'
                                : ' monthly'}
                        {item.monthlyPayment !== null ? ` · ${formatCadExact(item.monthlyPayment)} monthly` : ''}
                      </span>
                    ) : null}
                    {item.monthlyPayment === null && item.balance !== null && item.balance > 0 && (item.type === 'credit_card' || item.type === 'line_of_credit') ? (
                      <button
                        type="button"
                        className="mt-2 text-[13px] font-semibold text-[#1d4ed8]"
                        onClick={() =>
                          updateTradeline(item.id, {
                            monthlyPayment: Math.round(item.balance! * 3) / 100,
                            paymentEstimated: true,
                          })
                        }
                      >
                        Use 3% assumption
                      </button>
                    ) : null}
                    {item.monthlyPayment === null && (item.balance ?? 0) > 0 ? (
                      <span className="mt-1 block font-normal text-[#854d0e]">Enter the monthly payment. It was not found.</span>
                    ) : null}
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    Past due
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.pastDueAmount)}
                      placeholder="Not found"
                      aria-label={`Past due for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { pastDueAmount: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    30 days late
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.late30Count)}
                      placeholder="Not found"
                      aria-label={`30 days late for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { late30Count: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    60 days late
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.late60Count)}
                      placeholder="Not found"
                      aria-label={`60 days late for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { late60Count: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    90 days late
                    <input
                      className={fieldClass}
                      type="number"
                      value={numberOrBlank(item.late90Count)}
                      placeholder="Not found"
                      aria-label={`90 days late for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { late90Count: event.target.value === '' ? null : Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c] sm:col-span-2">
                    Payment history
                    <input
                      className={fieldClass}
                      value={item.paymentHistory ?? ''}
                      placeholder="Not found"
                      aria-label={`Payment history for ${item.lender}`}
                      onChange={(event) =>
                        updateTradeline(item.id, { paymentHistory: event.target.value.trim() ? event.target.value : null })
                      }
                    />
                  </label>
                  <label className="text-[13px] font-semibold text-[#0f2d5c]">
                    Rating code
                    <input
                      className={fieldClass}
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
                    <span className="mt-1 block font-normal text-[#475569]">{ratingCodeMeaning(item.ratingCode)}</span>
                  </label>
                </div>
                <label className="mt-3 flex min-h-[44px] items-center gap-2 text-[13px] font-semibold text-[#0f2d5c]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded-[5px] accent-[#1d4ed8]"
                    checked={selectedIds.includes(item.id)}
                    aria-label={`Include ${item.lender}`}
                    onChange={() =>
                      setSelectedIds((current) =>
                        current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id],
                      )
                    }
                  />
                  Include this account
                </label>
                {item.exclusionReason ? <p className="mt-1 text-[13px] text-[#475569]">{item.exclusionReason}</p> : null}
                {(item.checkNotes ?? []).map((note) => (
                  <p key={note} className="mt-1 text-[13px] font-semibold text-[#854d0e]">{note}</p>
                ))}
                {item.firstDelinquency ? <p className="mt-1 text-[13px] text-[#475569]">First delinquency {item.firstDelinquency}</p> : null}
                {item.historicalDelinquencies && item.historicalDelinquencies.length > 0 ? (
                  <p className="mt-1 text-[13px] text-[#475569]">
                    Historical delinquencies {item.historicalDelinquencies.map((entry) => `${entry.date}:${entry.rate}`).join(', ')}
                  </p>
                ) : null}
                {item.suggestedRating ? (
                  <div className="mt-3 rounded-[12px] border border-[#854d0e] bg-[#fffbeb] px-3 py-2 text-[13px] text-[#0f2d5c]">
                    <p>
                      The rating was unclear. Confirm {item.suggestedRating.raw} if that is right. It has not been applied.
                    </p>
                    <button
                      type="button"
                      className="mt-2 min-h-[44px] rounded-[10px] bg-[#1d4ed8] px-3 text-[13px] font-semibold text-white"
                      onClick={() =>
                        updateTradeline(item.id, { ratingCode: item.suggestedRating!, suggestedRating: null })
                      }
                    >
                      Confirm {item.suggestedRating.raw}
                    </button>
                  </div>
                ) : null}
                {item.lowConfidenceFields.length > 0 ? (
                  <p className="mt-2 text-[13px] text-[#854d0e]">Check these OCR fields before applying.</p>
                ) : null}
              </article>
              )
            })}
          </div>
          {preview ? (
            <details className="rounded-[12px] border border-[#cbd5e1] px-3 py-1">
              <summary className="min-h-[44px] cursor-pointer text-[13px] font-semibold text-[#0f2d5c]">Extracted text</summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-[13px] text-[#475569]">{preview}</pre>
            </details>
          ) : null}
          <label className="flex flex-col gap-[7px] text-[13px] font-semibold text-[#0f2d5c]" htmlFor="credit-apply-target">
            Apply to
            <select
              id="credit-apply-target"
              className="min-h-[46px] w-full rounded-[9px] border border-[#475569] bg-white px-3 text-[15px] font-normal text-[#1e293b] sm:w-64"
              value={target}
              onChange={(event) => setTarget(event.target.value as CreditApplyTarget)}
            >
              <option value="borrower">You</option>
              <option value="co_signer">Co-signer</option>
            </select>
          </label>
          {section === 'all' ? (
            <button
              type="button"
              className="min-h-[44px] rounded-[10px] bg-[#1d4ed8] px-[18px] text-[13px] font-semibold text-white"
              onClick={applyReviewed}
            >
              Apply reviewed accounts
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
