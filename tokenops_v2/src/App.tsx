import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Cpu,
  Database,
  Download,
  FileSearch,
  GitBranch,
  GitPullRequest,
  Key,
  Layers,
  Lock,
  Map,
  Menu,
  Radio,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react';
import { AgentTrajectoryStudio } from './components/AgentTrajectoryStudio';
import { AiPerformanceInsights } from './components/AiPerformanceInsights';
import { CommandPalette } from './components/CommandPalette';
import { CommercialRoadmapView } from './components/CommercialRoadmapView';
import { CommittedCapacityPlanner } from './components/CommittedCapacityPlanner';
import { ComplianceAuditView } from './components/ComplianceAuditView';
import { EnterpriseSsoRbac } from './components/EnterpriseSsoRbac';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FailoverResilienceStudio } from './components/FailoverResilienceStudio';
import { FinOpsChargebackHub } from './components/FinOpsChargebackHub';
import { GatewayRouterLab } from './components/GatewayRouterLab';
import {
  GlobalTelemetryProvider,
  useGlobalTelemetry,
} from './components/GlobalTelemetryProvider';
import { LiveTelemetryStream } from './components/LiveTelemetryStream';
import { MarginGuardrails } from './components/MarginGuardrails';
import { ModelBenchmarkStudio } from './components/ModelBenchmarkStudio';
import { ModelDriftMonitor } from './components/ModelDriftMonitor';
import { OverviewLedger } from './components/OverviewLedger';
import { PromptRegistryLab } from './components/PromptRegistryLab';
import { SecurityKeysView } from './components/SecurityKeysView';
import { ShadowReplayLab } from './components/ShadowReplayLab';
import { TrustDeploymentHub } from './components/TrustDeploymentHub';
import { WasteAuditTool } from './components/WasteAuditTool';
import { ROADMAP_MARKDOWN_SPEC, SCENARIO_PRESETS } from './data/mockData';
import {
  CustomerMarginRow,
  EcosystemPlaybook,
  EnvironmentFilter,
  FeaturePolicy,
  NavSection,
  TimeframeFilter,
} from './types/tokenops';

interface NavGroup {
  label: string;
  items: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'FinOps & Attribution',
    items: [
      { id: 'overview', label: 'Margin Ledger', icon: Activity },
      { id: 'audit', label: 'Token Waste Audit', icon: FileSearch },
      { id: 'capacity', label: 'PTU Capacity Planner', icon: Cpu },
      { id: 'chargeback', label: 'FinOps Chargeback', icon: Database },
      { id: 'margins', label: 'Customer Guardrails', icon: ShieldCheck },
    ],
  },
  {
    label: 'Routing & Agent Ops',
    items: [
      { id: 'router', label: 'Gateway & Router', icon: GitBranch },
      { id: 'agents', label: 'Agent & MCP Governance', icon: Bot },
      { id: 'failover', label: 'Failover & Chaos Lab', icon: Zap },
      { id: 'benchmark', label: 'Model Benchmark Studio', icon: Scale },
      { id: 'replay', label: 'Shadow Replay Lab', icon: Layers },
      { id: 'prompts', label: 'Prompt Registry', icon: GitPullRequest },
    ],
  },
  {
    label: 'Observability & Security',
    items: [
      { id: 'livetracing', label: 'Live Tracing & APM', icon: Radio },
      { id: 'drift', label: 'Model Drift Monitor', icon: TrendingDown },
      { id: 'insights', label: 'AI Performance Insights', icon: BarChart3 },
      { id: 'compliance', label: 'Compliance Audit', icon: ShieldCheck },
      { id: 'securitykeys', label: 'Security Keys', icon: Key },
      { id: 'enterprisesso', label: 'Enterprise SSO & RBAC', icon: Shield },
    ],
  },
  {
    label: 'Deployment & GTM',
    items: [
      { id: 'trust', label: 'Trust & Playbooks', icon: Lock },
      { id: 'roadmap', label: 'Pricing & Roadmap', icon: Map },
    ],
  },
];

const SECTION_BREADCRUMBS: Record<NavSection, string> = {
  overview: 'FinOps / Margin Ledger',
  audit: 'Acquisition / 30-Day Waste Audit',
  capacity: 'FinOps / Committed Capacity & PTU Planner',
  router: 'Optimization / Gateway & Smart Router',
  agents: 'Agent Ops / Trajectory & MCP Governance',
  failover: 'Resilience / Multi-Provider Failover Studio',
  benchmark: 'Product Ops / Model Benchmark Studio',
  replay: 'Product Ops / Shadow Replay Lab',
  prompts: 'Product Ops / Prompt Registry & Canaries',
  margins: 'Governance / Customer Margins & Guardrails',
  chargeback: 'FinOps / Chargeback & ERP Connectors',
  trust: 'Security & GTM / Trust Proxy & Playbooks',
  compliance: 'Security & GTM / Compliance Audit',
  securitykeys: 'Security & GTM / Security Keys & Audit',
  livetracing: 'Observability / Live Tracing & APM',
  drift: 'Observability / Model Drift Monitor',
  insights: 'Observability / AI Performance Insights',
  enterprisesso: 'Security / Enterprise SSO & RBAC',
  roadmap: 'Commercial / Pricing & 24-Week Roadmap',
};

function AppWorkspace() {
  const { trackNavigation } = useGlobalTelemetry();
  const [activeSection, setActiveSectionState] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [scenarioId, setScenarioId] = useState(SCENARIO_PRESETS[0].id);

  const setActiveSection = (nextSection: NavSection) => {
    const start = performance.now();
    setActiveSectionState(nextSection);
    requestAnimationFrame(() => {
      trackNavigation(nextSection, performance.now() - start);
    });
  };

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  const flatNavItems = useMemo(
    () =>
      NAV_GROUPS.flatMap((g) =>
        g.items.map((i) => ({ id: i.id, label: i.label, groupLabel: g.label }))
      ),
    []
  );
  const [envFilter, setEnvFilter] = useState<EnvironmentFilter>('all');
  const [timeframe, setTimeframe] = useState<TimeframeFilter>('30d');

  // Interactive workspace state seeded from active preset
  const [featuresByScenario, setFeaturesByScenario] = useState<
    Record<string, FeaturePolicy[]>
  >(() =>
    Object.fromEntries(SCENARIO_PRESETS.map((s) => [s.id, s.features]))
  );
  const [customersByScenario, setCustomersByScenario] = useState<
    Record<string, CustomerMarginRow[]>
  >(() =>
    Object.fromEntries(SCENARIO_PRESETS.map((s) => [s.id, s.customers]))
  );
  const [extraBlockedUsd, setExtraBlockedUsd] = useState(0);
  const [selectedRouterFeatureId, setSelectedRouterFeatureId] = useState(
    SCENARIO_PRESETS[0].features[0].id
  );

  const activeScenario = useMemo(
    () => SCENARIO_PRESETS.find((s) => s.id === scenarioId) ?? SCENARIO_PRESETS[0],
    [scenarioId]
  );

  const activeFeatures = featuresByScenario[activeScenario.id] ?? activeScenario.features;
  const activeCustomers = customersByScenario[activeScenario.id] ?? activeScenario.customers;

  const blockedLoopTotalUsd = useMemo(
    () =>
      activeCustomers.reduce((sum, c) => sum + c.blockedLoopSpendUsd, 0) +
      extraBlockedUsd,
    [activeCustomers, extraBlockedUsd]
  );

  const handleUpdateFeature = (id: string, patch: Partial<FeaturePolicy>) => {
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) =>
        f.id === id ? { ...f, ...patch } : f
      ),
    }));
  };

  const handleApplyRecommendedPolicies = () => {
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) => {
        if (f.workflowType === 'Agent Reasoning') {
          return { ...f, prefixCacheEnabled: true, schemaGuardrail: true };
        }
        return {
          ...f,
          smartRoutingEnabled: true,
          semanticCacheEnabled: true,
          prefixCacheEnabled: true,
          targetModelId:
            f.workflowType === 'Classification' ? 'gemini-flash' : 'gpt-4o-mini',
        };
      }),
    }));
  };

  const handlePromoteModel = (
    featureId: string,
    modelId: string,
    qualityParityPct: number
  ) => {
    handleUpdateFeature(featureId, {
      targetModelId: modelId,
      smartRoutingEnabled: true,
      qualityParityPct,
    });
  };

  const handleApplyPromptSavings = (
    featureName: string,
    optimizedTokens: number
  ) => {
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) =>
        f.featureName.toLowerCase() === featureName.toLowerCase()
          ? {
              ...f,
              avgInputTokens: optimizedTokens,
              prefixCacheEnabled: true,
            }
          : f
      ),
    }));
  };

  const handleDeployPlaybook = (playbook: EcosystemPlaybook) => {
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) =>
        f.workflowType === playbook.targetWorkflow
          ? {
              ...f,
              smartRoutingEnabled: true,
              targetModelId: playbook.recommendedTargetModelId,
              semanticCacheEnabled: playbook.enableSemanticCache,
              prefixCacheEnabled: playbook.enablePrefixCache,
              batchOffloadEnabled: playbook.enableBatch,
            }
          : f
      ),
    }));
  };

  const handleToggleThrottle = (customerId: string) => {
    setCustomersByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((c) =>
        c.id === customerId
          ? {
              ...c,
              throttled: !c.throttled,
              aiSpendUsd: !c.throttled
                ? Number((c.aiSpendUsd * 0.58).toFixed(2))
                : Number((c.aiSpendUsd / 0.58).toFixed(2)),
            }
          : c
      ),
    }));
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([ROADMAP_MARKDOWN_SPEC], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TOKENOPS_ATLAS_PRODUCT_ROADMAP.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSelectScenario = (newId: string) => {
    setScenarioId(newId);
    const preset = SCENARIO_PRESETS.find((s) => s.id === newId);
    if (preset && preset.features[0]) {
      setSelectedRouterFeatureId(preset.features[0].id);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="shrink-0 border-b border-slate-200 px-5 py-4 space-y-3">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
            setMobileMenuOpen(false);
          }}
          className="block text-base font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          TokenOps Atlas
        </a>
        <button
          type="button"
          onClick={() => {
            setCommandOpen(true);
            setMobileMenuOpen(false);
          }}
          className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500 hover:border-slate-300 hover:bg-white hover:text-slate-800 transition-colors"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Search className="h-3.5 w-3.5" />
            Quick jump...
          </span>
          <span className="font-mono text-[10px] text-slate-400">⌘K</span>
        </button>
      </div>

      <nav
        aria-label="Primary workspace navigation"
        className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Active SMB Profile Switcher */}
      <div className="shrink-0 border-t border-slate-200 bg-white p-4">
        <label
          htmlFor="scenario-preset"
          className="block text-xs font-medium text-slate-500"
        >
          Demo Company Workspace
        </label>
        <select
          id="scenario-preset"
          value={scenarioId}
          onChange={(e) => handleSelectScenario(e.target.value)}
          className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
        >
          {SCENARIO_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.companyName}
            </option>
          ))}
        </select>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 line-clamp-2">
          {activeScenario.description}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden w-[248px] shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white shadow-lg">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Contract: Breadcrumbs left, max 2 primary actions right */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-6 border-b border-slate-200 bg-white px-5 py-3 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="truncate text-xs font-medium text-slate-500">
              <span className="text-slate-900">TokenOps Atlas</span>{' '}
              <span aria-hidden="true">/</span>{' '}
              <span>{SECTION_BREADCRUMBS[activeSection]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Export Spec (.md)
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('audit')}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              Run Waste Audit
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 p-5 lg:p-8">
          {activeSection === 'overview' && (
            <OverviewLedger
              companyName={activeScenario.companyName}
              segmentSummary={activeScenario.segment}
              features={activeFeatures}
              envFilter={envFilter}
              setEnvFilter={setEnvFilter}
              timeframe={timeframe}
              setTimeframe={setTimeframe}
              blockedLoopTotalUsd={blockedLoopTotalUsd}
              onNavigate={setActiveSection}
              onSelectFeatureForRouter={setSelectedRouterFeatureId}
            />
          )}

          {activeSection === 'audit' && (
            <WasteAuditTool
              onApplyRecommendedPolicies={handleApplyRecommendedPolicies}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'capacity' && (
            <CommittedCapacityPlanner
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'router' && (
            <GatewayRouterLab
              features={activeFeatures}
              selectedFeatureId={selectedRouterFeatureId}
              onSelectFeature={setSelectedRouterFeatureId}
              onUpdateFeature={handleUpdateFeature}
            />
          )}

          {activeSection === 'agents' && (
            <AgentTrajectoryStudio
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'failover' && (
            <FailoverResilienceStudio
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'benchmark' && (
            <ModelBenchmarkStudio
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'replay' && (
            <ShadowReplayLab
              features={activeFeatures}
              onPromoteModel={handlePromoteModel}
            />
          )}

          {activeSection === 'prompts' && (
            <PromptRegistryLab
              features={activeFeatures}
              onApplyPromptSavings={handleApplyPromptSavings}
            />
          )}

          {activeSection === 'margins' && (
            <MarginGuardrails
              customers={activeCustomers}
              onToggleThrottle={handleToggleThrottle}
              onSimulateLoopBlocked={(saved) =>
                setExtraBlockedUsd((prev) => prev + saved)
              }
            />
          )}

          {activeSection === 'chargeback' && (
            <FinOpsChargebackHub
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'trust' && (
            <TrustDeploymentHub
              companyName={activeScenario.companyName}
              features={activeFeatures}
              blockedLoopTotalUsd={blockedLoopTotalUsd}
              onDeployPlaybook={handleDeployPlaybook}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'compliance' && (
            <ComplianceAuditView
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'securitykeys' && (
            <SecurityKeysView companyName={activeScenario.companyName} />
          )}

          {activeSection === 'livetracing' && (
            <LiveTelemetryStream companyName={activeScenario.companyName} />
          )}

          {activeSection === 'drift' && (
            <ModelDriftMonitor
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'insights' && (
            <AiPerformanceInsights
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onUpdateFeature={handleUpdateFeature}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'enterprisesso' && (
            <EnterpriseSsoRbac companyName={activeScenario.companyName} />
          )}

          {activeSection === 'roadmap' && (
            <CommercialRoadmapView onDownloadMarkdown={handleDownloadMarkdown} />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        navItems={flatNavItems}
        scenarios={SCENARIO_PRESETS}
        activeScenarioId={scenarioId}
        onNavigate={setActiveSection}
        onSelectScenario={handleSelectScenario}
        onDownloadMarkdown={handleDownloadMarkdown}
      />
    </div>
  );
}

export function App() {
  return (
    <GlobalTelemetryProvider>
      <ErrorBoundary>
        <AppWorkspace />
      </ErrorBoundary>
    </GlobalTelemetryProvider>
  );
}

export default App;
