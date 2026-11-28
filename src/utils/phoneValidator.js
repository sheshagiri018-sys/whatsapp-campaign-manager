/**
 * Phone number cleaning and validation.
 *
 * Rules:
 *  - Numbers WITHOUT a country code are treated as belonging to the default country
 *    (India, +91, unless the user changes it in Settings).
 *  - Indian numbers must have 10 digits and start with 6, 7, 8 or 9.
 *  - Other countries are accepted only when written with a country code (+ or 00 prefix),
 *    and must have 8 to 15 digits in total (the international E.164 limit).
 *
 * Every function returns plain data and never throws.
 */

export const COUNTRY_OPTIONS = [
  { cc: '91', label: 'India (+91)' },
  { cc: '1', label: 'USA / Canada (+1)' },
  { cc: '44', label: 'United Kingdom (+44)' },
  { cc: '971', label: 'United Arab Emirates (+971)' },
  { cc: '966', label: 'Saudi Arabia (+966)' },
  { cc: '974', label: 'Qatar (+974)' },
  { cc: '968', label: 'Oman (+968)' },
  { cc: '965', label: 'Kuwait (+965)' },
  { cc: '973', label: 'Bahrain (+973)' },
  { cc: '65', label: 'Singapore (+65)' },
  { cc: '60', label: 'Malaysia (+60)' },
  { cc: '61', label: 'Australia (+61)' },
  { cc: '977', label: 'Nepal (+977)' },
  { cc: '94', label: 'Sri Lanka (+94)' },
  { cc: '880', label: 'Bangladesh (+880)' },
  { cc: '92', label: 'Pakistan (+92)' },
  { cc: '49', label: 'Germany (+49)' },
  { cc: '27', label: 'South Africa (+27)' },
];

const ok = (e164) => ({ valid: true, e164, reason: '' });
const fail = (reason) => ({ valid: false, e164: '', reason });

/** Turns whatever Excel gave us (text, number, scientific notation) into plain text. */
export function cleanPhoneInput(input) {
  if (input === null || input === undefined) return '';
  if (typeof input === 'number') {
    return Number.isFinite(input) ? String(input) : '';
  }
  let s = String(input).trim();
  if (!s) return '';
  s = s.replace(/^'+/, ''); // Excel "text" prefix
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) s = n.toFixed(0);
  }
  s = s.replace(/\.0+$/, '');
  // Some sheets list two numbers in one cell ("98765 43210 / 91234 56789"): keep the first.
  const first = s
    .split(/[/;,|]/)
    .map((p) => p.trim())
    .find((p) => /\d/.test(p));
  return first ?? s;
}

function indian(n) {
  if (n.length < 10) return fail(`Too short: Indian mobile numbers have 10 digits (found ${n.length})`);
  if (n.length > 10) return fail(`Too long: Indian mobile numbers have 10 digits (found ${n.length})`);
  if (!/^[6-9]/.test(n)) return fail('Indian mobile numbers start with 6, 7, 8 or 9');
  if (/^(\d)\1{9}$/.test(n)) return fail('Number looks fake (one digit repeated)');
  return ok(`+91${n}`);
}

/**
 * @param {unknown} input        raw cell value
 * @param {string}  defaultCC    default country code without "+", e.g. "91"
 * @returns {{valid:boolean, e164:string, reason:string}}
 */
export function normalizePhone(input, defaultCC = '91') {
  const cleaned = cleanPhoneInput(input);
  if (!cleaned) return fail('Mobile number is missing');

  let s = cleaned.replace(/[\s\-() ]/g, '');
  let explicit = false;
  if (s.startsWith('+')) {
    explicit = true;
    s = s.slice(1);
  } else if (s.startsWith('00')) {
    explicit = true;
    s = s.slice(2);
  }
  if (!/^\d+$/.test(s)) return fail('Number contains letters or symbols');

  if (explicit) {
    if (s.startsWith('91')) return indian(s.slice(2));
    if (s.startsWith('0')) return fail('Country code cannot start with 0');
    if (s.length < 8) return fail('Number is too short');
    if (s.length > 15) return fail('Number is too long');
    return ok(`+${s}`);
  }

  const cc = String(defaultCC || '91').replace(/\D/g, '') || '91';
  if (cc === '91') {
    let n = s;
    if (n.length === 12 && n.startsWith('91')) n = n.slice(2);
    else if (n.length === 11 && n.startsWith('0')) n = n.slice(1);
    return indian(n);
  }

  const national = s.replace(/^0+/, '');
  const full = national.startsWith(cc) && national.length >= cc.length + 8 ? national : `${cc}${national}`;
  if (full.length < 8) return fail('Number is too short');
  if (full.length > 15) return fail('Number is too long');
  return ok(`+${full}`);
}

/** "+919876543210" -> "+91 98765 43210" */
export function formatPhone(e164) {
  if (!e164) return '';
  if (/^\+91\d{10}$/.test(e164)) return `+91 ${e164.slice(3, 8)} ${e164.slice(8)}`;
  return e164;
}

/** "+919876543210" -> "+91 98••• ••210" (hides the middle digits on screen) */
export function maskPhone(e164) {
  if (!e164) return '';
  if (/^\+91\d{10}$/.test(e164)) return `+91 ${e164.slice(3, 5)}••• ••${e164.slice(-3)}`;
  if (e164.length <= 7) return e164;
  return `${e164.slice(0, 4)}•••••${e164.slice(-3)}`;
}
