import React, { useState } from 'react';
import { Activity, Bell, Mail, MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { formatCurrency } from '../utils/costCalculator';

interface BudgetAlertsProps {
  currentMonthlySpend: number;
}

interface AlertRule {
  id: string;
  thresholdUsd: number;
  channel: 'Email' | 'Slack Webhook';
  destination: string;
  enabled: boolean;
}

interface NotificationActivityItem {
  id: string;
  timestamp: string;
  thresholdUsd: number;
  channel: 'Email' | 'Slack Webhook';
  destination: string;
  status: 'Dispatched (200 OK)' | 'Delivered' | 'Failed (Timeout)';
}

export const BudgetAlerts: React.FC<BudgetAlertsProps> = ({ currentMonthlySpend }) => {
  const [alerts, setAlerts] = useState<AlertRule[]>([
    {
      id: 'alert-1',
      thresholdUsd: 5000,
      channel: 'Slack Webhook',
      destination: 'https://hooks.slack.com/services/T00/B00/tokenops-alerts',
      enabled: true,
    },
    {
      id: 'alert-2',
      thresholdUsd: 10000,
      channel: 'Email',
      destination: 'engineering-leads@company.com',
      enabled: true,
    },
  ]);

  const [activityLog, setActivityLog] = useState<NotificationActivityItem[]>([
    {
      id: 'act-1',
      timestamp: 'Today 09:14 UTC',
      thresholdUsd: 5000,
      channel: 'Slack Webhook',
      destination: 'https://hooks.slack.com/services/T00/B00/tokenops-alerts',
      status: 'Dispatched (200 OK)',
    },
    {
      id: 'act-2',
      timestamp: '3 days ago',
      thresholdUsd: 5000,
      channel: 'Email',
      destination: 'engineering-leads@company.com',
      status: 'Delivered',
    },
  ]);

  const [newThreshold, setNewThreshold] = useState<number>(15000);
  const [newChannel, setNewChannel] = useState<'Email' | 'Slack Webhook'>('Slack Webhook');
  const [newDestination, setNewDestination] = useState('');
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const handleAddAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const dest = newDestination.trim() || (newChannel === 'Email' ? 'devops@company.com' : 'https://hooks.slack.com/services/demo/webhook');
    const newRule: AlertRule = {
      id: `alert-${Date.now()}`,
      thresholdUsd: newThreshold,
      channel: newChannel,
      destination: dest,
      enabled: true,
    };
    setAlerts((prev) => [...prev, newRule]);
    setNewDestination('');
    setSuccessNotice(`Successfully created budget alert threshold at ${formatCurrency(newThreshold)}.`);
    setTimeout(() => setSuccessNotice(null), 3000);
  };

  const handleToggle = (id: string) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
    );
  };

  const handleDelete = (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const handleTestDispatch = (rule: AlertRule) => {
    const now = new Date();
    const hh = String(now.getUTCHours()).padStart(2, '0');
    const mm = String(now.getUTCMinutes()).padStart(2, '0');
    setActivityLog((prev) => [
      {
        id: `act-${Date.now()}`,
        timestamp: `Today ${hh}:${mm} UTC`,
        thresholdUsd: rule.thresholdUsd,
        channel: rule.channel,
        destination: rule.destination,
        status: rule.channel === 'Slack Webhook' ? 'Dispatched (200 OK)' : 'Delivered',
      },
      ...prev,
    ]);
    setSuccessNotice(`Test notification dispatched to ${rule.destination}.`);
    setTimeout(() => setSuccessNotice(null), 3000);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Monthly Spend &amp; Budget Alerts
          </h2>
        </div>
        <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
          Current Spend: {formatCurrency(currentMonthlySpend)}/mo
        </span>
      </div>

      {successNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {successNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Existing Alerts List */}
        <div className="space-y-3 lg:col-span-7">
          <p className="text-xs font-medium text-slate-500">Active Notification Rules</p>
          <div className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50/50">
            {alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No active budget alert thresholds configured.
              </div>
            ) : (
              alerts.map((rule) => {
                const isExceeded = currentMonthlySpend >= rule.thresholdUsd;
                return (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(rule.thresholdUsd)} / mo
                        </span>
                        {isExceeded && (
                          <span className="text-xs font-medium text-red-700">
                            · Threshold Exceeded
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        {rule.channel === 'Email' ? (
                          <Mail className="h-3 w-3" />
                        ) : (
                          <MessageSquare className="h-3 w-3" />
                        )}
                        <span>{rule.channel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-xs">{rule.destination}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestDispatch(rule)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        title="Send test notification"
                      >
                        <Send className="h-3 w-3" />
                        Test
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(rule.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          rule.enabled
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {rule.enabled ? 'Enabled' : 'Muted'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(rule.id)}
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                        title="Delete rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Add New Alert Form */}
        <div className="rounded-md border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Add Threshold Rule
          </h3>
          <form onSubmit={handleAddAlert} className="mt-3 space-y-3">
            <div>
              <label htmlFor="thresh" className="block text-xs font-medium text-slate-600">
                Spend Threshold (USD)
              </label>
              <input
                id="thresh"
                type="number"
                step={500}
                min={500}
                max={100000}
                value={newThreshold}
                onChange={(e) => setNewThreshold(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="chan" className="block text-xs font-medium text-slate-600">
                Notification Channel
              </label>
              <select
                id="chan"
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value as 'Email' | 'Slack Webhook')}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="Slack Webhook">Slack Webhook</option>
                <option value="Email">Email Distribution</option>
              </select>
            </div>

            <div>
              <label htmlFor="dest" className="block text-xs font-medium text-slate-600">
                Webhook URL or Email Address
              </label>
              <input
                id="dest"
                type="text"
                placeholder={newChannel === 'Email' ? 'team@company.com' : 'https://hooks.slack.com/...'}
                value={newDestination}
                onChange={(e) => setNewDestination(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Notification Rule
            </button>
          </form>
        </div>
      </div>

      {/* Notification Activity Log */}
      <div className="border-t border-slate-100 pt-5">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="h-4 w-4 text-slate-500" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Notification Activity Log &amp; Webhook Dispatch Status
          </h3>
        </div>

        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-3 py-2.5 font-medium">Threshold</th>
                <th className="px-3 py-2.5 font-medium">Channel</th>
                <th className="px-4 py-2.5 font-medium">Destination</th>
                <th className="px-4 py-2.5 text-right font-medium">Dispatch Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activityLog.map((act) => (
                <tr key={act.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">{act.timestamp}</td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(act.thresholdUsd)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{act.channel}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600 truncate max-w-xs">{act.destination}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-emerald-700">
                    {act.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
