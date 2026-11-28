import { HelpCircle } from 'lucide-react';

/** A small "?" icon that explains something on hover, focus or tap. */
export default function InfoTip({ text, label = 'More information' }) {
  return (
    <span className="group relative inline-flex align-middle">
      <button type="button" aria-label={label} className="rounded-full text-slate-400 hover:text-slate-600">
        <HelpCircle size={15} />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-56 -translate-x-1/2 rounded-lg bg-navy-800 p-2.5 text-xs font-normal leading-snug text-white opacity-0 shadow-pop transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}
