import * as XLSX from 'xlsx';
import { MAX_IMPORT_BYTES, CONSENT, CONSENT_LABELS } from './constants';
import { annotateContacts } from './contacts';
import { cleanPhoneInput, normalizePhone } from './phoneValidator';
import { downloadBlob, uid } from './formatters';

/** Excel / CSV reading, column detection, contact building and export. */

export const ACCEPTED_EXTENSIONS = ['xlsx', 'xls', 'csv'];

export function fileExtension(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

export function validateImportFile(file) {
  if (!file) return { ok: false, error: 'Please choose a file first.' };
  const ext = fileExtension(file.name);
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return {
      ok: false,
      error: `“${file.name}” is not supported. Please upload an Excel file (.xlsx or .xls) or a CSV file.`,
    };
  }
  if (file.size === 0) return { ok: false, error: 'This file is empty.' };
  if (file.size > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'This file is larger than 10 MB. Please split it into smaller files.' };
  }
  return { ok: true, error: '' };
}

export function parseWorkbookBuffer(buffer, isCsv = false) {
  let wb;
  try {
    wb = XLSX.read(buffer, isCsv ? { type: 'array', raw: true, codepage: 65001 } : { type: 'array' });
  } catch {
    throw new Error('We could not read this file. It may be damaged or protected with a password.');
  }
  if (!wb || !wb.SheetNames || wb.SheetNames.length === 0) {
    throw new Error('This file does not contain any sheets.');
  }
  return wb;
}

export async function readWorkbook(file) {
  const buffer = await file.arrayBuffer();
  return parseWorkbookBuffer(buffer, fileExtension(file.name) === 'csv');
}

export function colLetter(i) {
  let n = i;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

function cellText(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  return String(v).replace(/\s+/g, ' ').trim().slice(0, 100);
}

function nonEmptyCount(row) {
  return row.filter((c) => cellText(c) !== '').length;
}

/**
 * Reads one worksheet into { headers, rows }.
 * When the first rows are titles (one filled cell), the heading row is found automatically.
 */
export function sheetToTable(workbook, sheetName, hasHeader = true) {
  const ws = workbook.Sheets[sheetName];
  if (!ws) return { headers: [], rows: [] };
  const aoa = XLSX.utils
    .sheet_to_json(ws, { header: 1, defval: '', blankrows: false, raw: true })
    .filter((r) => Array.isArray(r) && nonEmptyCount(r) > 0);
  if (aoa.length === 0) return { headers: [], rows: [] };

  const colCount = Math.max(...aoa.map((r) => r.length));
  const pad = (r) => Array.from({ length: colCount }, (_, i) => (r[i] === undefined ? '' : r[i]));

  let headerIndex = -1;
  if (hasHeader) {
    const maxFilled = Math.max(...aoa.slice(0, 10).map(nonEmptyCount));
    headerIndex = maxFilled <= 1 ? 0 : aoa.slice(0, 10).findIndex((r) => nonEmptyCount(r) >= 2);
    if (headerIndex < 0) headerIndex = 0;
  }

  const headers = Array.from({ length: colCount }, (_, i) => {
    const h = hasHeader ? cellText(aoa[headerIndex][i]) : '';
    return h || `Column ${colLetter(i)}`;
  });
  const rows = aoa.slice(hasHeader ? headerIndex + 1 : 0).map(pad);
  return { headers, rows };
}

const PHONE_WORDS = /\b(no|number|num|phone|mobile|mob|cell|tel|telephone|whatsapp|contact|ph)\b|mobile|phone|whatsapp/i;
const NAME_WORDS = /name|naam|customer|client|party|person/i;

/** Guess which columns hold the name and the mobile number. */
export function detectColumns(headers, rows = []) {
  let phoneIdx = -1;
  let nameIdx = -1;

  const lower = headers.map((h) => String(h).toLowerCase());
  const phoneOrder = ['whatsapp', 'mobile', 'mob', 'phone', 'cell', 'contact', 'number', 'tel'];
  for (const word of phoneOrder) {
    const i = lower.findIndex((h) => h.includes(word));
    if (i >= 0) {
      phoneIdx = i;
      break;
    }
  }

  nameIdx = lower.findIndex((h, i) => i !== phoneIdx && NAME_WORDS.test(h) && !PHONE_WORDS.test(h));
  if (nameIdx < 0) {
    nameIdx = lower.findIndex((h, i) => i !== phoneIdx && /name|naam/.test(h));
  }

  const sample = rows.slice(0, 200);
  if (phoneIdx < 0 && sample.length) {
    let best = { idx: -1, ratio: 0 };
    for (let c = 0; c < headers.length; c += 1) {
      const filled = sample.filter((r) => cleanPhoneInput(r[c]) !== '');
      if (!filled.length) continue;
      const good = filled.filter((r) => normalizePhone(r[c]).valid).length;
      const ratio = good / filled.length;
      if (ratio > best.ratio) best = { idx: c, ratio };
    }
    if (best.ratio >= 0.5) phoneIdx = best.idx;
  }

  if (nameIdx < 0 && sample.length) {
    for (let c = 0; c < headers.length; c += 1) {
      if (c === phoneIdx) continue;
      const filled = sample.filter((r) => cellText(r[c]) !== '');
      if (!filled.length) continue;
      const texty = filled.filter((r) => /[A-Za-zऀ-ॿ]/.test(cellText(r[c]))).length;
      if (texty / filled.length >= 0.6) {
        nameIdx = c;
        break;
      }
    }
  }

  return { nameIdx, phoneIdx, confident: nameIdx >= 0 && phoneIdx >= 0 };
}

/** Turns table rows into contact records. Never throws on a bad row. */
export function buildContacts(rows, { nameIdx, phoneIdx, defaultCC = '91', source = 'Import' }) {
  const contacts = [];
  let skippedEmpty = 0;
  const now = new Date().toISOString();

  for (const rawRow of rows) {
    const row = Array.isArray(rawRow) ? rawRow : [];
    const name = nameIdx >= 0 ? cellText(row[nameIdx]) : '';
    const rawPhone = phoneIdx >= 0 ? row[phoneIdx] : '';
    if (!name && !cleanPhoneInput(rawPhone)) {
      skippedEmpty += 1;
      continue;
    }
    const result = normalizePhone(rawPhone, defaultCC);
    contacts.push({
      id: uid(),
      name: name || 'Unnamed customer',
      phone: result.valid ? result.e164 : '',
      rawPhone: cellText(rawPhone).slice(0, 40),
      valid: result.valid,
      reason: result.reason,
      consent: CONSENT.NOT_CONFIRMED,
      source,
      addedAt: now,
    });
  }
  return { contacts, skippedEmpty };
}

/** Works out valid / invalid / duplicate counts BEFORE the user confirms the import. */
export function summarizeImport(newContacts, existing = [], mode = 'add') {
  const combined = mode === 'replace' ? newContacts : [...existing, ...newContacts];
  const annotated = annotateContacts(combined);
  const newIds = new Set(newContacts.map((c) => c.id));
  const summary = { total: newContacts.length, valid: 0, invalid: 0, duplicate: 0 };
  for (const c of annotated) {
    if (!newIds.has(c.id)) continue;
    if (c.validation === 'invalid') summary.invalid += 1;
    else if (c.validation === 'duplicate') summary.duplicate += 1;
    else summary.valid += 1;
  }
  return summary;
}

/* ------------------------------ Export ------------------------------ */

/** Stops spreadsheet programs from running text that starts with = + - @ as a formula. */
export function safeCell(value) {
  const s = String(value ?? '');
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function writeRows(rows, sheetName, filename, format = 'xlsx') {
  const ws = XLSX.utils.json_to_sheet(rows);
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    downloadBlob(`${filename}.csv`, new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
    return;
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function contactsToRows(contacts, format = 'xlsx') {
  return contacts.map((c) => ({
    'Customer Name': safeCell(c.name),
    // CSV: no "+" so spreadsheet programs do not treat the number as a formula.
    'Mobile Number': format === 'csv' ? (c.phone || '').replace('+', '') : c.phone || safeCell(c.rawPhone),
    Validation: c.validation === 'valid' ? 'Valid' : c.validation === 'duplicate' ? 'Duplicate' : 'Invalid',
    'Marketing Consent': CONSENT_LABELS[c.consent] || CONSENT_LABELS.not_confirmed,
  }));
}

export function exportContacts(contacts, { format = 'xlsx', filename = 'customers' } = {}) {
  writeRows(contactsToRows(contacts, format), 'Customers', filename, format);
}

export function downloadSampleTemplate() {
  const rows = [
    { 'Customer Name': 'Sample Customer One', 'Mobile Number': '9876500001' },
    { 'Customer Name': 'Sample Customer Two', 'Mobile Number': '+91 98765 00002' },
    { 'Customer Name': 'Sample Customer Three', 'Mobile Number': '09876500003' },
  ];
  writeRows(rows, 'Customers', 'customer-list-sample', 'xlsx');
}
