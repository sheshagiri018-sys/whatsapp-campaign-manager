import { Paperclip } from 'lucide-react';
import StatusBadge, { DemoBadge } from './StatusBadge';
import MessagePreview from './MessagePreview';
import Notice from './Notice';
import { CATEGORY_LABELS } from '../utils/constants';
import { formatDate, formatNumber, formatPercent } from '../utils/formatters';

function Metric({ label, value, note }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3.5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
      {note ? <p className="mt-0.5 text-[11px] text-slate-500">{note}</p> : null}
    </div>
  );
}

/** Full details of one campaign (used inside the "View details" window). */
export default function CampaignCard({ campaign, businessName }) {
  const c = campaign;
  const hasResults = c.isDemo || c.sent > 0 || c.delivered > 0 || c.failed > 0;
  const dash = '—';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={c.status} />
        {c.isDemo ? <DemoBadge /> : null}
        <span className="text-sm text-slate-500">
          {CATEGORY_LABELS[c.category] || 'Campaign'} · Created {formatDate(c.createdAt)}
        </span>
      </div>

      {c.status === 'ready' ? (
        <Notice tone="info" title="Prepared, but not sent">
          This campaign is saved and ready. It will only be sent after the official WhatsApp Business connection is set up
          and an approved message template is available.
        </Notice>
      ) : null}
      {c.status === 'draft' && !c.isDemo ? (
        <Notice tone="info">This is a draft. Open it to keep editing, then prepare it when you are happy.</Notice>
      ) : null}
      {c.isDemo ? (
        <Notice tone="warning" title="Demo example">
          These numbers are made-up examples. They are not real WhatsApp results.
        </Notice>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Intended recipients" value={formatNumber(c.recipientCount || 0)} />
        <Metric label="Sent" value={hasResults ? formatNumber(c.sent) : dash} note={hasResults ? null : 'Not sent'} />
        <Metric
          label="Delivered"
          value={hasResults ? formatNumber(c.delivered) : dash}
          note={hasResults ? (c.isDemo ? `${formatPercent(c.delivered, c.sent)} (demo)` : formatPercent(c.delivered, c.sent)) : 'Needs WhatsApp confirmation'}
        />
        <Metric label="Failed" value={hasResults ? formatNumber(c.failed) : dash} note={hasResults ? formatPercent(c.failed, c.sent) : null} />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Message</h3>
          <div className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700">
            {c.message || 'No message written yet.'}
          </div>
          {c.media ? (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Paperclip size={15} /> {c.media.name}
            </p>
          ) : null}
        </div>
        <MessagePreview
          message={c.message}
          businessName={businessName}
          media={c.media ? { kind: c.media.kind, name: c.media.name, size: c.media.size, missing: true } : null}
        />
      </div>
    </div>
  );
}
