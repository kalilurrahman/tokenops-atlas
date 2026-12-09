import React, { useState } from 'react';
import { Calculator, Check, Copy, DollarSign, TrendingDown } from 'lucide-react';
import { formatCurrency } from '../utils/costCalculator';

interface RoiSimulatorProps {
  initialMonthlySpend?: number;
}

export const RoiSimulator: React.FC<RoiSimulatorProps> = ({
  initialMonthlySpend = 12000,
}) => {
  const [monthlySpend, setMonthlySpend] = useState<number>(initialMonthlySpend);
  const [avgCostPer1M, setAvgCostPer1M] = useState<number>(4.20);
  const [savingsPct, setSavingsPct] = useState<number>(45);
  const [copied, setCopied] = useState(false);

  const monthlySavings = monthlySpend * (savingsPct / 100);
  const annualSavings = monthlySavings * 12;
  const estimatedTokenVolumeM = (monthlySpend / Math.max(0.1, avgCostPer1M)).toFixed(1);

  // Growth plan subscription ($299/mo)
  const monthlySubscription = 299;
  const netAnnualBenefit = annualSavings - monthlySubscription * 12;
  const roiMultiple = (annualSavings / (monthlySubscription * 12)).toFixed(1);

  const handleCopySummary = () => {
    const summary = `TokenOps Atlas ROI Projection:
• Monthly AI Spend: ${formatCurrency(monthlySpend)}/mo
• Estimated Volume: ${estimatedTokenVolumeM}M tokens/mo
• Savings Rate: ${savingsPct}%
• Monthly Savings: ${formatCurrency(monthlySavings)}/mo
• Annual Savings: ${formatCurrency(annualSavings)}/yr
• Net Annual Benefit (${roiMultiple}x ROI): ${formatCurrency(netAnnualBenefit)}/yr`;

    navigator.clipboard?.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 v-5 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Interactive ROI &amp; Cost Reduction Simulator
          </h2>
        </div>
        <button
          type="button"
          onClick={handleCopySummary}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied ROI Summary' : 'Copy ROI Summary'}
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sliders Input Column */}
        <div className="space-y-5 lg:col-span-6">
          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="sim-spend" className="font-medium text-slate-700">
                Current Monthly AI Spend
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(monthlySpend)}/mo
              </span>
            </div>
            <input
              id="sim-spend"
              type="range"
              min={1000}
              max={60000}
              step={500}
              value={monthlySpend}
              onChange={(e) => setMonthlySpend(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
              <span>$1,000/mo</span>
              <span>$30k/mo</span>
              <span>$60k/mo</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="sim-cost" className="font-medium text-slate-700">
                Average Blend Cost per 1M Tokens
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                ${avgCostPer1M.toFixed(2)} / 1M tok
              </span>
            </div>
            <input
              id="sim-cost"
              type="range"
              min={1.0}
              max={12.0}
              step={0.1}
              value={avgCostPer1M}
              onChange={(e) => setAvgCostPer1M(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
              <span>$1.00 (Economy)</span>
              <span>$6.00 (Mixed)</span>
              <span>$12.00 (Frontier Heavy)</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="sim-savings" className="font-medium text-slate-700">
                Estimated TokenOps Savings Rate (Router + Cache + Batch)
              </label>
              <span className="font-mono font-semibold text-teal-700 tabular-nums">
                {savingsPct}% reduction
              </span>
            </div>
            <input
              id="sim-savings"
              type="range"
              min={20}
              max={70}
              step={1}
              value={savingsPct}
              onChange={(e) => setSavingsPct(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
              <span>20% (Conservative)</span>
              <span>45% (Typical SMB)</span>
              <span>70% (Heavy Batch/Cache)</span>
            </div>
          </div>
        </div>

        {/* Results Card Column */}
        <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-5 lg:col-span-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              Projected Financial Impact
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-500">Monthly Volume</p>
                <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  ~{estimatedTokenVolumeM}M tok
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Monthly Savings</p>
                <p className="mt-1 font-mono text-xl font-semibold text-teal-700 tabular-nums">
                  {formatCurrency(monthlySavings, 0)}/mo
                </p>
              </div>
            </div>

            <div className="mt-4 border-t border-teal-200/60 pt-4">
              <p className="text-xs text-slate-500">Annualized Cost Reduction</p>
              <p className="mt-1 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(annualSavings, 0)} / yr
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-teal-200/60 pt-4 text-xs">
            <span className="font-medium text-slate-700">
              Growth Plan ($299/mo) Payback:
            </span>
            <span className="font-mono font-bold text-emerald-700 tabular-nums">
              {roiMultiple}x ROI ({formatCurrency(netAnnualBenefit, 0)} net/yr)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
