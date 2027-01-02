import { useEffect, useState } from 'react'
import {
  filterGlossaryTerms,
  GLOSSARY_CATEGORY_LABEL,
  type GlossaryCategory,
  type GlossaryTermId,
} from '../lib/underwriting/glossary'
import { LOGO_DISCLAIMER } from '../lib/underwriting/institutions'

const FILTERS: (GlossaryCategory | 'all')[] = ['all', 'ratios', 'documents', 'products', 'lenders', 'costs_taxes', 'credit']

type GlossaryModalProps = {
  open: boolean
  focusId: GlossaryTermId | null
  onClose: () => void
}

export function GlossaryModal({ open, focusId, onClose }: GlossaryModalProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GlossaryCategory | 'all'>('all')
  const [session, setSession] = useState({ open, focusId })
  if (open !== session.open || focusId !== session.focusId) {
    setSession({ open, focusId })
    setQuery('')
    setCategory('all')
  }
  const terms = filterGlossaryTerms(query, category)

  useEffect(() => {
    if (!open) {
      return
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open || !focusId) {
      return
    }
    const node = document.getElementById(`glossary-term-${focusId}`)
    node?.scrollIntoView({ block: 'center' })
  }, [open, focusId, query, category])

  if (!open) {
    return null
  }

  return (
    <div className="glossary-modal fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="presentation">
      <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Close glossary" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="glossary-title"
        className="relative flex max-h-[min(100dvh,40rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-card shadow-lg sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 id="glossary-title" className="font-serif text-xl">
              Glossary
            </h2>
            <p className="mt-1 text-sm text-muted">Plain-English meanings. Numeric rules are illustrative guidelines.</p>
          </div>
          <button type="button" className="rounded-md border border-line bg-white px-3 py-1.5 text-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="space-y-3 border-b border-line px-4 py-3">
          <label className="block" htmlFor="glossary-search">
            <span className="sr-only">Search terms</span>
            <input
              id="glossary-search"
              className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-forest"
              placeholder="Search an acronym or a plain-English word"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Glossary categories">
            {FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${
                  category === filter ? 'bg-forest text-white' : 'border border-line bg-white'
                }`}
                onClick={() => setCategory(filter)}
              >
                {GLOSSARY_CATEGORY_LABEL[filter]}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {terms.length === 0 ? (
            <p className="text-sm text-muted">No terms match that search.</p>
          ) : (
            <ul className="space-y-2">
              {terms.map((entry) => {
                const highlighted = entry.id === focusId
                return (
                  <li
                    key={entry.id}
                    id={`glossary-term-${entry.id}`}
                    data-highlighted={highlighted ? 'true' : 'false'}
                    className={`rounded-lg border p-3 ${highlighted ? 'border-forest bg-forest-soft' : 'border-line bg-white'}`}
                  >
                    <p className="text-sm font-medium">
                      {entry.term}
                      <span className="ml-2 font-normal text-muted">{entry.fullName}</span>
                    </p>
                    <p className="mt-1 text-sm leading-5 text-muted">{entry.shortExplanation}</p>
                    {entry.typicalBenchmark ? <p className="mt-2 text-xs leading-5 text-muted">{entry.typicalBenchmark}</p> : null}
                    <p className="mt-2 text-xs uppercase tracking-wide text-muted">{GLOSSARY_CATEGORY_LABEL[entry.category]}</p>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="mt-3 text-xs leading-5 text-muted" data-testid="glossary-logo-disclaimer">
            {LOGO_DISCLAIMER}
          </p>
        </div>
      </div>
    </div>
  )
}
