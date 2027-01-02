import { MAX_SAVED_SCENARIOS } from '../lib/underwriting/scenarios'
import type { SavedScenario } from '../lib/underwriting/scenarios'

type ScenarioBarProps = {
  name: string
  saved: SavedScenario[]
  compareOpen: boolean
  includeLive: boolean
  canCompare: boolean
  onNameChange: (name: string) => void
  onSave: () => void
  onLoad: (id: string) => void
  onDelete: (id: string) => void
  onToggleCompare: () => void
  onToggleLive: (includeLive: boolean) => void
  onOpenReport: () => void
  onClearSavedData: () => void
}

export function ScenarioBar({
  name,
  saved,
  compareOpen,
  includeLive,
  canCompare,
  onNameChange,
  onSave,
  onLoad,
  onDelete,
  onToggleCompare,
  onToggleLive,
  onOpenReport,
  onClearSavedData,
}: ScenarioBarProps) {
  const atLimit = saved.length >= MAX_SAVED_SCENARIOS

  return (
    <section className="no-print rounded-xl border border-line bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-serif text-lg">Compare versions and print a summary</h2>
          <p className="mt-1 text-sm text-muted">
            Save up to {MAX_SAVED_SCENARIOS} versions of these numbers, compare them, or print a summary you can share.
          </p>
        </div>
        <p className="text-sm text-muted">{saved.length} saved</p>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block min-w-0 flex-1" htmlFor="scenario-name">
          <span className="mb-1 block text-sm font-medium">Name this version</span>
          <input
            id="scenario-name"
            className="w-full rounded-md border border-line bg-white px-3 py-2 text-ink outline-none focus:border-forest"
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="rounded-md bg-forest px-3 py-2 text-sm text-white disabled:opacity-50"
          onClick={onSave}
          disabled={atLimit}
        >
          Save this version
        </button>
        <button
          type="button"
          className="rounded-md border border-line bg-white px-3 py-2 text-sm"
          onClick={onClearSavedData}
        >
          Delete saved data on this device
        </button>
        <button
          type="button"
          className="rounded-md border border-line bg-white px-3 py-2 text-sm disabled:opacity-50"
          onClick={onToggleCompare}
          disabled={!canCompare}
        >
          {compareOpen ? 'Hide comparison' : 'Compare versions'}
        </button>
        <button type="button" className="rounded-md border border-line bg-white px-3 py-2 text-sm" onClick={onOpenReport}>
          Printable summary
        </button>
      </div>

      <p className="mt-2 text-sm text-muted">Saved scenarios stay in this browser until deleted.</p>
      {atLimit ? <p className="mt-2 text-sm text-amber">Delete a saved scenario before saving another.</p> : null}

      {saved.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {saved.map((scenario) => (
            <li key={scenario.id} className="flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-sm">
              <span>{scenario.name}</span>
              <button type="button" className="text-forest" onClick={() => onLoad(scenario.id)}>
                Load
              </button>
              <button type="button" className="text-rose" onClick={() => onDelete(scenario.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">No saved versions yet.</p>
      )}

      {compareOpen ? (
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input
            id="include-live-scenario"
            className="accent-forest"
            type="checkbox"
            checked={includeLive}
            onChange={(event) => onToggleLive(event.target.checked)}
          />
          Include the numbers on screen now
        </label>
      ) : null}
    </section>
  )
}
