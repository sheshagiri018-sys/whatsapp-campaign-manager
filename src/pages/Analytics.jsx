import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, FlaskConical, Radio } from 'lucide-react';
import { useApp } from '../context/AppContext';
import StatCard from '../components/StatCard';
import CampaignChart, { CHART_COLORS } from '../components/CampaignChart';
import DataTable from '../components/DataTable';
import EmptyState from '../components/EmptyState';
import Notice from '../components/Notice';
import StatusBadge from '../components/StatusBadge';
import { CATEGORY_LABELS } from '../utils/constants';
import { formatDate, formatNumber, formatPercent, monthKey, monthLabel } from '../utils/formatters';

const sum = (list, key) => list.reduce((t, c) => t + (Number(c[key]) || 0), 0);

function lastMonths(count) {
  const out = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export default function Analytics() {
  const { campaigns, stats } = useApp();
  const demoCampaigns = campaigns.filter((c) => c.isDemo);
  const liveCampaigns = campaigns.filter((c) => !c.isDemo);
  const liveHasResults = liveCampaigns.some((c) => c.sent > 0);

  const [scope, setScope] = useState(() => (liveHasResults || demoCampaigns.length === 0 ? 'live' : 'demo'));
  const isDemo = scope === 'demo';
  const list = isDemo ? demoCampaigns : liveCampaigns;
  const withResults = list.filter((c) => c.sent > 0);

  const sent = sum(withResults, 'sent');
  const delivered = sum(withResults, 'delivered');
  const failed = sum(withResults, 'failed');

  const comparison = useMemo(
    () =>
      [...withResults]
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .slice(-8)
        .map((c) => ({ name: c.name.length > 14 ? `${c.name.slice(0, 13)}…` : c.name, sent: c.sent, delivered: c.delivered, failed: c.failed })),
    [withResults],
  );

  const monthly = useMemo(() => {
    const months = lastMonths(6).map((key) => ({ key, name: monthLabel(key), sent: 0, delivered: 0, failed: 0, campaigns: 0 }));
    const byKey = Object.fromEntries(months.map((m) => [m.key, m]));
    for (const c of list) {
      const m = byKey[monthKey(c.createdAt)];
      if (!m) continue;
      m.campaigns += 1;
      m.sent += c.sent || 0;
      m.delivered += c.delivered || 0;
      m.failed += c.failed || 0;
    }
    return months;
  }, [list]);

  const history = [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const [page, setPage] = useState(1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Choose which data to show"
          className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-card"
        >
          <button
            type="button"
            aria-pressed={!isDemo}
            onClick={() => { setScope('live'); setPage(1); }}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold ${!isDemo ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            <Radio size={15} /> Real WhatsApp data
          </button>
          <button
            type="button"
            aria-pressed={isDemo}
            onClick={() => { setScope('demo'); setPage(1); }}
            disabled={demoCampaigns.length === 0}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold disabled:opacity-40 ${isDemo ? 'bg-violet-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            <FlaskConical size={15} /> Demo data
          </button>
        </div>
      </div>

      {isDemo ? (
        <Notice tone="warning" title="You are looking at demo data">
          These are made-up example numbers that show how analytics will look. They are not real WhatsApp results. You can remove them in Settings.
        </Notice>
      ) : !liveHasResults ? (
        <Notice tone="info" title="No real results yet">
          Delivery numbers will appear here only after campaigns are sent through the official WhatsApp connection. That is not set up in this version.
        </Notice>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total contacts" value={stats.total} tone="blue" icon={BarChart3} hint={`${formatNumber(stats.eligible)} eligible for campaigns`} to="/customers" />
        <StatCard label="Campaigns" value={list.length} tone="violet" icon={BarChart3} hint={isDemo ? 'Demo examples' : 'Prepared by you'} />
        <StatCard label="Delivery rate" value={formatPercent(delivered, sent)} tone="green" icon={BarChart3} hint={sent ? `${formatNumber(delivered)} of ${formatNumber(sent)} sent${isDemo ? ' (demo)' : ''}` : 'No sent messages yet'} />
        <StatCard label="Failure rate" value={formatPercent(failed, sent)} tone="red" icon={BarChart3} hint={sent ? `${formatNumber(failed)} of ${formatNumber(sent)} sent${isDemo ? ' (demo)' : ''}` : 'No sent messages yet'} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-base font-semibold text-slate-900">Campaign comparison</h2>
          <p className="text-xs text-slate-500">Sent, delivered and failed for each campaign{isDemo ? ' (demo data)' : ''}</p>
          {comparison.length ? (
            <div className="mt-4"><CampaignChart data={comparison} /></div>
          ) : (
            <EmptyState compact icon={BarChart3} title="Nothing to compare yet" text="Once campaigns have results, they will be compared here." />
          )}
        </section>

        <section className="card p-5">
          <h2 className="text-base font-semibold text-slate-900">Monthly activity</h2>
          <p className="text-xs text-slate-500">Messages sent each month over the last 6 months{isDemo ? ' (demo data)' : ''}</p>
          {monthly.some((m) => m.sent > 0 || m.campaigns > 0) ? (
            <div className="mt-4" style={{ width: '100%', height: 280 }} role="img" aria-label="Line chart of messages per month">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthly} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip formatter={(v, n) => [formatNumber(v), n === 'sent' ? 'Messages sent' : n === 'delivered' ? 'Delivered' : n]} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 }} />
                  <Legend formatter={(v) => (v === 'sent' ? 'Messages sent' : 'Delivered')} wrapperStyle={{ fontSize: 13 }} />
                  <Line type="monotone" dataKey="sent" stroke={CHART_COLORS.sent} strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="delivered" stroke={CHART_COLORS.delivered} strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState compact icon={BarChart3} title="No activity yet" text="Monthly activity will appear after campaigns are created." />
          )}
        </section>
      </div>

      <section className="card">
        <h2 className="px-5 pb-3 pt-5 text-base font-semibold text-slate-900">Campaign history{isDemo ? ' (demo data)' : ''}</h2>
        <DataTable
          caption="Campaign history"
          columns={[
            { key: 'name', header: 'Campaign', render: (c) => <span className="font-medium text-slate-900">{c.name}</span> },
            { key: 'category', header: 'Type', render: (c) => CATEGORY_LABELS[c.category] || '—' },
            { key: 'createdAt', header: 'Date', render: (c) => formatDate(c.createdAt) },
            { key: 'sent', header: 'Sent', className: 'text-right tabular-nums', render: (c) => (c.sent > 0 ? formatNumber(c.sent) : '—') },
            { key: 'rate', header: 'Delivery rate', className: 'text-right tabular-nums', render: (c) => formatPercent(c.delivered, c.sent) },
            { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
          ]}
          rows={history}
          page={page}
          pageSize={8}
          onPageChange={setPage}
          empty={
            <EmptyState
              compact
              icon={BarChart3}
              title="No campaigns yet"
              text="Prepare a campaign to start your history."
              action={<Link to="/composer" className="btn-primary">Create a campaign</Link>}
            />
          }
        />
      </section>
    </div>
  );
}
