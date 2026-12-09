import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpDown, Calculator, Search, SlidersHorizontal } from 'lucide-react';
import {
  EnvironmentFilter,
  FeaturePolicy,
  NavSection,
  TimeframeFilter,
} from '../types/tokenops';
import {
  computeFeatureCost,
  formatCompactNumber,
  formatCurrency,
  getModelById,
} from '../utils/costCalculator';
import { BudgetAlerts } from './BudgetAlerts';
import { ConsumptionTrendChart } from './ConsumptionTrendChart';
import { RoiSimulator } from './RoiSimulator';

interface OverviewLedgerProps {
  companyName: string;
  segmentSummary: string;
  features: FeaturePolicy[];
  envFilter: EnvironmentFilter;
  setEnvFilter: (env: EnvironmentFilter) => void;
  timeframe: TimeframeFilter;
  setTimeframe: (tf: TimeframeFilter) => void;
  blockedLoopTotalUsd: number;
  onNavigate: (section: NavSection) => void;
  onSelectFeatureForRouter: (featureId: string) => void;
}

type SortKey = 'spend' | 'savings' | 'calls' | 'parity';

export const OverviewLedger: React.FC<OverviewLedgerProps> = ({
  companyName,
  segmentSummary,
  features,
  envFilter,
  setEnvFilter,
  timeframe,
  setTimeframe,
  blockedLoopTotalUsd,
  onNavigate,
  onSelectFeatureForRouter,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('spend');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [showRoiSimulator, setShowRoiSimulator] = useState(false);

  const multiplier = timeframe === '7d' ? 0.25 : timeframe === '90d' ? 3 : 1;

  const rows = useMemo(() => {
    return features
      .filter((f) => envFilter === 'all' || f.environment === envFilter)
      .filter((f) => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          f.featureName.toLowerCase().includes(q) ||
          f.workflowType.toLowerCase().includes(q)
        );
      })
      .map((feature) => ({
        feature,
        cost: computeFeatureCost(feature, multiplier),
      }))
      .sort((a, b) => {
        if (sortBy === 'spend') return b.cost.optimizedUsd - a.cost.optimizedUsd;
        if (sortBy === 'savings')
          return b.cost.totalSavingsUsd - a.cost.totalSavingsUsd;
        if (sortBy === 'calls')
          return b.feature.monthlyCalls - a.feature.monthlyCalls;
        return b.feature.qualityParityPct - a.feature.qualityParityPct;
      });
  }, [features, envFilter, searchQuery, sortBy, multiplier]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.baseline += r.cost.baselineUsd;
        acc.optimized += r.cost.optimizedUsd;
        acc.savings += r.cost.totalSavingsUsd;
        acc.routing += r.cost.routingSavingsUsd;
        acc.semantic += r.cost.semanticCacheSavingsUsd;
        acc.prefix += r.cost.prefixCacheSavingsUsd;
        acc.batch += r.cost.batchSavingsUsd;
        acc.calls += r.feature.monthlyCalls * multiplier;
        return acc;
      },
      {
        baseline: 0,
        optimized: 0,
        savings: 0,
        routing: 0,
        semantic: 0,
        prefix: 0,
        batch: 0,
        calls: 0,
      }
    );
  }, [rows, multiplier]);

  const savingsPct =
    totals.baseline > 0 ? (totals.savings / totals.baseline) * 100 : 0;
  const subscriptionCost = 299 * multiplier;
  const roiMultiple =
    subscriptionCost > 0
      ? (totals.savings + blockedLoopTotalUsd * multiplier) / subscriptionCost
      : 0;

  const selectedRow = useMemo(
    () => rows.find((r) => r.feature.id === selectedFeatureId) ?? rows[0] ?? null,
    [rows, selectedFeatureId]
  );

  const waterfallItems = [
    { label: 'Unoptimized Baseline', amount: totals.baseline, type: 'baseline' },
    { label: 'Smart Model Router', amount: -totals.routing, type: 'saving' },
    { label: 'Semantic Cache', amount: -totals.semantic, type: 'saving' },
    { label: 'Prefix Caching', amount: -totals.prefix, type: 'saving' },
    { label: 'Batch Offload', amount: -totals.batch, type: 'saving' },
    { label: 'Net TokenOps Spend', amount: totals.optimized, type: 'net' },
  ];

  const maxBar = Math.max(1, totals.baseline);

  return (
    <div className="space-y-6">
      {/* Workspace Control Strip */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> {segmentSummary}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            AI Spend &amp; Product Margin Ledger
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowRoiSimulator((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Calculator className="h-3.5 w-3.5 text-teal-700" />
            {showRoiSimulator ? 'Hide ROI Simulator' : 'ROI Simulator'}
          </button>

          <div
            role="group"
            aria-label="Environment filter"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1"
          >
            {(['all', 'production', 'staging'] as EnvironmentFilter[]).map((env) => (
              <button
                key={env}
                type="button"
                onClick={() => setEnvFilter(env)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  envFilter === env
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {env === 'all' ? 'All Envs' : env}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Timeframe filter"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1"
          >
            {(['7d', '30d', '90d'] as TimeframeFilter[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  timeframe === tf
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showRoiSimulator && (
        <RoiSimulator initialMonthlySpend={Math.round(totals.baseline)} />
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Unoptimized Baseline</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.baseline)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCompactNumber(totals.calls)} calls <span aria-hidden="true">·</span> Frontier direct
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Net TokenOps Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.optimized)}
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 tabular-nums">
            <ArrowDownRight className="h-3.5 w-3.5" />
            -{savingsPct.toFixed(1)}% vs unoptimized baseline
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Verified Routing &amp; Cache Savings</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(totals.savings)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {roiMultiple.toFixed(1)}x ROI on Growth ($299/mo)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Blocked Loop &amp; Cap Waste</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(blockedLoopTotalUsd * multiplier)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Redis circuit-breakers <span aria-hidden="true">·</span> &lt;5ms overhead
          </p>
        </div>
      </div>

      {/* Consumption Trend Line Chart (Recharts) */}
      <ConsumptionTrendChart
        timeframe={timeframe}
        baselineTotalUsd={totals.baseline}
        optimizedTotalUsd={totals.optimized}
      />

      {/* Savings Breakdown Waterfall + Active Feature Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Optimization Waterfall ({timeframe.toUpperCase()})
              </h2>
              <p className="text-xs text-slate-500">
                Breakdown of gross frontier spend into net runtime cost across 4 levers
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('router')}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Tune Policies
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {waterfallItems.map((item) => {
              const absVal = Math.abs(item.amount);
              const widthPct = Math.max(2, (absVal / maxBar) * 100);
              const barColor =
                item.type === 'baseline'
                  ? 'bg-slate-300'
                  : item.type === 'net'
                  ? 'bg-slate-900'
                  : 'bg-teal-600';

              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span
                      className={`font-mono font-medium tabular-nums ${
                        item.type === 'saving' ? 'text-teal-700' : 'text-slate-900'
                      }`}
                    >
                      {item.type === 'saving'
                        ? `-${formatCurrency(absVal)}`
                        : formatCurrency(absVal)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                    <div
                      className={`h-full rounded-sm transition-all duration-200 ${barColor}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Feature Unit Economics Inspector */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Feature Unit Economics
            </h2>
            {selectedRow && (
              <span className="text-xs text-slate-500">
                {selectedRow.feature.workflowType} <span aria-hidden="true">·</span>{' '}
                {selectedRow.feature.environment}
              </span>
            )}
          </div>

          {selectedRow ? (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {selectedRow.feature.featureName}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Route: {selectedRow.cost.effectiveModelName}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 border-y border-slate-100 py-3">
                <div>
                  <p className="text-xs text-slate-500">
                    Baseline ({selectedRow.feature.unitMetricLabel})
                  </p>
                  <p className="mt-1 font-mono text-base font-medium text-slate-500 line-through tabular-nums">
                    ${selectedRow.cost.unitCostBaselineUsd.toFixed(5)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">
                    Optimized ({selectedRow.feature.unitMetricLabel})
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-teal-700 tabular-nums">
                    ${selectedRow.cost.unitCostOptimizedUsd.toFixed(5)}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Quality Parity (Shadow Eval)</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {selectedRow.feature.qualityParityPct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Avg Token Profile</span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    {selectedRow.feature.avgInputTokens.toLocaleString()} in /{' '}
                    {selectedRow.feature.avgOutputTokens.toLocaleString()} out
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Active Guardrails</span>
                  <span className="text-slate-700">
                    {selectedRow.feature.schemaGuardrail
                      ? 'JSON Schema + Escalation'
                      : 'Pass-through'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectFeatureForRouter(selectedRow.feature.id);
                    onNavigate('router');
                  }}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Edit Routing Policy
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('replay')}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Run Shadow Replay
                </button>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-slate-500">
              No features match the current environment or search filter.
            </div>
          )}
        </div>
      </div>

      {/* High-Density Feature Attribution Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Feature-Level Cost Attribution
            </h2>
            <p className="text-xs text-slate-500">
              Click any row to inspect unit economics via x-tokenops-feature tags
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter features..."
                className="w-48 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </label>

            <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Sort features"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="spend">Sort: Net Spend</option>
                <option value="savings">Sort: Savings</option>
                <option value="calls">Sort: Call Volume</option>
                <option value="parity">Sort: Quality Parity</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Feature / Workflow</th>
                <th className="px-4 py-2.5 font-medium">Active Route</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  <span className="inline-flex items-center gap-1">
                    Calls <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-4 py-2.5 text-right font-medium">Baseline</th>
                <th className="px-4 py-2.5 text-right font-medium">Net Spend</th>
                <th className="px-4 py-2.5 text-right font-medium">Saved</th>
                <th className="px-5 py-2.5 text-right font-medium">Quality Parity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No matching features found. Clear your search filter to restore all workloads.
                  </td>
                </tr>
              ) : (
                rows.map(({ feature, cost }) => {
                  const isSelected = selectedRow?.feature.id === feature.id;
                  const baselineModel = getModelById(feature.baselineModelId);
                  const targetModel = getModelById(feature.targetModelId);
                  const savedPct =
                    cost.baselineUsd > 0
                      ? (cost.totalSavingsUsd / cost.baselineUsd) * 100
                      : 0;

                  return (
                    <tr
                      key={feature.id}
                      onClick={() => setSelectedFeatureId(feature.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">
                          {feature.featureName}
                        </div>
                        <div className="text-slate-500">
                          {feature.workflowType} <span aria-hidden="true">·</span>{' '}
                          {feature.environment}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {feature.smartRoutingEnabled &&
                        targetModel.id !== baselineModel.id ? (
                          <span>
                            {targetModel.name}{' '}
                            <span className="text-slate-400">
                              (esc: {baselineModel.name})
                            </span>
                          </span>
                        ) : (
                          <span>{baselineModel.name}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCompactNumber(feature.monthlyCalls * multiplier)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-500 tabular-nums">
                        {formatCurrency(cost.baselineUsd)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(cost.optimizedUsd)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-teal-700 tabular-nums">
                        {formatCurrency(cost.totalSavingsUsd)} ({savedPct.toFixed(0)}%)
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-800 tabular-nums">
                        {feature.qualityParityPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly Spend & Budget Alerts + Notification Activity Log */}
      <BudgetAlerts
        currentMonthlySpend={Math.round(totals.optimized / multiplier)}
      />
    </div>
  );
};
