import { useMemo, useState, type ReactNode } from 'react'
import type { GlossaryTermId } from '../lib/underwriting/glossary'
import { GlossaryContext, type GlossaryContextValue } from './glossary-context'
import { GlossaryModal } from './GlossaryModal'

export function GlossaryProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [focusId, setFocusId] = useState<GlossaryTermId | null>(null)
  const value = useMemo<GlossaryContextValue>(
    () => ({
      openGlossary(termId) {
        setFocusId(termId ?? null)
        setOpen(true)
      },
    }),
    [],
  )

  return (
    <GlossaryContext.Provider value={value}>
      {children}
      <GlossaryModal open={open} focusId={focusId} onClose={() => setOpen(false)} />
    </GlossaryContext.Provider>
  )
}

