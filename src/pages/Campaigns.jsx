import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Eye, Megaphone, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import DataTable from '../components/DataTable';
import CampaignCard from '../components/CampaignCard';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import Notice from '../components/Notice';
import StatusBadge, { DemoBadge } from '../components/StatusBadge';
import { CAMPAIGN_STATUS, CATEGORY_LABELS, STATUS_LABELS } from '../utils/constants';
import { formatDate, formatNumber, uid } from '../utils/formatters';

/** Real results exist only when the API reported them; demo rows show example numbers. */
const hasResults = (c) => c.isDemo || c.sent > 0 || c.delivered > 0 || c.failed > 0;

export default function Campaigns() {
  const navigate = useNavigate();
  const { campaigns, settings, saveCampaign, deleteCampaign, toast, confirm } = useApp();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [viewId, setViewId] = useState(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...campaigns]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .filter((c) => (status === 'all' || c.status === status) && (!q || c.name.toLowerCase().includes(q)));
  }, [campaigns, search, status]);

  useEffect(() => setPage(1), [search, status]);

  const viewing = campaigns.find((c) => c.id === viewId) || null;
  const editable = (c) => !c.isDemo && [CAMPAIGN_STATUS.DRAFT, CAMPAIGN_STATUS.READY].includes(c.status);

  const duplicate = (c) => {
    const now = new Date().toISOString();
    saveCampaign({
      ...c,
      id: uid(),
      name: `${c.name} (copy)`,
      status: CAMPAIGN_STATUS.DRAFT,
      sent: 0,
      delivered: 0,
      failed: 0,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });
    toast('A copy was saved as a draft.');
    setViewId(null);
  };

  const remove = async (c) => {
    const ok = await confirm({
      title: 'Delete this campaign?',
      message: `“${c.name}” will be removed from your list. This cannot be undone.`,
      confirmLabel: 'Yes, delete',
      tone: 'danger',
    });
    if (!ok) return;
    deleteCampaign(c.id);
    if (viewId === c.id) setViewId(null);
    toast('Campaign deleted.');
  };

  const columns = [
    {
      key: 'name',
      header: 'Campaign',
      render: (c) => (
        <div className="flex items-center gap-2">
          <button type="button" className="text-left font-semibold text-slate-900 hover:text-brand-700 hover:underline" onClick={() => setViewId(c.id)}>
            {c.name}
          </button>
          {c.isDemo ? <DemoBadge /> : null}
        </div>
      ),
    },
    { key: 'category', header: 'Type', render: (c) => CATEGORY_LABELS[c.category] || '—' },
    { key: 'createdAt', header: 'Created', render: (c) => formatDate(c.createdAt) },
    { key: 'recipientCount', header: 'Recipients', className: 'text-right tabular-nums', render: (c) => formatNumber(c.recipientCount || 0) },
    { key: 'sent', header: 'Sent', className: 'text-right tabular-nums', render: (c) => (hasResults(c) ? formatNumber(c.sent) : '—') },
    { key: 'delivered', header: 'Delivered', className: 'text-right tabular-nums', render: (c) => (hasResults(c) ? formatNumber(c.delivered) : '—') },
    { key: 'failed', header: 'Failed', className: 'text-right tabular-nums', render: (c) => (hasResults(c) ? formatNumber(c.failed) : '—') },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (c) => (
        <div className="flex justify-end gap-1">
          <button type="button" className="btn-ghost !p-2" title="View details" aria-label={`View ${c.name}`} onClick={() => setViewId(c.id)}>
            <Eye size={16} />
          </button>
          {editable(c) ? (
            <button type="button" className="btn-ghost !p-2" title="Edit" aria-label={`Edit ${c.name}`} onClick={() => navigate(`/composer/${c.id}`)}>
              <Pencil size={16} />
            </button>
          ) : null}
          <button type="button" className="btn-ghost !p-2 hover:!text-red-600" title="Delete" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}>
            <Trash2 size={16} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-slate-600">Campaigns you prepared appear here. “Delivered” numbers only ever come from WhatsApp itself.</p>
        <Link to="/composer" className="btn-primary">
          <Plus size={17} /> New campaign
        </Link>
      </div>

      {campaigns.some((c) => !c.isDemo && c.status === CAMPAIGN_STATUS.READY) ? (
        <Notice tone="info" title="Prepared campaigns are waiting">
          Campaigns marked “Ready for API integration” have not been sent. Sending becomes possible after the WhatsApp Business connection is set up in a later stage.
        </Notice>
      ) : null}

      <div className="card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="search" className="input !pl-10" placeholder="Search campaigns" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search campaigns" />
          </div>
          <select className="input sm:w-64" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <DataTable
          caption="Campaigns"
          columns={columns}
          rows={rows}
          page={page}
          pageSize={10}
          onPageChange={setPage}
          empty={
            <EmptyState
              icon={Megaphone}
              title={campaigns.length === 0 ? 'No campaigns yet' : 'No campaigns match'}
              text={campaigns.length === 0 ? 'Create your first campaign to prepare a festival greeting or an offer.' : 'Try a different search or status.'}
              action={campaigns.length === 0 ? <Link to="/composer" className="btn-primary">Create a campaign</Link> : null}
            />
          }
        />
      </div>

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewId(null)}
        title={viewing?.name || 'Campaign'}
        size="lg"
        footer={
          viewing ? (
            <>
              <button type="button" className="btn-secondary" onClick={() => duplicate(viewing)}>
                <Copy size={16} /> Make a copy
              </button>
              {editable(viewing) ? (
                <button type="button" className="btn-primary" onClick={() => navigate(`/composer/${viewing.id}`)}>
                  <Pencil size={16} /> Edit campaign
                </button>
              ) : null}
              <button
                type="button"
                className="btn-secondary"
                disabled
                title="Sending needs the official WhatsApp Business connection, which is set up in a later stage."
              >
                Send (not available yet)
              </button>
            </>
          ) : null
        }
      >
        {viewing ? <CampaignCard campaign={viewing} businessName={settings.businessName} /> : null}
      </Modal>
    </div>
  );
}
