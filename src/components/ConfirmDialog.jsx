import { AlertTriangle, HelpCircle } from 'lucide-react';
import Modal from './Modal';

/** Rendered once by AppProvider. Open it with `await confirm({ title, message, ... })`. */
export default function ConfirmDialog({ state, onAnswer }) {
  const danger = state?.tone === 'danger';
  return (
    <Modal
      open={Boolean(state)}
      onClose={() => onAnswer(false)}
      title={state?.title || 'Are you sure?'}
      size="sm"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={() => onAnswer(false)}>
            {state?.cancelLabel || 'Cancel'}
          </button>
          <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} onClick={() => onAnswer(true)}>
            {state?.confirmLabel || 'Yes, continue'}
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        <div className={`mt-0.5 shrink-0 ${danger ? 'text-red-600' : 'text-brand-700'}`}>
          {danger ? <AlertTriangle size={22} /> : <HelpCircle size={22} />}
        </div>
        <p className="text-sm leading-relaxed text-slate-600">{state?.message}</p>
      </div>
    </Modal>
  );
}
