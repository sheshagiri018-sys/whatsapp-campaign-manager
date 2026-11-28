import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

const TONES = {
  info: { cls: 'border-sky-200 bg-sky-50 text-sky-900', icon: Info, iconCls: 'text-sky-600' },
  warning: { cls: 'border-amber-200 bg-amber-50 text-amber-900', icon: AlertTriangle, iconCls: 'text-amber-600' },
  success: { cls: 'border-brand-200 bg-brand-50 text-brand-900', icon: CheckCircle2, iconCls: 'text-brand-600' },
  danger: { cls: 'border-red-200 bg-red-50 text-red-900', icon: XCircle, iconCls: 'text-red-600' },
};

export default function Notice({ tone = 'info', title, children, className = '' }) {
  const t = TONES[tone] || TONES.info;
  const Icon = t.icon;
  return (
    <div className={`flex gap-3 rounded-xl border p-4 text-sm ${t.cls} ${className}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon size={20} className={`mt-0.5 shrink-0 ${t.iconCls}`} />
      <div className="min-w-0 leading-relaxed">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={title ? 'mt-1' : ''}>{children}</div>
      </div>
    </div>
  );
}
