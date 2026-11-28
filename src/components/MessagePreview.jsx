import { Check, FileText } from 'lucide-react';
import { parseWhatsAppText, personalize, formatFileSize } from '../utils/formatters';

/**
 * WhatsApp-style preview bubble. Pure display: it never sends anything.
 * media: { kind: 'image' | 'pdf', url?: string, name: string, size?: number, missing?: boolean }
 */
export default function MessagePreview({ message, media, businessName, sampleName = 'Customer' }) {
  const text = personalize(message, sampleName);
  const lines = parseWhatsAppText(text);
  const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  const hasText = text.trim().length > 0;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="flex items-center gap-3 bg-brand-800 px-4 py-3 text-white">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm font-bold">
          {(businessName || 'B').charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{businessName || 'Your Business'}</p>
          <p className="text-[11px] text-white/70">Preview only: nothing is sent</p>
        </div>
      </div>

      <div className="min-h-[220px] bg-[#efeae2] p-3.5" style={{ backgroundImage: 'radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1px)', backgroundSize: '14px 14px' }}>
        <div className="ml-auto max-w-[88%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-1.5 shadow-sm">
          {media ? (
            media.kind === 'image' && media.url ? (
              <img src={media.url} alt="Attached picture preview" className="mb-1.5 max-h-56 w-full rounded-lg object-cover" />
            ) : (
              <div className="mb-1.5 flex items-center gap-3 rounded-lg bg-white/70 p-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${media.kind === 'pdf' ? 'bg-red-100 text-red-600' : 'bg-slate-200 text-slate-500'}`}>
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{media.name}</p>
                  <p className="text-xs text-slate-500">
                    {media.kind === 'pdf' ? 'PDF' : 'Image'}
                    {media.size ? ` · ${formatFileSize(media.size)}` : ''}
                    {media.missing ? ' · attach again to preview' : ''}
                  </p>
                </div>
              </div>
            )
          ) : null}
          <div className="px-1.5 pb-0.5 pt-0.5 text-[13.5px] leading-snug text-slate-900">
            {hasText ? (
              lines.map((parts, i) => (
                <p key={i} className="whitespace-pre-wrap break-words">
                  {parts.length === 0
                    ? ' '
                    : parts.map((p, j) => (
                        <span key={j} className={`${p.bold ? 'font-bold' : ''} ${p.italic ? 'italic' : ''} ${p.strike ? 'line-through' : ''}`}>
                          {p.text}
                        </span>
                      ))}
                </p>
              ))
            ) : (
              <p className="text-slate-400">Your message will appear here as you type.</p>
            )}
            <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-slate-500">
              {time}
              <Check size={12} className="text-slate-400" aria-hidden="true" />
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
