import { useEffect, useMemo, useState } from 'react'
import { buildApprovalConditions } from './lib/underwriting/approvalConditions'
import { AmortizationMatrix } from './components/AmortizationMatrix'
import { ApprovalConditionsCard } from './components/ApprovalConditionsCard'
import { Assumptions } from './components/Assumptions'
import { BorrowerFlow } from './components/BorrowerFlow'
import { CollateralPanel } from './components/CollateralPanel'
import { ClosingCostsPanel } from './components/ClosingCostsPanel'
import { CreditImportPanel } from './components/CreditImportPanel'
import { DebtPayoutPanel } from './components/DebtPayoutPanel'
import { DataSourcesPanel } from './components/DataSourcesPanel'
import { BrokerReport } from './components/BrokerReport'
import { InputForm } from './components/InputForm'
import { PersonalDetails } from './components/PersonalDetails'
import { ProductPicker } from './components/ProductPicker'
import { UnderwriterOverview } from './components/UnderwriterOverview'
import { ResultsPanel } from './components/ResultsPanel'
import { ScenarioBar } from './components/ScenarioBar'
import { ScenarioComparison } from './components/ScenarioComparison'
import { VerdictHero } from './components/VerdictHero'
import { WhatIfExplorer } from './components/WhatIfExplorer'
import { APP_DISCLAIMER } from './lib/plainLanguage'
import { LOGO_DISCLAIMER } from './lib/underwriting/institutions'
import { useGlossary } from './components/glossary-context'
import { caseReady, emptyProductSwitch, isBlankCase } from './lib/caseReady'
import { defaultProduct } from './lib/underwriting/defaults'
import { SAMPLE_PRESETS, DEFAULT_INPUT } from './lib/underwriting/presets'
import { buildUnderwritingReport } from './lib/underwriting/report'
import {
  MAX_SAVED_SCENARIOS,
  cloneUnderwritingInput,
  compareScenarios,
  createSavedScenario,
  defaultScenarioName,
  formatBrokerSummaryText,
  clearSavedScenarios,
  loadSavedScenarios,
  persistSavedScenarios,
  serializeScenarioExport,
} from './lib/underwriting/scenarios'
import type { SavedScenario } from './lib/underwriting/scenarios'
import type { ProductKind, TierUnlockLever, UnderwritingInput, WhatIfAdjustments } from './lib/underwriting/types'
import { resolveCriteriaProvider } from './lib/underwriting/providers'
import type { CriteriaOverrides } from './lib/underwriting/providers'
import { applyWhatIf, EMPTY_WHAT_IF, tierUnlockLevers } from './lib/underwriting/whatIf'

type WorkspaceTab = 'lenders' | 'documents' | 'whatif' | 'payments' | 'compare' | 'import'
type ViewMode = 'borrower' | 'underwriter'

function downloadJson(filename: string, contents: string) {
  const blob = new Blob([contents], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export default function App() {
  const { openGlossary } = useGlossary()
  const [input, setInput] = useState<UnderwritingInput>(DEFAULT_INPUT)
  const [activePreset, setActivePreset] = useState<string>('')
  const [adjustments, setAdjustments] = useState<WhatIfAdjustments>(EMPTY_WHAT_IF)
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>(() => loadSavedScenarios())
  const [scenarioName, setScenarioName] = useState(() => defaultScenarioName(DEFAULT_INPUT, SAMPLE_PRESETS[0].name))
  const [compareOpen, setCompareOpen] = useState(false)
  const [includeLive, setIncludeLive] = useState(true)
  const [brokerReportOpen, setBrokerReportOpen] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [generatedAt, setGeneratedAt] = useState(() => new Date().toISOString())
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('lenders')
  const [viewMode, setViewMode] = useState<ViewMode>('borrower')
  const [criteriaOverrides, setCriteriaOverrides] = useState<CriteriaOverrides>({})
  const [checkedConditionIdsByProduct, setCheckedConditionIdsByProduct] = useState<
    Partial<Record<ProductKind, string[]>>
  >({})
  const criteriaProvider = useMemo(() => resolveCriteriaProvider(criteriaOverrides), [criteriaOverrides])
  const report = useMemo(() => buildUnderwritingReport(input, criteriaProvider), [criteriaProvider, input])
  const approvalConditions = useMemo(() => buildApprovalConditions(input, report), [input, report])
  const productKind = input.product.product
  const validConditionIds = new Set(approvalConditions.map((item) => item.id))
  const storedCheckedIds = checkedConditionIdsByProduct[productKind]
  const checkedConditionIds = storedCheckedIds?.filter((id) => validConditionIds.has(id)) ?? []
  if (storedCheckedIds?.some((id) => !validConditionIds.has(id))) {
    setCheckedConditionIdsByProduct((current) => {
      const existing = current[productKind]
      if (!existing) {
        return current
      }
      const pruned = existing.filter((id) => validConditionIds.has(id))
      if (pruned.length === existing.length && pruned.every((id, index) => id === existing[index])) {
        return current
      }
      return { ...current, [productKind]: pruned }
    })
  }
  const whatIfInput = useMemo(() => applyWhatIf(input, adjustments), [input, adjustments])
  const whatIfReport = useMemo(() => buildUnderwritingReport(whatIfInput, criteriaProvider), [criteriaProvider, whatIfInput])
  const levers = useMemo(() => tierUnlockLevers(input, criteriaProvider), [criteriaProvider, input])
  const presetName = SAMPLE_PRESETS.find((preset) => preset.id === activePreset)?.name ?? null

  const comparisonScenarios = useMemo(() => {
    const live = createSavedScenario(scenarioName || defaultScenarioName(input, presetName), input, {
      id: 'live-scenario',
      savedAt: generatedAt,
    })
    const selected = includeLive ? [...savedScenarios, live] : savedScenarios
    return selected.slice(0, MAX_SAVED_SCENARIOS)
  }, [generatedAt, includeLive, input, presetName, savedScenarios, scenarioName])
  const comparison = useMemo(
    () => compareScenarios(comparisonScenarios, criteriaProvider),
    [comparisonScenarios, criteriaProvider],
  )
  const canCompare = savedScenarios.length >= 1

  useEffect(() => {
    if (savedScenarios.length === 0) {
      clearSavedScenarios()
      return
    }
    persistSavedScenarios(savedScenarios)
  }, [savedScenarios])

  function toggleCondition(id: string) {
    setCheckedConditionIdsByProduct((current) => {
      const existing = current[productKind] ?? []
      const next = existing.includes(id) ? existing.filter((item) => item !== id) : [...existing, id]
      return { ...current, [productKind]: next }
    })
  }

  function checkAllConditions() {
    setCheckedConditionIdsByProduct((current) => ({
      ...current,
      [productKind]: approvalConditions.map((item) => item.id),
    }))
  }

  function resetConditions() {
    setCheckedConditionIdsByProduct((current) => ({
      ...current,
      [productKind]: [],
    }))
  }

  function resetWhatIf() {
    setAdjustments(EMPTY_WHAT_IF)
  }

  function applyPreset(id: string) {
    const preset = SAMPLE_PRESETS.find((item) => item.id === id)
    if (!preset) {
      return
    }
    setActivePreset(id)
    setInput(preset.input)
    setScenarioName(defaultScenarioName(preset.input, preset.name))
    resetWhatIf()
  }

  function switchProduct(kind: ProductKind) {
    const preset = SAMPLE_PRESETS.find((item) => item.id === activePreset)
    if (preset && preset.input.product.product === kind) {
      setInput(preset.input)
      setScenarioName(defaultScenarioName(preset.input, preset.name))
      resetWhatIf()
      return
    }
    setActivePreset('')
    setInput((current) => {
      const next = isBlankCase(current) ? emptyProductSwitch(kind, current) : defaultProduct(kind, current)
      setScenarioName(defaultScenarioName(next))
      return next
    })
    resetWhatIf()
  }

  function startOver() {
    setActivePreset('')
    setInput(DEFAULT_INPUT)
    setScenarioName(defaultScenarioName(DEFAULT_INPUT))
    resetWhatIf()
    if (savedScenarios.length > 0 && window.confirm('Delete saved scenarios on this device too?')) {
      clearSavedScenarios()
      setSavedScenarios([])
    }
  }

  function deleteSavedData() {
    clearSavedScenarios()
    setSavedScenarios([])
  }

  function applyLever(lever: TierUnlockLever) {
    if (lever.amount <= 0) {
      return
    }
    setAdjustments((current) => {
      if (lever.kind === 'monthly_debt_paydown') {
        return { ...current, monthlyDebtReduction: lever.amount }
      }
      if (lever.kind === 'extra_down_payment') {
        return { ...current, extraDownPayment: lever.amount }
      }
      if (lever.kind === 'annual_income_increase') {
        return { ...current, annualIncomeIncrease: lever.amount }
      }
      return { ...current, creditScoreIncrease: lever.amount }
    })
    setWorkspaceTab('whatif')
  }

  function saveScenario() {
    if (savedScenarios.length >= MAX_SAVED_SCENARIOS) {
      return
    }
    const saved = createSavedScenario(scenarioName, input)
    setSavedScenarios((current) => [...current, saved])
    setScenarioName(defaultScenarioName(input, presetName))
  }

  function loadScenario(id: string) {
    const saved = savedScenarios.find((scenario) => scenario.id === id)
    if (!saved) {
      return
    }
    setInput(cloneUnderwritingInput(saved.input))
    setScenarioName(saved.name)
    setActivePreset('')
    resetWhatIf()
  }

  function deleteScenario(id: string) {
    setSavedScenarios((current) => current.filter((scenario) => scenario.id !== id))
  }

  async function copySummary() {
    const text = formatBrokerSummaryText(scenarioName, input, report, generatedAt, checkedConditionIds)
    try {
      await navigator.clipboard.writeText(text)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
    window.setTimeout(() => setCopyState('idle'), 2000)
  }

  function openBrokerReport() {
    if (!caseReady(input)) {
      return
    }
    setGeneratedAt(new Date().toISOString())
    setBrokerReportOpen(true)
  }

  function printBrokerReport() {
    if (!caseReady(input)) {
      return
    }
    setGeneratedAt(new Date().toISOString())
    setBrokerReportOpen(true)
    window.setTimeout(() => window.print(), 50)
  }

  function exportJson() {
    downloadJson(
      'underwriter-scenarios.json',
      serializeScenarioExport(input, savedScenarios, new Date().toISOString()),
    )
  }

  const housingLimit = criteriaProvider.getTierPolicy(input.product.product, 'A').maxGdsPct ?? 39
  const debtLimit = criteriaProvider.getTierPolicy(input.product.product, 'A').maxTdsPct
  const workspaceTabs: { id: WorkspaceTab; label: string }[] = [
    { id: 'lenders', label: 'Lender Options' },
    { id: 'documents', label: 'Documents Needed' },
    { id: 'whatif', label: 'Test What-Ifs' },
    { id: 'payments', label: input.product.product === 'mortgage' || input.product.product === 'heloc' ? 'Payment & Renewals' : 'Payments' },
    { id: 'compare', label: 'Compare & Print' },
    { id: 'import', label: 'Import / Rules' },
  ]

  return (
    <div className="min-h-screen overflow-x-clip">
      <header className="no-print border-b border-[#cbd5e1] bg-white">
        <div className="mx-auto flex min-h-[72px] w-full max-w-[1152px] items-center justify-between gap-3 px-5 sm:px-0">
          <div className="flex min-w-0 items-center gap-[14px]">
            <img src="/ratio-icon.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0" />
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.015em] text-[#0f2d5c]">Ratio</h1>
            <p className="hidden text-[13px] leading-[19px] text-[#475569] sm:block">Your Underwriter in Your Pocket</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-4">
            {activePreset ? (
              <span className="rounded-[20px] bg-[#eff6ff] px-[10px] py-[5px] text-[13px] font-semibold text-[#1d4ed8]">Sample data</span>
            ) : null}
            <button type="button" className="min-h-[44px] text-[13px] font-semibold text-[#1d4ed8]" onClick={() => openGlossary()}>
              Glossary
            </button>
            <button
              type="button"
              className="min-h-[44px] text-[13px] font-semibold text-[#1d4ed8]"
              onClick={() => setViewMode((current) => (current === 'borrower' ? 'underwriter' : 'borrower'))}
            >
              {viewMode === 'borrower' ? 'Underwriter View' : '← Borrower View'}
            </button>
          </div>
        </div>
      </header>

      {viewMode === 'underwriter' ? (
        <div className="app-disclaimer no-print border-b border-blue-100 bg-blue-50/40">
          <p className="mx-auto max-w-6xl px-4 py-3 text-sm text-blue-950 sm:px-6 lg:px-8">{APP_DISCLAIMER}</p>
        </div>
      ) : null}

      <main className={`mx-auto space-y-6 px-5 py-6 sm:px-0 ${viewMode === 'borrower' ? '' : 'max-w-[1152px]'}`}>
        <div className="no-print" hidden={viewMode !== 'borrower'}>
            <BorrowerFlow
              input={input}
              report={report}
              levers={levers}
              activePreset={activePreset}
              conditions={approvalConditions}
              checkedConditionIds={checkedConditionIds}
              onChange={(next) => {
                setInput(next)
                setScenarioName((current) =>
                  current === defaultScenarioName(input, presetName) ? defaultScenarioName(next) : current,
                )
                resetWhatIf()
              }}
              onSwitchProduct={switchProduct}
              onApplyPreset={applyPreset}
              onStartOver={startOver}
              onPrintSummary={printBrokerReport}
              onToggleCondition={toggleCondition}
              onCheckAllConditions={checkAllConditions}
              onResetConditions={resetConditions}
            />
          </div>
        {viewMode === 'underwriter' ? (
        <div className="no-print space-y-6">
        <UnderwriterOverview
          input={input}
          report={report}
          sampleName={presetName}
          onPrint={printBrokerReport}
          onBack={() => setViewMode('borrower')}
        />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <PersonalDetails
              input={input}
              onChange={(next) => {
                setInput(next)
              }}
            />
            <ProductPicker
              product={input.product}
              activePreset={activePreset}
              onSwitchProduct={switchProduct}
              onApplyPreset={applyPreset}
            />
            <InputForm
              input={input}
              onChange={(next) => {
                setInput(next)
                setScenarioName((current) =>
                  current === defaultScenarioName(input, presetName) ? defaultScenarioName(next) : current,
                )
                resetWhatIf()
              }}
            />
            <CreditImportPanel
              input={input}
              onApply={(next) => {
                setInput(next)
                resetWhatIf()
              }}
            />
            <DebtPayoutPanel
              input={input}
              report={report}
              onChange={(next) => {
                setInput(next)
                resetWhatIf()
              }}
            />
            <CollateralPanel
              input={input}
              report={report}
              onChange={(next) => {
                setInput(next)
              }}
            />
          </div>
          <div className="min-w-0">
            {caseReady(input) ? (
            <VerdictHero
              report={report}
              levers={levers}
              housingLimit={housingLimit}
              debtLimit={debtLimit}
              onApplyLever={applyLever}
            />
            ) : null}
          </div>
        </div>
        </div>
        ) : null}

        {brokerReportOpen ? (
          <BrokerReport
            name={scenarioName || defaultScenarioName(input, presetName)}
            report={report}
            conditions={approvalConditions}
            checkedConditionIds={checkedConditionIds}
            generatedAt={generatedAt}
            visible={brokerReportOpen}
            sampleData={Boolean(activePreset)}
            copyState={copyState}
            onToggleCondition={toggleCondition}
            onCheckAllConditions={checkAllConditions}
            onResetConditions={resetConditions}
            onPrint={printBrokerReport}
            onCopy={() => {
              void copySummary()
            }}
            onExport={exportJson}
            onClose={() => setBrokerReportOpen(false)}
          />
        ) : null}

        {viewMode === 'underwriter' && caseReady(input) ? (
        <section id="workspace" className="no-print min-w-0">
          <label className="mb-3 block text-[13px] font-semibold text-[#0f2d5c] sm:hidden" htmlFor="workspace-tab-select">
            More tools
            <select
              id="workspace-tab-select"
              className="mt-1 min-h-[44px] w-full rounded-[9px] border border-[#475569] bg-white px-3"
              value={workspaceTab}
              onChange={(event) => setWorkspaceTab(event.target.value as WorkspaceTab)}
            >
              {workspaceTabs.map((tab) => (
                <option key={tab.id} value={tab.id}>{tab.label}</option>
              ))}
            </select>
          </label>
          <div className="hidden gap-2 overflow-x-auto pb-1 sm:flex" role="tablist" aria-label="More tools">
            {workspaceTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={workspaceTab === tab.id}
                className={`shrink-0 rounded-full px-3 py-2 text-sm ${
                  workspaceTab === tab.id ? 'bg-forest text-white' : 'border border-line bg-white'
                }`}
                onClick={() => setWorkspaceTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-4 min-w-0" role="tabpanel">
            {workspaceTab === 'lenders' ? (
              <ResultsPanel
                report={report}
                aGdsMax={housingLimit}
                bGdsMax={criteriaProvider.getTierPolicy(input.product.product, 'B').maxGdsPct ?? 50}
                aTdsMax={debtLimit}
                bTdsMax={criteriaProvider.getTierPolicy(input.product.product, 'B').maxTdsPct}
              />
            ) : null}
            {workspaceTab === 'documents' ? (
              <ApprovalConditionsCard
                conditions={approvalConditions}
                checkedIds={checkedConditionIds}
                idPrefix="results"
                onToggle={toggleCondition}
                onCheckAll={checkAllConditions}
                onReset={resetConditions}
              />
            ) : null}
            {workspaceTab === 'whatif' ? (
              <WhatIfExplorer
                before={report}
                after={whatIfReport}
                adjustments={adjustments}
                levers={levers}
                onChange={setAdjustments}
                onApplyLever={applyLever}
                onApplyToProfile={() => {
                  setInput(whatIfInput)
                  setActivePreset('')
                  resetWhatIf()
                }}
                onReset={resetWhatIf}
              />
            ) : null}
            {workspaceTab === 'payments' ? (
              <div className="space-y-6">
                {input.product.product === 'mortgage' ? (
                  <AmortizationMatrix
                    key={`${input.product.purpose}-${input.product.contractAnnualRate}`}
                    input={input}
                  />
                ) : (
                  <section className="rounded-xl border border-line bg-card p-4 shadow-sm">
                    <h2 className="font-serif text-lg">Your payment</h2>
                    <p className="mt-2 text-sm text-muted">
                      The monthly amount in the result above is the payment for this loan. A full renewal comparison is
                      for mortgages, where the rate can change when the term ends.
                    </p>
                  </section>
                )}
                {input.product.product === 'mortgage' || input.product.product === 'heloc' ? (
                  <ClosingCostsPanel report={report} />
                ) : null}
              </div>
            ) : null}
            {workspaceTab === 'compare' ? (
              <div className="space-y-6">
                <ScenarioBar
                  name={scenarioName}
                  saved={savedScenarios}
                  compareOpen={compareOpen}
                  includeLive={includeLive}
                  canCompare={canCompare}
                  onNameChange={setScenarioName}
                  onSave={saveScenario}
                  onLoad={loadScenario}
                  onDelete={deleteScenario}
                  onToggleCompare={() => setCompareOpen((open) => !open)}
                  onToggleLive={setIncludeLive}
                  onOpenReport={openBrokerReport}
                  onClearSavedData={deleteSavedData}
                />
                {compareOpen ? <ScenarioComparison comparison={comparison} /> : null}
              </div>
            ) : null}
            {workspaceTab === 'import' ? (
              <DataSourcesPanel
                input={input}
                overrides={criteriaOverrides}
                provider={criteriaProvider}
                onOverridesChange={setCriteriaOverrides}
                onApplyImport={(next) => {
                  setActivePreset('')
                  setInput(next)
                  setScenarioName(defaultScenarioName(next))
                  resetWhatIf()
                }}
              />
            ) : null}
          </div>
        </section>
        ) : null}

        {viewMode === 'underwriter' && caseReady(input) ? (
        <div className="no-print">
          <Assumptions />
        </div>
        ) : null}
      </main>

      <footer className="no-print border-t border-[#cbd5e1] bg-white">
        <div className="mx-auto flex w-full max-w-[1152px] flex-col gap-2 px-5 pb-[18px] pt-[14px] text-[13px] text-[#475569] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-0">
          <p>Ratio / Your Underwriter in Your Pocket</p>
          <p>Canadian lending estimates · Amounts in Canadian dollars</p>
          <p className="basis-full text-[12px] leading-5" data-testid="footer-logo-disclaimer">
            {LOGO_DISCLAIMER}
          </p>
        </div>
      </footer>
    </div>
  )
}
