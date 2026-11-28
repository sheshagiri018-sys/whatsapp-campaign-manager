import { STATUS_LABELS } from '../utils/constants';

const STATUS_STYLES = {
  draft: 'bg-slate-100 text-slate-700 ring-slate-200',
  ready: 'bg-sky-50 text-sky-800 ring-sky-200',
  processing: 'bg-amber-50 text-amber-800 ring-amber-200',
  completed: 'bg-brand-50 text-brand-800 ring-brand-200',
  failed: 'bg-red-50 text-red-700 ring-red-200',
};

export default function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLES[status] || STATUS_STYLES.draft}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function DemoBadge({ className = '' }) {
  return (
    <span
      title="Example data to show how the dashboard looks. It is not real WhatsApp data."
      className={`inline-flex items-center rounded-md bg-violet-50 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200 ${className}`}
    >
      Demo
    </span>
  );
}
