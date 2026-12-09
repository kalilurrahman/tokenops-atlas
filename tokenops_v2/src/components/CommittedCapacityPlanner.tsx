import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Copy, Plus, Sparkles } from 'lucide-react';
import { FeaturePolicy } from '../types/tokenops';
import { formatCompactNumber, formatCurrency } from '../utils/costCalculator';

interface CommittedCapacityPlannerProps {
  companyName: string;
  features: FeaturePolicy[];
}

type ProviderKey = 'openai' | 'azure' | 'anthropic' | 'vertex';
type TermKey = '1m' | '1y';

interface ProviderPlan {
  id: ProviderKey;
  label: string;
  unitName: string;
  modelLabel: string;
  tpmPerUnit: number;
  monthlyPrice1m: number;
  monthlyPrice1y: number;
  paygCostPer1MWeighted: number;
  regionDefault: string;
}

const PROVIDER_PLANS: Record<ProviderKey, ProviderPlan> = {
  openai: {
    id: 'openai',
    label: 'OpenAI Scale Tier',
    unitName: 'Scale Unit (100k TPM)',
    modelLabel: 'gpt-4o / gpt-4.1',
    tpmPerUnit: 100_000,
    monthlyPrice1m: 2_350,
    monthlyPrice1y: 1_820,
    paygCostPer1MWeighted: 6.2,
    regionDefault: 'us-east-1',
  },
  azure: {
    id: 'azure',
    label: 'Azure OpenAI PTU',
    unitName: '100 PTU Block',
    modelLabel: 'gpt-4o-global-ptu',
    tpmPerUnit: 120_000,
    monthlyPrice1m: 2_950,
    monthlyPrice1y: 2_190,
    paygCostPer1MWeighted: 6.4,
    regionDefault: 'eastus2',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Provisioned',
    unitName: 'Priority Block (100k TPM)',
    modelLabel: 'claude-3.5-sonnet',
    tpmPerUnit: 100_000,
    monthlyPrice1m: 2_680,
    monthlyPrice1y: 2_050,
    paygCostPer1MWeighted: 7.4,
    regionDefault: 'us-west-2',
  },
  vertex: {
    id: 'vertex',
    label: 'Vertex AI Provisioned',
    unitName: 'GSU Block (150k TPM)',
    modelLabel: 'gemini-2.5-pro',
    tpmPerUnit: 150_000,
    monthlyPrice1m: 1_920,
    monthlyPrice1y: 1_440,
    paygCostPer1MWeighted: 4.5,
    regionDefault: 'us-central1',
  },
};

// Realistic 24-hour enterprise B2B SaaS diurnal traffic curve (UTC)
const DIURNAL_FACTORS = [
  0.34, 0.31, 0.29, 0.28, 0.30, 0.36, 0.48, 0.64,
  0.82, 0.94, 1.00, 0.98, 0.92, 0.96, 1.04, 1.08,
  1.02, 0.91, 0.78, 0.65, 0.54, 0.46, 0.40, 0.36,
];

interface ActiveReservation {
  id: string;
  provider: string;
  model: string;
  region: string;
  units: number;
  unitLabel: string;
  term: '1-Month' | '1-Year';
  monthlyCommitUsd: number;
  utilizationPct: number;
  renewsOn: string;
  autoRenew: boolean;
}

export const CommittedCapacityPlanner: React.FC<CommittedCapacityPlannerProps> = ({
  companyName,
  features,
}) => {
  const [providerKey, setProviderKey] = useState<ProviderKey>('openai');
  const [term, setTerm] = useState<TermKey>('1y');
  const [committedUnits, setCommittedUnits] = useState<number>(4);
  const [policyFormat, setPolicyFormat] = useState<'yaml' | 'json'>('yaml');
  const [copiedPolicy, setCopiedPolicy] = useState(false);

  const [reservations, setReservations] = useState<ActiveReservation[]>([
    {
      id: 'res-1',
      provider: 'OpenAI Scale Tier',
      model: 'gpt-4o',
      region: 'us-east-1',
      units: 3,
      unitLabel: '300k TPM',
      term: '1-Year',
      monthlyCommitUsd: 5_460,
      utilizationPct: 86.4,
      renewsOn: '2027-04-01',
      autoRenew: true,
    },
    {
      id: 'res-2',
      provider: 'Anthropic Provisioned',
      model: 'claude-3.5-sonnet',
      region: 'us-west-2',
      units: 2,
      unitLabel: '200k TPM',
      term: '1-Month',
      monthlyCommitUsd: 5_360,
      utilizationPct: 79.1,
      renewsOn: '2027-01-01',
      autoRenew: false,
    },
    {
      id: 'res-3',
      provider: 'Vertex AI Provisioned',
      model: 'gemini-2.5-pro',
      region: 'us-central1',
      units: 2,
      unitLabel: '300k TPM',
      term: '1-Year',
      monthlyCommitUsd: 2_880,
      utilizationPct: 91.2,
      renewsOn: '2027-08-15',
      autoRenew: true,
    },
  ]);

  const plan = PROVIDER_PLANS[providerKey];

  // Derive realistic enterprise peak TPM scaled from active workspace volume
  const { peakTpm, maxUnitsSlider } = useMemo(() => {
    const monthlyTokens = features.reduce(
      (sum, f) => sum + f.monthlyCalls * (f.avgInputTokens + f.avgOutputTokens),
      0
    );
    const avgTpm = Math.max(220_000, monthlyTokens / (30 * 24 * 60) * 18);
    const peak = Math.round(avgTpm * 1.55);
    const maxUnits = Math.max(8, Math.ceil((peak * 1.25) / plan.tpmPerUnit));
    return { peakTpm: peak, maxUnitsSlider: maxUnits };
  }, [features, plan.tpmPerUnit]);

  const effectiveUnits = Math.min(committedUnits, maxUnitsSlider);
  const committedTpm = effectiveUnits * plan.tpmPerUnit;
  const unitPrice = term === '1y' ? plan.monthlyPrice1y : plan.monthlyPrice1m;

  const simulation = useMemo(() => {
    const hourlyData = DIURNAL_FACTORS.map((factor, hour) => {
      const demandTpm = Math.round((peakTpm / 1.08) * factor);
      const coveredTpm = Math.min(demandTpm, committedTpm);
      const spilloverTpm = Math.max(0, demandTpm - committedTpm);
      const idleTpm = Math.max(0, committedTpm - demandTpm);

      return {
        hourLabel: `${String(hour).padStart(2, '0')}:00`,
        demandK: Math.round(demandTpm / 1000),
        coveredK: Math.round(coveredTpm / 1000),
        spilloverK: Math.round(spilloverTpm / 1000),
        demandTpm,
        coveredTpm,
        spilloverTpm,
        idleTpm,
      };
    });

    const totalMonthlyTokens =
      hourlyData.reduce((sum, h) => sum + h.demandTpm * 60, 0) * 30;
    const coveredMonthlyTokens =
      hourlyData.reduce((sum, h) => sum + h.coveredTpm * 60, 0) * 30;
    const spilloverMonthlyTokens =
      hourlyData.reduce((sum, h) => sum + h.spilloverTpm * 60, 0) * 30;
    const totalCommittedCapacityTokens = committedTpm * 60 * 24 * 30;

    const paygOnlyCost = (totalMonthlyTokens / 1_000_000) * plan.paygCostPer1MWeighted;
    const committedFixedCost = effectiveUnits * unitPrice;
    const spilloverCost =
      (spilloverMonthlyTokens / 1_000_000) * plan.paygCostPer1MWeighted;
    const hybridCost = committedFixedCost + spilloverCost;
    const monthlySavings = paygOnlyCost - hybridCost;
    const savingsPct = paygOnlyCost > 0 ? (monthlySavings / paygOnlyCost) * 100 : 0;

    const utilizationPct =
      totalCommittedCapacityTokens > 0
        ? (coveredMonthlyTokens / totalCommittedCapacityTokens) * 100
        : 0;
    const coveredSharePct =
      totalMonthlyTokens > 0 ? (coveredMonthlyTokens / totalMonthlyTokens) * 100 : 0;
    const spilloverSharePct = 100 - coveredSharePct;

    return {
      hourlyData,
      totalMonthlyTokens,
      paygOnlyCost,
      committedFixedCost,
      spilloverCost,
      hybridCost,
      monthlySavings,
      savingsPct,
      utilizationPct,
      coveredSharePct,
      spilloverSharePct,
    };
  }, [peakTpm, committedTpm, effectiveUnits, unitPrice, plan.paygCostPer1MWeighted]);

  const handleAutoOptimize = () => {
    let bestUnits = 0;
    let lowestCost = Number.POSITIVE_INFINITY;

    for (let u = 0; u <= maxUnitsSlider; u += 1) {
      const capTpm = u * plan.tpmPerUnit;
      const spilloverTokens =
        DIURNAL_FACTORS.reduce((sum, factor) => {
          const demandTpm = Math.round((peakTpm / 1.08) * factor);
          return sum + Math.max(0, demandTpm - capTpm) * 60;
        }, 0) * 30;

      const cost =
        u * unitPrice + (spilloverTokens / 1_000_000) * plan.paygCostPer1MWeighted;
      if (cost < lowestCost) {
        lowestCost = cost;
        bestUnits = u;
      }
    }

    setCommittedUnits(bestUnits);
  };

  const handleStageCommitment = () => {
    if (effectiveUnits === 0) return;
    setReservations((prev) => [
      {
        id: `res-${Date.now()}`,
        provider: plan.label,
        model: plan.modelLabel,
        region: plan.regionDefault,
        units: effectiveUnits,
        unitLabel: `${formatCompactNumber(committedTpm)} TPM`,
        term: term === '1y' ? '1-Year' : '1-Month',
        monthlyCommitUsd: effectiveUnits * unitPrice,
        utilizationPct: Number(simulation.utilizationPct.toFixed(1)),
        renewsOn: term === '1y' ? '2027-12-08' : '2027-01-08',
        autoRenew: true,
      },
      ...prev,
    ]);
  };

  const handleToggleAutoRenew = (id: string) => {
    setReservations((prev) =>
      prev.map((r) => (r.id === id ? { ...r, autoRenew: !r.autoRenew } : r))
    );
  };

  const spilloverSnippet = useMemo(() => {
    if (policyFormat === 'yaml') {
      return `apiVersion: tokenops.atlas/v1
kind: ProvisionedSpilloverPolicy
metadata:
  workspace: "${companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}"
  provider: "${plan.id}"
spec:
  primaryCapacity:
    mode: provisioned_throughput
    model: "${plan.modelLabel}"
    region: "${plan.regionDefault}"
    reservedTpm: ${committedTpm}
    term: "${term === '1y' ? '1-year' : '1-month'}"
  spilloverTrigger:
    onHttpStatus: [429, 503]
    queueWaitMsThreshold: 180
    utilizationWaterlinePct: 96
  overflowPool:
    mode: pay_as_you_go
    model: "${plan.modelLabel}"
    maxBurstMultiplier: 2.5
    tagHeader: "x-tokenops-billing-pool=payg-spillover"`;
    }
    return JSON.stringify(
      {
        policy: 'ProvisionedSpilloverPolicy',
        workspace: companyName,
        provider: plan.label,
        primaryCapacity: {
          mode: 'provisioned_throughput',
          model: plan.modelLabel,
          region: plan.regionDefault,
          reservedTpm: committedTpm,
          commitmentTerm: term === '1y' ? '1-Year' : '1-Month',
        },
        spilloverTrigger: {
          onHttpStatus: [429, 503],
          queueWaitMsThreshold: 180,
          utilizationWaterlinePct: 96,
        },
        overflowPool: {
          mode: 'pay_as_you_go',
          maxBurstMultiplier: 2.5,
        },
      },
      null,
      2
    );
  }, [policyFormat, companyName, plan, committedTpm, term]);

  const handleCopyPolicy = () => {
    navigator.clipboard?.writeText(spilloverSnippet).catch(() => {});
    setCopiedPolicy(true);
    setTimeout(() => setCopiedPolicy(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Provisioned Throughput &amp; Hybrid Spillover FinOps
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Committed Capacity &amp; PTU Planner
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Size Provisioned Throughput Units (PTU) and Scale Tier commitments against your 24-hour diurnal demand curve, automatically spilling peak bursts to pay-as-you-go with zero 429 errors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoOptimize}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Optimize Waterline
          </button>
          <button
            type="button"
            onClick={handleStageCommitment}
            disabled={effectiveUnits === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Stage Reservation
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">100% Pay-As-You-Go Cost</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(simulation.paygOnlyCost)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCompactNumber(simulation.totalMonthlyTokens)} weighted tokens / mo
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Hybrid PTU + Spillover Cost</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(simulation.hybridCost)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Commit {formatCurrency(simulation.committedFixedCost)} <span aria-hidden="true">·</span> Burst {formatCurrency(simulation.spilloverCost)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Projected Net Savings</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              simulation.monthlySavings >= 0 ? 'text-teal-700' : 'text-red-700'
            }`}
          >
            {simulation.monthlySavings >= 0 ? '+' : ''}
            {formatCurrency(simulation.monthlySavings)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {simulation.savingsPct >= 0
              ? `${simulation.savingsPct.toFixed(1)}% reduction · ${formatCurrency(simulation.monthlySavings * 12)}/yr`
              : 'Over-provisioned — lower waterline'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Commitment Utilization</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {simulation.utilizationPct.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {simulation.coveredSharePct.toFixed(0)}% base covered <span aria-hidden="true">·</span> {simulation.spilloverSharePct.toFixed(0)}% burst
          </p>
        </div>
      </div>

      {/* Main Simulator: Controls + 24-Hour Diurnal Curve */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Provider capacity tier"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            {(Object.keys(PROVIDER_PLANS) as ProviderKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setProviderKey(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  providerKey === key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {PROVIDER_PLANS[key].label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Reservation term"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              onClick={() => setTerm('1m')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                term === '1m'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1-Month Flex
            </button>
            <button
              type="button"
              onClick={() => setTerm('1y')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                term === '1y'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1-Year Reserved
            </button>
          </div>
        </div>

        {/* Waterline Slider */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="ptu-slider" className="font-medium text-slate-700">
                Committed Capacity Waterline ({plan.unitName})
              </label>
              <span className="font-mono font-semibold text-teal-700 tabular-nums">
                {effectiveUnits} units · {Math.round(committedTpm / 1000).toLocaleString()}k TPM
              </span>
            </div>
            <input
              id="ptu-slider"
              type="range"
              min={0}
              max={maxUnitsSlider}
              step={1}
              value={effectiveUnits}
              onChange={(e) => setCommittedUnits(Number(e.target.value))}
              className="w-full accent-teal-700 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
              <span>0 (100% PAYG)</span>
              <span>Peak: {Math.round(peakTpm / 1000).toLocaleString()}k TPM</span>
              <span>{maxUnitsSlider} units</span>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0 text-xs">
            <div>
              <p className="text-slate-500">Unit Commitment Rate</p>
              <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(unitPrice)} / mo per block
              </p>
            </div>
            <div>
              <p className="text-slate-500">Target Model &amp; Region</p>
              <p className="mt-0.5 font-mono font-medium text-slate-900">
                {plan.modelLabel} · {plan.regionDefault}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Break-Even Utilization</p>
              <p className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                {term === '1y' ? '61.5%' : '76.0%'} hourly avg
              </p>
            </div>
          </div>
        </div>

        {/* 24-Hour Stacked Demand vs Waterline Chart */}
        <div className="pt-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              24-Hour Diurnal Traffic Profile vs. Provisioned Waterline (k TPM)
            </h2>
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span>Committed Base (Teal)</span>
              <span aria-hidden="true">·</span>
              <span>PAYG Peak Spillover (Amber)</span>
              <span aria-hidden="true">·</span>
              <span>Dashed Line = Reserved TPM Cap</span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={simulation.hourlyData}
                margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="hourLabel"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                  interval={2}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v}k`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    `${Number(value).toLocaleString()}k TPM`,
                    name === 'coveredK' ? 'Committed Base' : 'PAYG Burst Spillover',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="coveredK"
                  stackId="1"
                  stroke="#0f766e"
                  fill="#0d9488"
                  fillOpacity={0.22}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="spilloverK"
                  stackId="1"
                  stroke="#d97706"
                  fill="#f59e0b"
                  fillOpacity={0.2}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                {committedTpm > 0 && (
                  <ReferenceLine
                    y={Math.round(committedTpm / 1000)}
                    stroke="#0f172a"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Waterline (${Math.round(committedTpm / 1000)}k TPM)`,
                      position: 'insideTopRight',
                      fill: '#0f172a',
                      fontSize: 11,
                    }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Active Commitments Ledger + Spillover Policy Export */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Active Reservation Portfolio
            </h2>
            <p className="text-xs text-slate-500">
              Live provisioned blocks tracked across cloud providers and regions
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Provider / Model</th>
                  <th className="px-3 py-2.5 font-medium">Capacity</th>
                  <th className="px-3 py-2.5 text-right font-medium">Commit / mo</th>
                  <th className="px-3 py-2.5 text-right font-medium">Utilization</th>
                  <th className="px-4 py-2.5 text-right font-medium">Auto-Renew</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.map((res) => (
                  <tr key={res.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">{res.provider}</div>
                      <div className="text-slate-500 font-mono text-[11px]">
                        {res.model} · {res.region} · {res.term}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-700 tabular-nums">
                      {res.unitLabel}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(res.monthlyCommitUsd)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono font-medium tabular-nums ${
                        res.utilizationPct >= 75 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {res.utilizationPct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleAutoRenew(res.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          res.autoRenew
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {res.autoRenew ? 'Enabled' : 'Manual'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Spillover Policy Export */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                PTU-First Spillover Config
              </h2>
              <p className="text-xs text-slate-500">
                Zero-429 gateway policy for GitOps deployment
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {(['yaml', 'json'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setPolicyFormat(fmt)}
                  className={`rounded px-2.5 py-1 text-xs font-medium uppercase whitespace-nowrap shrink-0 ${
                    policyFormat === fmt
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <pre className="mt-3 flex-1 overflow-x-auto rounded-md bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
            <code>{spilloverSnippet}</code>
          </pre>

          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Routes to PAYG if PTU queue &gt; 180ms
            </span>
            <button
              type="button"
              onClick={handleCopyPolicy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedPolicy ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Config
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
