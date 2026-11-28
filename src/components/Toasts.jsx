import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const STYLES = {
  success: { icon: CheckCircle2, cls: 'border-brand-200 bg-white text-slate-800', iconCls: 'text-brand-600' },
  error: { icon: AlertCircle, cls: 'border-red-200 bg-white text-slate-800', iconCls: 'text-red-600' },
  info: { icon: Info, cls: 'border-slate-200 bg-white text-slate-800', iconCls: 'text-slate-500' },
};

export default function Toasts({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => {
        const s = STYLES[t.type] || STYLES.info;
        const Icon = s.icon;
        return (
          <div key={t.id} className={`pointer-events-auto flex animate-fade-in items-start gap-3 rounded-xl border p-3.5 shadow-pop ${s.cls}`}>
            <Icon size={20} className={`mt-0.5 shrink-0 ${s.iconCls}`} />
            <p className="flex-1 text-sm leading-snug">{t.message}</p>
            <button type="button" onClick={() => onDismiss(t.id)} className="text-slate-400 hover:text-slate-700" aria-label="Dismiss message">
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
