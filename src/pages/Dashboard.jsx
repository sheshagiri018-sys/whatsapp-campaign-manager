import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, CircleCheckBig, Copy, Megaphone, PenLine, Send, ShieldCheck, Upload, UserCheck, Users, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import StatCard from '../components/StatCard';
import CampaignChart from '../components/CampaignChart';
import DataTable from '../components/DataTable';
import EmptyState from '../components/EmptyState';
import Notice from '../components/Notice';
import StatusBadge, { DemoBadge } from '../components/StatusBadge';
import { CATEGORY_LABELS } from '../utils/constants';
import { formatDate, formatNumber } from '../utils/formatters';

const sum = (list, key) => list.reduce((total, c) => total + (Number(c[key]) || 0), 0);

export default function Dashboard() {
  const navigate = useNavigate();
  const { stats, campaigns, settings } = useApp();

  const live = campaigns.filter((c) => !c.isDemo);
  const demo = campaigns.filter((c) => c.isDemo);
  const liveHasResults = live.some((c) => c.sent > 0);
  const delivered = sum(live, 'delivered');
  const failed = sum(live, 'failed');

  const chartSource = liveHasResults ? live : demo;
  const chartData = chartSource
    .filter((c) => c.sent > 0)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .slice(-6)
    .map((c) => ({ name: c.name.length > 14 ? `${c.name.slice(0, 13)}…` : c.name, sent: c.sent, delivered: c.delivered, failed: c.failed }));

  const recent = [...campaigns].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);

  const steps = [
    { done: stats.total > 0, label: 'Upload your customer list', to: '/customers?upload=1', icon: Upload },
    { done: stats.eligible > 0, label: 'Mark customers who agreed to receive messages', to: '/customers', icon: UserCheck },
    { done: live.length > 0, label: 'Write and prepare your first campaign', to: '/composer', icon: PenLine },
    { done: false, label: 'Connect WhatsApp (later stage)', to: '/settings', icon: ShieldCheck },
  ];

  const columns = [
    {
      key: 'name',
      header: 'Campaign',
      render: (c) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-900">{c.name}</span>
          {c.isDemo ? <DemoBadge /> : null}
        </div>
      ),
    },
    { key: 'category', header: 'Type', render: (c) => CATEGORY_LABELS[c.category] || '—' },
    { key: 'createdAt', header: 'Date', render: (c) => formatDate(c.createdAt) },
    { key: 'recipientCount', header: 'Recipients', className: 'text-right tabular-nums', render: (c) => formatNumber(c.recipientCount || 0) },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">{settings.businessName ? `Welcome, ${settings.businessName}` : 'Welcome'}</h2>
        <p className="mt-1 text-sm text-slate-600">Here is where your customer list and campaigns stand today.</p>
      </div>

      <Notice tone="info" title="This version prepares campaigns. It does not send messages.">
        You can upload customers, check numbers, write messages and preview them. Sending through the official WhatsApp Business API will be added in a later stage.
      </Notice>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total customer contacts" value={stats.total} icon={Users} tone="blue" to="/customers" hint="All rows in your list" />
        <StatCard label="Valid contacts" value={stats.valid} icon={CheckCircle2} tone="green" hint="Correct, unique numbers" />
        <StatCard label="Invalid contacts" value={stats.invalid} icon={XCircle} tone="red" hint="Numbers that need fixing" />
        <StatCard label="Duplicate contacts" value={stats.duplicate} icon={Copy} tone="amber" hint="Same number listed again" />
        <StatCard label="Eligible (opted-in) contacts" value={stats.eligible} icon={UserCheck} tone="green" hint="Can be included in campaigns" />
        <StatCard
          label="Total campaigns"
          value={live.length}
          icon={Megaphone}
          tone="violet"
          to="/campaigns"
          hint={demo.length ? `Plus ${demo.length} demo examples` : 'Prepared by you'}
        />
        <StatCard label="Successful deliveries" value={delivered} icon={CircleCheckBig} tone="green" hint={liveHasResults ? 'Confirmed by WhatsApp' : 'None yet. Only WhatsApp-confirmed deliveries count'} />
        <StatCard label="Failed messages" value={failed} icon={AlertTriangle} tone="red" hint={liveHasResults ? 'Reported by WhatsApp' : 'None yet'} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Campaign performance</h2>
            {!liveHasResults && chartData.length > 0 ? <DemoBadge /> : null}
          </div>
          {chartData.length > 0 ? (
            <>
              {!liveHasResults ? <p className="mt-1 text-xs text-violet-700">Demo data: example numbers, not real WhatsApp results.</p> : null}
              <div className="mt-4">
                <CampaignChart data={chartData} />
              </div>
            </>
          ) : (
            <EmptyState compact icon={Megaphone} title="No results to show yet" text="Results will appear here after campaigns are sent through WhatsApp." />
          )}
        </section>

        <section className="space-y-6">
          <div className="card p-5">
            <h2 className="text-base font-semibold text-slate-900">Quick actions</h2>
            <div className="mt-4 grid gap-2.5">
              <button type="button" className="btn-primary justify-start" onClick={() => navigate('/customers?upload=1')}>
                <Upload size={17} /> Upload customer list
              </button>
              <button type="button" className="btn-secondary justify-start" onClick={() => navigate('/composer')}>
                <PenLine size={17} /> Create a campaign
              </button>
              <button type="button" className="btn-secondary justify-start" onClick={() => navigate('/customers')}>
                <Users size={17} /> View customers
              </button>
              <button type="button" className="btn-secondary justify-start" onClick={() => navigate('/campaigns')}>
                <Send size={17} /> View campaigns
              </button>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-base font-semibold text-slate-900">Getting started</h2>
            <ol className="mt-3 space-y-2.5">
              {steps.map((s, i) => (
                <li key={s.label}>
                  <Link to={s.to} className="flex items-start gap-3 rounded-lg text-sm hover:text-brand-700">
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${s.done ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {s.done ? '✓' : i + 1}
                    </span>
                    <span className={s.done ? 'text-slate-400 line-through' : 'text-slate-700'}>{s.label}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="flex items-center justify-between px-5 pb-3 pt-5">
          <h2 className="text-base font-semibold text-slate-900">Recent campaign activity</h2>
          <Link to="/campaigns" className="text-sm font-semibold text-brand-700 hover:underline">View all</Link>
        </div>
        <DataTable
          caption="Recent campaigns"
          columns={columns}
          rows={recent}
          empty={<EmptyState compact icon={Megaphone} title="No campaigns yet" text="Your prepared campaigns will be listed here." action={<Link to="/composer" className="btn-primary">Create a campaign</Link>} />}
        />
      </section>
    </div>
  );
}
