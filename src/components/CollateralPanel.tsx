import { collateralAssets, createAdditionalAsset, productUsesCollateral } from '../lib/underwriting/collateral'
import { formatCad, formatPercent } from '../lib/underwriting/format'
import type { CollateralAsset, UnderwritingInput, UnderwritingReport } from '../lib/underwriting/types'
import { NumberField } from './fields'

type CollateralPanelProps = {
  input: UnderwritingInput
  report: UnderwritingReport
  onChange: (input: UnderwritingInput) => void
}

export function CollateralPanel({ input, report, onChange }: CollateralPanelProps) {
  if (!productUsesCollateral(input)) {
    return null
  }
  const assets = collateralAssets(input)
  const summary = report.collateral

  function updateExtra(id: string, patch: Partial<CollateralAsset>) {
    onChange({
      ...input,
      collateral: (input.collateral ?? []).map((asset) => (asset.id === id ? { ...asset, ...patch } : asset)),
    })
  }

  return (
    <section className="rounded-[16px] border border-[#cbd5e1] bg-white p-5" data-testid="collateral-panel">
      <h3 className="text-[17px] font-semibold text-[#0f2d5c]">Assets backing this loan</h3>
      <p className="mt-2 text-[13px] text-[#475569]">
        The home or vehicle value already entered is the main asset. Add another asset only if it is also pledged.
      </p>
      <ul className="mt-4 space-y-3">
        {assets.map((asset) => (
          <li key={asset.id} className="rounded-[12px] border border-[#cbd5e1] p-3 text-[13px]">
            <p className="text-[15px] font-semibold text-[#0f2d5c]">{asset.description || 'Additional asset'}</p>
            <p className="text-[#475569]">
              Value {formatCad(asset.estimatedValue)} · lien {formatCad(asset.lienBalance)}
            </p>
            {asset.sourceOfTruth === 'additional' ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  Description
                  <input
                    className="mt-1 w-full rounded-md border border-blue-100 px-3 py-2"
                    value={asset.description}
                    onChange={(event) => updateExtra(asset.id, { description: event.target.value })}
                  />
                </label>
                <NumberField
                  id={`${asset.id}-value`}
                  label="Estimated value"
                  prefix="$"
                  value={asset.estimatedValue}
                  onChange={(estimatedValue) => updateExtra(asset.id, { estimatedValue })}
                />
                <NumberField
                  id={`${asset.id}-lien`}
                  label="Balance still owing"
                  prefix="$"
                  value={asset.lienBalance}
                  onChange={(lienBalance) => updateExtra(asset.id, { lienBalance })}
                />
                {asset.kind === 'real_estate' ? (
                  <label className="block sm:col-span-2">
                    Address
                    <input
                      className="mt-1 w-full rounded-md border border-blue-100 px-3 py-2"
                      value={asset.address ?? ''}
                      onChange={(event) => updateExtra(asset.id, { address: event.target.value })}
                    />
                  </label>
                ) : null}
                {asset.kind === 'vehicle' ? (
                  <>
                    <label className="block">
                      Make
                      <input
                        className="mt-1 w-full rounded-md border border-blue-100 px-3 py-2"
                        value={asset.make ?? ''}
                        onChange={(event) => updateExtra(asset.id, { make: event.target.value })}
                      />
                    </label>
                    <label className="block">
                      Model
                      <input
                        className="mt-1 w-full rounded-md border border-blue-100 px-3 py-2"
                        value={asset.model ?? ''}
                        onChange={(event) => updateExtra(asset.id, { model: event.target.value })}
                      />
                    </label>
                  </>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="min-h-[44px] rounded-[10px] border border-[#1d4ed8] px-3 text-[13px] font-semibold text-[#1d4ed8]"
          onClick={() =>
            onChange({
              ...input,
              collateral: [...(input.collateral ?? []), createAdditionalAsset('real_estate', (input.collateral ?? []).length + 1)],
            })
          }
        >
          Add real estate
        </button>
        <button
          type="button"
          className="min-h-[44px] rounded-[10px] border border-[#1d4ed8] px-3 text-[13px] font-semibold text-[#1d4ed8]"
          onClick={() =>
            onChange({
              ...input,
              collateral: [...(input.collateral ?? []), createAdditionalAsset('vehicle', (input.collateral ?? []).length + 1)],
            })
          }
        >
          Add vehicle
        </button>
        <button
          type="button"
          className="min-h-[44px] rounded-[10px] border border-[#1d4ed8] px-3 text-[13px] font-semibold text-[#1d4ed8]"
          onClick={() =>
            onChange({
              ...input,
              collateral: [
                ...(input.collateral ?? []),
                createAdditionalAsset('cash_gic_investments', (input.collateral ?? []).length + 1),
              ],
            })
          }
        >
          Add cash or investments
        </button>
      </div>
      {summary.applicable ? (
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Total value</dt>
            <dd className="font-semibold">{formatCad(summary.totalValue)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Liens still owing</dt>
            <dd className="font-semibold">{formatCad(summary.totalLiens)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Net equity</dt>
            <dd className="font-semibold">{formatCad(summary.netEquity)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Loan and liens vs value</dt>
            <dd className="font-semibold">{summary.loanToValuePercent === null ? 'Unknown' : formatPercent(summary.loanToValuePercent)}</dd>
          </div>
        </dl>
      ) : null}
      <p className="mt-2 text-xs text-slate-500">{summary.note}</p>
    </section>
  )
}
