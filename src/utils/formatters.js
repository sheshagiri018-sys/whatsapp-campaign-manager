/** Small, dependency-free helpers used across the app. */

export function uid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatNumber(n) {
  const value = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('en-IN').format(value);
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatPercent(part, whole) {
  if (!whole || whole <= 0) return '—';
  return `${((part / whole) * 100).toFixed(1)}%`;
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function monthKey(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

const NAME_TOKEN = /\{\{\s*customer_name\s*\}\}/gi;

/** Replace {{customer_name}} with a real name (used for previews only). */
export function personalize(text, name) {
  return String(text || '').replace(NAME_TOKEN, name || 'Customer');
}

/** WhatsApp templates number their variables: {{customer_name}} becomes {{1}}. */
export function toTemplateBody(text) {
  return String(text || '').replace(NAME_TOKEN, '{{1}}');
}

/** Count real characters (an emoji counts as one, not two). */
export function charCount(text) {
  return Array.from(String(text || '')).length;
}

const FORMAT_RE = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;

/**
 * Turns WhatsApp-style text (*bold*, _italic_, ~strike~) into lines of styled parts.
 * Returned as plain data so it can be rendered safely without innerHTML.
 */
export function parseWhatsAppText(text) {
  return String(text || '')
    .split('\n')
    .map((line) =>
      line
        .split(FORMAT_RE)
        .filter((part) => part !== '')
        .map((part) => {
          if (part.length > 2) {
            const first = part[0];
            const last = part[part.length - 1];
            if (first === '*' && last === '*') return { text: part.slice(1, -1), bold: true };
            if (first === '_' && last === '_') return { text: part.slice(1, -1), italic: true };
            if (first === '~' && last === '~') return { text: part.slice(1, -1), strike: true };
          }
          return { text: part };
        }),
    );
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(filename, text, mime = 'text/plain') {
  downloadBlob(filename, new Blob([text], { type: `${mime};charset=utf-8` }));
}
