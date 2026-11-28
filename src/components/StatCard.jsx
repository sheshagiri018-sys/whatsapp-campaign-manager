import { Link } from 'react-router-dom';
import { formatNumber } from '../utils/formatters';

const TONES = {
  green: 'bg-brand-50 text-brand-700',
  blue: 'bg-sky-50 text-sky-700',
  red: 'bg-red-50 text-red-600',
  amber: 'bg-amber-50 text-amber-700',
  slate: 'bg-slate-100 text-slate-600',
  violet: 'bg-violet-50 text-violet-700',
};

export default function StatCard({ label, value, icon: Icon, tone = 'slate', hint, to }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {Icon ? (
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONES[tone] || TONES.slate}`}>
            <Icon size={18} />
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{typeof value === 'number' ? formatNumber(value) : value}</p>
      {hint ? <p className="mt-1.5 text-xs leading-snug text-slate-500">{hint}</p> : null}
    </>
  );
  const cls = 'card block p-5 transition-shadow';
  return to ? (
    <Link to={to} className={`${cls} hover:shadow-pop`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
