import { formatCad } from '../lib/underwriting/format'
import { computeSelfEmployedQualifyingIncome } from '../lib/underwriting/selfEmployed'
import type { SelfEmployedProfile } from '../lib/underwriting/types'
import { NumberField } from './fields'

type SelfEmployedCardProps = {
  profile: SelfEmployedProfile
  onChange: (profile: SelfEmployedProfile) => void
}

export function SelfEmployedCard({ profile, onChange }: SelfEmployedCardProps) {
  const result = computeSelfEmployedQualifyingIncome(profile)

  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <h2 className="font-serif text-lg text-ink">Self-employed underwriting</h2>
      <p className="mt-1 text-sm text-muted">
        A-tier uses verified NOA income. B-tier can use the higher of that verified amount and stated or bank-statement
        income. Add-backs are illustrative A-tier benchmark options.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <NumberField
          id="noa-year-1"
          label="Year 1 NOA net income"
          prefix="$"
          step={1000}
          value={profile.noaYear1Net}
          onChange={(noaYear1Net) => onChange({ ...profile, noaYear1Net })}
          hint="Older tax year, Line 15000 or net business income."
        />
        <NumberField
          id="noa-year-2"
          label="Year 2 NOA net income"
          prefix="$"
          step={1000}
          value={profile.noaYear2Net}
          onChange={(noaYear2Net) => onChange({ ...profile, noaYear2Net })}
          hint="Most recent tax year."
        />
        <NumberField
          id="cca-add-back"
          label="CCA / depreciation add-back"
          prefix="$"
          step={500}
          value={profile.addBacks.ccaDepreciation}
          onChange={(ccaDepreciation) =>
            onChange({ ...profile, addBacks: { ...profile.addBacks, ccaDepreciation } })
          }
        />
        <NumberField
          id="home-office-add-back"
          label="Business-use-of-home add-back"
          prefix="$"
          step={500}
          value={profile.addBacks.businessUseOfHome}
          onChange={(businessUseOfHome) =>
            onChange({ ...profile, addBacks: { ...profile.addBacks, businessUseOfHome } })
          }
        />
        <NumberField
          id="b-tier-stated"
          label="B-tier stated / BFS income"
          prefix="$"
          step={1000}
          value={profile.bTierStatedIncome}
          onChange={(bTierStatedIncome) => onChange({ ...profile, bTierStatedIncome })}
          hint="Illustrative Alt-A / bank-statement annual income."
        />
        <label className="flex items-start gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm">
          <input
            id="sole-prop-gross-up"
            className="mt-1 accent-forest"
            type="checkbox"
            checked={profile.addBacks.applySolePropGrossUp15Pct}
            onChange={(event) =>
              onChange({
                ...profile,
                addBacks: { ...profile.addBacks, applySolePropGrossUp15Pct: event.target.checked },
              })
            }
          />
          <span>
            Apply 15% sole-prop gross-up
            <span className="mt-1 block text-xs text-muted">Illustrative A-tier benchmark option on base NOA income.</span>
          </span>
        </label>
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted">NOA base</dt>
          <dd className="tabular">{formatCad(result.baseNoaIncome)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted">
            {result.decliningIncome ? 'Declining-income rule' : '2-year average'}
          </dt>
          <dd className="tabular">{result.decliningIncome ? 'Latest year' : 'Average'}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted">A-tier verified income</dt>
          <dd className="tabular font-medium">{formatCad(result.aTierVerifiedIncome)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted">B-tier qualifying income</dt>
          <dd className="tabular font-medium">{formatCad(result.bTierQualifyingIncome)}</dd>
        </div>
      </dl>
    </section>
  )
}
