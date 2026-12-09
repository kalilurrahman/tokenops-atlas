import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { PROMPT_RECORDS } from '../data/mockData';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import { getModelById } from '../utils/costCalculator';

interface ModelDriftMonitorProps {
  companyName: string;
  features: FeaturePolicy[];
  onNavigate: (section: NavSection) => void;
}

type DriftInjectionKey = 'none' | 'verbosity_spike' | 'latency_degradation' | 'schema_regression';

interface MonitoredBinding {
  id: string;
  promptName: string;
  registryVersion: string;
  canaryVersion: string;
  modelName: string;
  provider: string;
  baselineQualityPct: number;
  liveQualityPct: number;
  baselineLatencyMs: number;
  liveLatencyMs: number;
  baselineSchemaPct: number;
  liveSchemaPct: number;
  baselineTokens: number;
  liveTokens: number;
  prNumber: string;
}

interface DriftIncidentEvent {
  id: string;
  timestamp: string;
  promptName: string;
  metric: string;
  deltaLabel: string;
  actionTaken: string;
}

export const ModelDriftMonitor: React.FC<ModelDriftMonitorProps> = ({
  companyName,
  features,
  onNavigate,
}) => {
  // Drift alert threshold controls
  const [qualityTolerancePct, setQualityTolerancePct] = useState(2.5);
  const [latencyTolerancePct, setLatencyTolerancePct] = useState(25);
  const [schemaFloorPct, setSchemaFloorPct] = useState(98.0);

  const [injectionMode, setInjectionMode] = useState<DriftInjectionKey>('none');
  const [remediatedIds, setRemediatedIds] = useState<Record<string, boolean>>({});
  const [acknowledgedIds, setAcknowledgedIds] = useState<Record<string, boolean>>({});
  const [selectedBindingId, setSelectedBindingId] = useState<string>(PROMPT_RECORDS[0].id);
  const [chartMetric, setChartMetric] = useState<'quality' | 'latency'>('quality');

  const [incidentLog, setIncidentLog] = useState<DriftIncidentEvent[]>([
    {
      id: 'inc-1',
      timestamp: 'Today 08:12 UTC',
      promptName: 'Helpdesk Draft Copilot (v2.1)',
      metric: 'P95 Latency',
      deltaLabel: '+34% vs Registry SLA',
      actionTaken: 'Alert dispatched to #ai-observability',
    },
    {
      id: 'inc-2',
      timestamp: 'Yesterday 19:45 UTC',
      promptName: 'Inbound Ticket Triage (v1.4)',
      metric: 'Schema Pass Rate',
      deltaLabel: '-1.9% on gemini-2.5-flash',
      actionTaken: 'Auto-reverted to canary v1.5-prefix-opt',
    },
  ]);

  // Build baseline expectations directly from Prompt Registry + active scenario features
  const monitoredBindings = useMemo<MonitoredBinding[]>(() => {
    const registryRows: MonitoredBinding[] = PROMPT_RECORDS.map((rec, idx) => {
      const matchedFeature =
        features.find(
          (f) => f.featureName.toLowerCase() === rec.featureName.toLowerCase()
        ) ?? features[idx % Math.max(1, features.length)];

      const activeModel = matchedFeature
        ? getModelById(
            matchedFeature.smartRoutingEnabled
              ? matchedFeature.targetModelId
              : matchedFeature.baselineModelId
          )
        : getModelById('gpt-4o-mini');

      const baselineQuality = matchedFeature ? matchedFeature.qualityParityPct : 98.4;
      const baselineLatency = Math.round(activeModel.avgLatencyMs * 1.15);
      const baselineSchema = rec.schemaPassRate;
      const baselineTokens = rec.optimizedTokens;

      // Default subtle real-world drift so users immediately see an actionable alert on Helpdesk Draft Copilot
      let qualityDrop = idx === 1 ? 3.2 : idx === 0 ? 0.6 : 0.4;
      let latencyMult = idx === 1 ? 1.34 : idx === 2 ? 1.12 : 1.04;
      let schemaDrop = idx === 1 ? 1.4 : 0.2;
      let tokenMult = idx === 1 ? 1.11 : 1.02;

      if (injectionMode === 'verbosity_spike' && idx === 0) {
        qualityDrop = 2.9;
        latencyMult = 1.42;
        tokenMult = 1.39;
      } else if (injectionMode === 'latency_degradation' && idx === 2) {
        latencyMult = 1.58;
        qualityDrop = 1.8;
      } else if (injectionMode === 'schema_regression') {
        if (idx === 0) {
          schemaDrop = 5.2;
          qualityDrop = 4.6;
        }
      }

      if (remediatedIds[rec.id]) {
        qualityDrop = 0.2;
        latencyMult = 1.02;
        schemaDrop = 0.0;
        tokenMult = 1.0;
      }

      return {
        id: rec.id,
        promptName: rec.featureName,
        registryVersion: rec.activeVersion,
        canaryVersion: rec.canaryVersion,
        modelName: activeModel.name,
        provider: activeModel.provider,
        baselineQualityPct: baselineQuality,
        liveQualityPct: Number(Math.max(70, baselineQuality - qualityDrop).toFixed(1)),
        baselineLatencyMs: baselineLatency,
        liveLatencyMs: Math.round(baselineLatency * latencyMult),
        baselineSchemaPct: baselineSchema,
        liveSchemaPct: Number(Math.max(80, baselineSchema - schemaDrop).toFixed(1)),
        baselineTokens,
        liveTokens: Math.round(baselineTokens * tokenMult),
        prNumber: rec.prNumber,
      };
    });

    // Include remaining workspace features not explicitly listed in PROMPT_RECORDS
    const existingNames = new Set(
      registryRows.map((r) => r.promptName.toLowerCase())
    );
    const extraRows: MonitoredBinding[] = features
      .filter((f) => !existingNames.has(f.featureName.toLowerCase()))
      .slice(0, 3)
      .map((f, idx) => {
        const activeModel = getModelById(
          f.smartRoutingEnabled ? f.targetModelId : f.baselineModelId
        );
        const baseLat = Math.round(activeModel.avgLatencyMs * 1.15);
        const isRemediated = remediatedIds[f.id];
        let latMult = idx === 0 ? 1.29 : 1.05;
        let qDrop = idx === 0 ? 2.1 : 0.4;
        let sDrop = 0.3;

        if (injectionMode === 'latency_degradation' && idx === 0) {
          latMult = 1.62;
          qDrop = 3.4;
        }
        if (isRemediated) {
          latMult = 1.01;
          qDrop = 0.1;
          sDrop = 0;
        }

        return {
          id: f.id,
          promptName: f.featureName,
          registryVersion: 'v1.0',
          canaryVersion: 'v1.1-canary',
          modelName: activeModel.name,
          provider: activeModel.provider,
          baselineQualityPct: f.qualityParityPct,
          liveQualityPct: Number((f.qualityParityPct - qDrop).toFixed(1)),
          baselineLatencyMs: baseLat,
          liveLatencyMs: Math.round(baseLat * latMult),
          baselineSchemaPct: 99.4,
          liveSchemaPct: Number((99.4 - sDrop).toFixed(1)),
          baselineTokens: f.avgInputTokens,
          liveTokens: Math.round(f.avgInputTokens * (latMult > 1.25 ? 1.18 : 1.01)),
          prNumber: `PR #${510 + idx}`,
        };
      });

    return [...registryRows, ...extraRows];
  }, [features, injectionMode, remediatedIds]);

  const evaluatedBindings = useMemo(() => {
    return monitoredBindings.map((b) => {
      const qualityDelta = Number((b.liveQualityPct - b.baselineQualityPct).toFixed(1));
      const latencyDeltaPct =
        b.baselineLatencyMs > 0
          ? ((b.liveLatencyMs - b.baselineLatencyMs) / b.baselineLatencyMs) * 100
          : 0;
      const schemaBreach = b.liveSchemaPct < schemaFloorPct;
      const qualityBreach = -qualityDelta > qualityTolerancePct;
      const latencyBreach = latencyDeltaPct > latencyTolerancePct;

      const breachCount =
        (schemaBreach ? 1 : 0) + (qualityBreach ? 1 : 0) + (latencyBreach ? 1 : 0);

      const severity: 'Critical Drift' | 'Warning' | 'Nominal' =
        schemaBreach || breachCount >= 2 || -qualityDelta > qualityTolerancePct * 1.4
          ? 'Critical Drift'
          : breachCount === 1
          ? 'Warning'
          : 'Nominal';

      return {
        ...b,
        qualityDelta,
        latencyDeltaPct,
        schemaBreach,
        qualityBreach,
        latencyBreach,
        severity,
        acknowledged: Boolean(acknowledgedIds[b.id]),
      };
    });
  }, [
    monitoredBindings,
    qualityTolerancePct,
    latencyTolerancePct,
    schemaFloorPct,
    acknowledgedIds,
  ]);

  const selectedBinding =
    evaluatedBindings.find((b) => b.id === selectedBindingId) ??
    evaluatedBindings[0];

  const kpis = useMemo(() => {
    const criticalCount = evaluatedBindings.filter(
      (b) => b.severity === 'Critical Drift'
    ).length;
    const warningCount = evaluatedBindings.filter(
      (b) => b.severity === 'Warning'
    ).length;
    const avgQualityDelta =
      evaluatedBindings.reduce((s, b) => s + b.qualityDelta, 0) /
      Math.max(1, evaluatedBindings.length);
    const avgLatencyDeltaPct =
      evaluatedBindings.reduce((s, b) => s + b.latencyDeltaPct, 0) /
      Math.max(1, evaluatedBindings.length);
    const avgSchema =
      evaluatedBindings.reduce((s, b) => s + b.liveSchemaPct, 0) /
      Math.max(1, evaluatedBindings.length);

    return {
      totalAlerts: criticalCount + warningCount,
      criticalCount,
      warningCount,
      avgQualityDelta,
      avgLatencyDeltaPct,
      avgSchema,
    };
  }, [evaluatedBindings]);

  // 14-day rolling comparison series for selected binding
  const trendData = useMemo(() => {
    if (!selectedBinding) return [];
    return Array.from({ length: 14 }, (_, idx) => {
      const dayLabel = idx === 13 ? 'Today' : `D-${13 - idx}`;
      const ramp = idx < 9 ? 0.08 * Math.sin(idx) : (idx - 8) / 5;
      const liveQ = Number(
        (
          selectedBinding.baselineQualityPct +
          selectedBinding.qualityDelta * Math.max(0, ramp)
        ).toFixed(2)
      );
      const liveL = Math.round(
        selectedBinding.baselineLatencyMs +
          (selectedBinding.liveLatencyMs - selectedBinding.baselineLatencyMs) *
            Math.max(0, ramp)
      );
      return {
        day: dayLabel,
        liveQuality: liveQ,
        baselineQuality: selectedBinding.baselineQualityPct,
        liveLatency: liveL,
        baselineLatency: selectedBinding.baselineLatencyMs,
      };
    });
  }, [selectedBinding]);

  const handleInjectDrift = (mode: DriftInjectionKey) => {
    setRemediatedIds({});
    setAcknowledgedIds({});
    setInjectionMode(mode);
    if (mode !== 'none') {
      const now = new Date();
      const ts = `Today ${String(now.getUTCHours()).padStart(2, '0')}:${String(
        now.getUTCMinutes()
      ).padStart(2, '0')} UTC`;
      const labels: Record<Exclude<DriftInjectionKey, 'none'>, [string, string, string]> = {
        verbosity_spike: [
          'Inbound Ticket Triage (v1.4)',
          'Token Verbosity & Latency',
          '+39% output tokens, +42% latency',
        ],
        latency_degradation: [
          'Clause & Entity Extraction (v3.0)',
          'P95 Provider Latency',
          '+58% above Prompt Registry SLA',
        ],
        schema_regression: [
          'Inbound Ticket Triage (v1.4)',
          'JSON Schema Compliance',
          '-5.2% schema failures detected',
        ],
      };
      const [promptName, metric, deltaLabel] = labels[mode];
      setIncidentLog((prev) => [
        {
          id: `inc-${Date.now()}`,
          timestamp: ts,
          promptName,
          metric,
          deltaLabel,
          actionTaken: 'Live drift alert fired via Observability hook',
        },
        ...prev,
      ]);
    }
  };

  const handleRemediate = (binding: (typeof evaluatedBindings)[number]) => {
    setRemediatedIds((prev) => ({ ...prev, [binding.id]: true }));
    const now = new Date();
    const ts = `Today ${String(now.getUTCHours()).padStart(2, '0')}:${String(
      now.getUTCMinutes()
    ).padStart(2, '0')} UTC`;
    setIncidentLog((prev) => [
      {
        id: `inc-${Date.now()}`,
        timestamp: ts,
        promptName: `${binding.promptName} (${binding.registryVersion})`,
        metric: 'Auto-Fallback & Pin',
        deltaLabel: `Restored to ${binding.canaryVersion}`,
        actionTaken: 'Pinned fallback snapshot — metrics nominal',
      },
      ...prev,
    ]);
  };

  const handleAcknowledge = (id: string) => {
    setAcknowledgedIds((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Observability &amp; Prompt Registry SLA Guard
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Model Drift Monitor
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Continuously compares live production latency, quality parity, and JSON schema adherence against golden baselines defined in your Prompt Registry to catch silent upstream model regressions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('prompts')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Prompt Registry Baselines
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setInjectionMode('none');
              setRemediatedIds({});
              setAcknowledgedIds({});
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Telemetry
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Drift Alerts</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.criticalCount > 0
                ? 'text-red-700'
                : kpis.warningCount > 0
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {kpis.totalAlerts}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {kpis.criticalCount} critical <span aria-hidden="true">·</span> {kpis.warningCount} warning
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Mean Quality Delta</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.avgQualityDelta < -qualityTolerancePct
                ? 'text-red-700'
                : 'text-slate-900'
            }`}
          >
            {kpis.avgQualityDelta >= 0 ? '+' : ''}
            {kpis.avgQualityDelta.toFixed(2)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            vs. Prompt Registry eval floor (±{qualityTolerancePct.toFixed(1)}%)
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Mean P95 Latency Drift</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.avgLatencyDeltaPct > latencyTolerancePct
                ? 'text-amber-700'
                : 'text-slate-900'
            }`}
          >
            +{kpis.avgLatencyDeltaPct.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Alert ceiling: +{latencyTolerancePct}% over baseline
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Live Schema Compliance</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.avgSchema < schemaFloorPct ? 'text-red-700' : 'text-teal-700'
            }`}
          >
            {kpis.avgSchema.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Registry floor: {schemaFloorPct.toFixed(1)}% across {evaluatedBindings.length} prompts
          </p>
        </div>
      </div>

      {/* Drift Alert Thresholds + Upstream Regression Simulator */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Baseline Alert Thresholds &amp; Regression Drills
            </h2>
            <p className="text-xs text-slate-500">
              Tune deviation sensitivity or simulate an upstream frontier model update to test alerting
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'verbosity_spike', label: 'Simulate Verbosity Spike' },
                { id: 'latency_degradation', label: 'Simulate Latency Drift' },
                { id: 'schema_regression', label: 'Simulate Schema Break' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleInjectDrift(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  injectionMode === btn.id
                    ? 'bg-red-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Zap className="h-3 w-3" />
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="drift-qual" className="font-medium text-slate-700">
                Max Quality Drop Tolerance
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                -{qualityTolerancePct.toFixed(1)}%
              </span>
            </div>
            <input
              id="drift-qual"
              type="range"
              min={0.5}
              max={6.0}
              step={0.5}
              value={qualityTolerancePct}
              onChange={(e) => setQualityTolerancePct(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="drift-lat" className="font-medium text-slate-700">
                Max P95 Latency Deviation
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                +{latencyTolerancePct}%
              </span>
            </div>
            <input
              id="drift-lat"
              type="range"
              min={10}
              max={60}
              step={5}
              value={latencyTolerancePct}
              onChange={(e) => setLatencyTolerancePct(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="drift-schema" className="font-medium text-slate-700">
                JSON Schema Pass Floor
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {schemaFloorPct.toFixed(1)}%
              </span>
            </div>
            <input
              id="drift-schema"
              type="range"
              min={94.0}
              max={99.5}
              step={0.5}
              value={schemaFloorPct}
              onChange={(e) => setSchemaFloorPct(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Monitored Prompt Registry Baselines Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Prompt Registry Baseline vs. Live Model Telemetry
          </h2>
          <p className="text-xs text-slate-500">
            Select any prompt-model binding to inspect its 14-day drift trajectory below
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Prompt &amp; Registry Baseline</th>
                <th className="px-3 py-2.5 font-medium">Active Model</th>
                <th className="px-3 py-2.5 text-right font-medium">Quality (Base → Live)</th>
                <th className="px-3 py-2.5 text-right font-medium">P95 Latency (Base → Live)</th>
                <th className="px-3 py-2.5 text-right font-medium">Schema Pass</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluatedBindings.map((row) => {
                const isSelected = selectedBinding?.id === row.id;
                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedBindingId(row.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">{row.promptName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {row.registryVersion} · {row.prNumber} · {row.liveTokens.toLocaleString()} tok
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      <div className="font-medium text-slate-900">{row.modelName}</div>
                      <div className="text-slate-500">{row.provider}</div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      <span className="text-slate-400">{row.baselineQualityPct.toFixed(1)}%</span>{' '}
                      <span className="text-slate-400">→</span>{' '}
                      <span
                        className={
                          row.qualityBreach
                            ? 'font-semibold text-red-700'
                            : 'font-medium text-slate-900'
                        }
                      >
                        {row.liveQualityPct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      <span className="text-slate-400">{row.baselineLatencyMs}ms</span>{' '}
                      <span className="text-slate-400">→</span>{' '}
                      <span
                        className={
                          row.latencyBreach
                            ? 'font-semibold text-amber-700'
                            : 'font-medium text-slate-900'
                        }
                      >
                        {row.liveLatencyMs}ms
                      </span>
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono tabular-nums ${
                        row.schemaBreach
                          ? 'font-semibold text-red-700'
                          : 'text-slate-800'
                      }`}
                    >
                      {row.liveSchemaPct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                          row.severity === 'Critical Drift'
                            ? 'text-red-700'
                            : row.severity === 'Warning'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {row.severity === 'Nominal' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {row.severity}
                      </span>
                    </td>
                    <td
                      className="px-5 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {row.severity !== 'Nominal' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRemediate(row)}
                            className="rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                          >
                            Auto-Fallback
                          </button>
                          {!row.acknowledged && (
                            <button
                              type="button"
                              onClick={() => handleAcknowledge(row.id)}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              Ack
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Within SLA</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Split: 14-Day Drift Trajectory Chart + Incident Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                14-Day Drift Trajectory · {selectedBinding?.promptName}
              </h2>
              <p className="text-xs text-slate-500">
                {selectedBinding?.modelName} vs. Registry {selectedBinding?.registryVersion} expectation
              </p>
            </div>
            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setChartMetric('quality')}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  chartMetric === 'quality'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Quality Parity (%)
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('latency')}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  chartMetric === 'latency'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                P95 Latency (ms)
              </button>
            </div>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={trendData}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  domain={
                    chartMetric === 'quality' ? ['dataMin - 2', 100] : ['auto', 'auto']
                  }
                  tickFormatter={(v: number) =>
                    chartMetric === 'quality' ? `${v}%` : `${v}ms`
                  }
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={
                    chartMetric === 'quality'
                      ? Number(
                          (
                            (selectedBinding?.baselineQualityPct ?? 98) -
                            qualityTolerancePct
                          ).toFixed(1)
                        )
                      : Math.round(
                          (selectedBinding?.baselineLatencyMs ?? 450) *
                            (1 + latencyTolerancePct / 100)
                        )
                  }
                  stroke="#dc2626"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Alert Threshold',
                    position: 'insideTopRight',
                    fill: '#dc2626',
                    fontSize: 11,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey={
                    chartMetric === 'quality' ? 'baselineQuality' : 'baselineLatency'
                  }
                  name="Prompt Registry Baseline"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey={chartMetric === 'quality' ? 'liveQuality' : 'liveLatency'}
                  name="Observed Live Telemetry"
                  stroke="#0f766e"
                  strokeWidth={2.25}
                  dot={{ r: 2.5, fill: '#0f766e' }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Drift Incident & Remediation Log */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Drift Alert &amp; Remediation Log
            </h2>
            <p className="text-xs text-slate-500">
              Chronological audit of baseline breaches and automated fallback actions
            </p>
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {incidentLog.slice(0, 6).map((item) => (
              <div key={item.id} className="py-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">{item.promptName}</span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    {item.timestamp}
                  </span>
                </div>
                <p className="text-slate-600">
                  {item.metric} <span aria-hidden="true">·</span>{' '}
                  <span className="font-mono text-slate-800">{item.deltaLabel}</span>
                </p>
                <p className="text-teal-700 font-medium">{item.actionTaken}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
