import { formatCad, formatCadExact, formatPercent } from '../lib/underwriting/format'
import { computeRentalPortfolioImpact, createRentalProperty } from '../lib/underwriting/rental'
import type { RentalIncomeMethod, RentalProperty } from '../lib/underwriting/types'
import { NumberField, TextField } from './fields'
import { TermLabel } from './TermTooltip'

type RentalPortfolioProps = {
  properties: RentalProperty[]
  method: RentalIncomeMethod
  onChange: (properties: RentalProperty[], method: RentalIncomeMethod) => void
}

export function RentalPortfolio({ properties, method, onChange }: RentalPortfolioProps) {
  const impact = computeRentalPortfolioImpact(properties, method)

  function updateProperty(id: string, patch: Partial<RentalProperty>) {
    onChange(
      properties.map((property) => (property.id === id ? { ...property, ...patch } : property)),
      method,
    )
  }

  return (
    <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
      <div className="space-y-3">
        <div>
          <h3 className="font-medium text-ink">Your rental homes</h3>
          <p className="mt-1 text-sm text-muted">
            Add each rental. Lenders usually count part of the rent as income and the full carrying cost as debt.
          </p>
        </div>
        <button
          type="button"
          className="rounded-md border border-line bg-white px-3 py-2 text-sm"
          onClick={() => onChange([...properties, createRentalProperty(properties.length + 1)], method)}
        >
          Add rental property
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ['add_back_50', '50% Add-Back'],
            ['rental_offset_80', '80% Rental Offset'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`rounded-full px-3 py-2 text-sm ${
              method === value ? 'bg-forest text-white' : 'border border-line bg-white text-ink'
            }`}
            onClick={() => onChange(properties, value)}
          >
            {label}
          </button>
        ))}
      </div>

      {properties.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No rental properties on this file.</p>
      ) : (
        <div className="mt-4 space-y-4">
          {properties.map((property, index) => {
            const row = impact.properties[index]
            return (
              <article key={property.id} className="rounded-lg border border-line p-3">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <p className="text-sm font-medium">{property.label || `Rental property ${index + 1}`}</p>
                  <button
                    type="button"
                    className="text-sm text-rose"
                    onClick={() =>
                      onChange(
                        properties.filter((item) => item.id !== property.id),
                        method,
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField
                    id={`${property.id}-label`}
                    label="Label"
                    value={property.label}
                    onChange={(label) => updateProperty(property.id, { label })}
                  />
                  <NumberField
                    id={`${property.id}-value`}
                    label="Property value"
                    prefix="$"
                    step={5000}
                    value={property.propertyValue}
                    onChange={(propertyValue) => updateProperty(property.id, { propertyValue })}
                  />
                  <NumberField
                    id={`${property.id}-mortgage`}
                    label="Mortgage balance"
                    prefix="$"
                    step={1000}
                    value={property.mortgageBalance}
                    onChange={(mortgageBalance) => updateProperty(property.id, { mortgageBalance })}
                  />
                  <NumberField
                    id={`${property.id}-rent`}
                    label="Gross monthly rent"
                    prefix="$"
                    step={50}
                    value={property.grossMonthlyRent}
                    onChange={(grossMonthlyRent) => updateProperty(property.id, { grossMonthlyRent })}
                  />
                  <NumberField
                    id={`${property.id}-payment`}
                    label="Monthly mortgage payment"
                    prefix="$"
                    step={25}
                    value={property.monthlyMortgagePayment}
                    onChange={(monthlyMortgagePayment) => updateProperty(property.id, { monthlyMortgagePayment })}
                  />
                  <NumberField
                    id={`${property.id}-tax`}
                    label="Monthly property tax"
                    prefix="$"
                    step={10}
                    value={property.monthlyPropertyTax}
                    onChange={(monthlyPropertyTax) => updateProperty(property.id, { monthlyPropertyTax })}
                  />
                  <NumberField
                    id={`${property.id}-heat`}
                    label="Monthly heating"
                    prefix="$"
                    step={10}
                    value={property.monthlyHeating}
                    onChange={(monthlyHeating) => updateProperty(property.id, { monthlyHeating })}
                  />
                  <NumberField
                    id={`${property.id}-condo`}
                    label="Monthly condo fees"
                    prefix="$"
                    step={10}
                    value={property.monthlyCondoFees}
                    onChange={(monthlyCondoFees) => updateProperty(property.id, { monthlyCondoFees })}
                  />
                </div>
                {row ? (
                  <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted">Monthly carrying cost</dt>
                      <dd className="tabular">{formatCadExact(row.monthlyCarryingCost)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted">
                        {row.netMonthlyImpact >= 0 ? 'Income surplus' : <TermLabel label="TDS debt shortfall" />}
                      </dt>
                      <dd className="tabular">{formatCadExact(Math.abs(row.netMonthlyImpact))}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted">
                        <TermLabel label="Equity" />
                      </dt>
                      <dd className="tabular">{formatCad(row.equity)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted">
                        <TermLabel label="LTV" />
                      </dt>
                      <dd className="tabular">{row.ltvPercent === null ? '—' : formatPercent(row.ltvPercent)}</dd>
                    </div>
                  </dl>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted">Portfolio income add</dt>
          <dd className="tabular">{formatCadExact(impact.monthlyIncomeAdd)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted">Portfolio TDS debt add</dt>
          <dd className="tabular">{formatCadExact(impact.monthlyDebtAdd)}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted">Total portfolio equity</dt>
          <dd className="tabular font-medium">{formatCad(impact.totalEquity)}</dd>
        </div>
      </dl>
    </section>
  )
}
