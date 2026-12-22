import { createContext, useContext } from 'react'
import type { GlossaryTermId } from '../lib/underwriting/glossary'

export type GlossaryContextValue = {
  openGlossary: (termId?: GlossaryTermId) => void
}

export const GlossaryContext = createContext<GlossaryContextValue>({
  openGlossary: () => {},
})

export function useGlossary(): GlossaryContextValue {
  return useContext(GlossaryContext)
}
