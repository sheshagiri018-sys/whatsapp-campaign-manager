import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { cleanPhoneInput, maskPhone, normalizePhone } from '../utils/phoneValidator';
import {
  buildContacts,
  contactsToRows,
  detectColumns,
  parseWorkbookBuffer,
  safeCell,
  sheetToTable,
  summarizeImport,
  validateImportFile,
} from '../utils/excelParser';
import { annotateContacts, computeStats, filterContacts, getGroups, resolveRecipients } from '../utils/contacts';
import { charCount, parseWhatsAppText, personalize, toTemplateBody } from '../utils/formatters';
import { buildTemplateRequest, checkConnection, handleApiError, sendTemplateMessages } from '../services/whatsappService';

const contact = (over) => ({
  id: Math.random().toString(36).slice(2),
  name: 'Test',
  phone: '+919876543210',
  rawPhone: '9876543210',
  valid: true,
  reason: '',
  consent: 'not_confirmed',
  source: 'file.xlsx',
  ...over,
});

describe('phone validation', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['98765 43210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['+91-98765-43210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['00919876543210', '+919876543210'],
    [9876543210, '+919876543210'],
    ['9.87654321E9', '+919876543210'],
    ['9876543210.0', '+919876543210'],
    ["'9876543210", '+919876543210'],
    ['98765 43210 / 91234 56789', '+919876543210'],
    ['+14155552671', '+14155552671'],
    ['+44 7911 123456', '+447911123456'],
    ['0044 7911 123456', '+447911123456'],
  ])('accepts %s', (input, expected) => {
    const r = normalizePhone(input);
    expect(r.valid).toBe(true);
    expect(r.e164).toBe(expected);
  });

  it.each([
    [''],
    [null],
    [undefined],
    ['12345'],
    ['abcdefghij'],
    ['5876543210'],
    ['98765432100'],
    ['9999999999'],
    ['+91 12345 67890'],
    ['+1234'],
    ['98765-4321x'],
    [12345.5],
  ])('rejects %s with a reason', (input) => {
    const r = normalizePhone(input);
    expect(r.valid).toBe(false);
    expect(r.reason.length).toBeGreaterThan(0);
  });

  it('uses another default country when set', () => {
    expect(normalizePhone('7911123456', '44').e164).toBe('+447911123456');
    expect(normalizePhone('07911123456', '44').e164).toBe('+447911123456');
  });

  it('masks numbers', () => {
    expect(maskPhone('+919876543210')).toBe('+91 98••• ••210');
    expect(maskPhone('+14155552671')).not.toContain('5552');
  });

  it('cleans Excel number values', () => {
    expect(cleanPhoneInput(9876543210)).toBe('9876543210');
    expect(cleanPhoneInput('  ')).toBe('');
  });
});

describe('duplicates, consent and eligibility', () => {
  it('flags the second occurrence as duplicate and counts correctly', () => {
    const list = [
      contact({ id: 'a', name: 'A', consent: 'opted_in' }),
      contact({ id: 'b', name: 'B', consent: 'opted_in' }),
      contact({ id: 'c', phone: '', valid: false }),
      contact({ id: 'd', phone: '+919000000001', consent: 'opted_in' }),
      contact({ id: 'e', phone: '+919000000002', consent: 'not_confirmed' }),
    ];
    const ann = annotateContacts(list);
    expect(ann.map((c) => c.validation)).toEqual(['valid', 'duplicate', 'invalid', 'valid', 'valid']);
    const s = computeStats(ann);
    expect(s).toMatchObject({ total: 5, valid: 3, invalid: 1, duplicate: 1, eligible: 2, optedIn: 3 });
    expect(s.valid + s.invalid + s.duplicate).toBe(s.total);
    expect(s.excluded).toEqual({ invalid: 1, duplicate: 1, notConfirmed: 1, optedOut: 0 });
  });

  it('only opted-in, valid, unique contacts are eligible', () => {
    const ann = annotateContacts([
      contact({ id: '1', phone: '+919000000001', consent: 'opted_in' }),
      contact({ id: '2', phone: '+919000000002', consent: 'not_confirmed' }),
      contact({ id: '3', phone: '+919000000003', consent: 'opted_out' }),
      contact({ id: '4', phone: '', valid: false, consent: 'opted_in' }),
    ]);
    expect(ann.filter((c) => c.eligible).map((c) => c.id)).toEqual(['1']);
  });

  it('blocks a number everywhere when any record of it is opted out', () => {
    const ann = annotateContacts([
      contact({ id: 'x', consent: 'opted_in' }),
      contact({ id: 'y', consent: 'opted_out' }),
    ]);
    expect(ann.find((c) => c.id === 'x').eligible).toBe(false);
    expect(ann.find((c) => c.id === 'x').blocked).toBe(true);
  });

  it('removing the first record promotes the duplicate', () => {
    const ann = annotateContacts([contact({ id: 'b', consent: 'opted_in' })]);
    expect(ann[0].validation).toBe('valid');
    expect(ann[0].eligible).toBe(true);
  });

  it('filters by search, validation and consent', () => {
    const ann = annotateContacts([
      contact({ id: '1', name: 'Ramesh Kumar', phone: '+919000000001', rawPhone: '9000000001', consent: 'opted_in' }),
      contact({ id: '2', name: 'Sunita', phone: '+919000000002', rawPhone: '9000000002' }),
      contact({ id: '3', name: 'Bad', phone: '', rawPhone: '12', valid: false }),
    ]);
    expect(filterContacts(ann, { search: 'ramesh' }).map((c) => c.id)).toEqual(['1']);
    expect(filterContacts(ann, { search: '90000000' }).length).toBe(2);
    expect(filterContacts(ann, { validation: 'invalid' }).map((c) => c.id)).toEqual(['3']);
    expect(filterContacts(ann, { consent: 'opted_in' }).map((c) => c.id)).toEqual(['1']);
  });

  it('resolves recipients for all, selected and group modes (eligible only)', () => {
    const ann = annotateContacts([
      contact({ id: '1', phone: '+919000000001', consent: 'opted_in', source: 'a.xlsx' }),
      contact({ id: '2', phone: '+14155552671', consent: 'opted_in', source: 'b.xlsx' }),
      contact({ id: '3', phone: '+919000000003', consent: 'not_confirmed', source: 'a.xlsx' }),
    ]);
    expect(resolveRecipients(ann, { mode: 'all' }).map((c) => c.id)).toEqual(['1', '2']);
    expect(resolveRecipients(ann, { mode: 'selected', selectedIds: new Set(['2', '3']) }).map((c) => c.id)).toEqual(['2']);
    expect(resolveRecipients(ann, { mode: 'group', groupKeys: ['country:IN'] }).map((c) => c.id)).toEqual(['1']);
    expect(resolveRecipients(ann, { mode: 'group', groupKeys: [] })).toEqual([]);
    expect(getGroups(ann).map((g) => g.key)).toEqual(['country:IN', 'country:INTL', 'source:a.xlsx', 'source:b.xlsx']);
  });
});

describe('Excel and CSV import', () => {
  const makeBuffer = (aoa, sheetName = 'Customers', extra) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheetName);
    if (extra) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(extra.aoa), extra.name);
    return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  };

  it('reads a workbook, detects columns and builds contacts', () => {
    const buf = makeBuffer([
      ['Sr', 'Customer Name', 'Mobile No'],
      [1, 'Ramesh', 9876543210],
      [2, 'Sunita', '98765 43211'],
      [3, 'Bad Number', '12345'],
      [4, 'Dup', 9876543210],
      [null, null, null],
      [5, 'No Number', ''],
    ]);
    const wb = parseWorkbookBuffer(buf);
    const t = sheetToTable(wb, wb.SheetNames[0], true);
    expect(t.headers).toEqual(['Sr', 'Customer Name', 'Mobile No']);
    const map = detectColumns(t.headers, t.rows);
    expect(map).toMatchObject({ nameIdx: 1, phoneIdx: 2, confident: true });
    const built = buildContacts(t.rows, { ...map, source: 't.xlsx' });
    expect(built.contacts.length).toBe(5);
    const sum = summarizeImport(built.contacts, [], 'add');
    expect(sum).toEqual({ total: 5, valid: 2, invalid: 2, duplicate: 1 });
    expect(built.contacts.every((c) => c.consent === 'not_confirmed')).toBe(true);
  });

  it('finds the heading row below a title row', () => {
    const wb = parseWorkbookBuffer(makeBuffer([['ABC TRADERS CUSTOMER LIST', '', ''], ['', '', ''], ['Name', 'Phone', 'City'], ['Anil', 9000000001, 'Pune']]));
    const t = sheetToTable(wb, 'Customers', true);
    expect(t.headers).toEqual(['Name', 'Phone', 'City']);
    expect(t.rows.length).toBe(1);
  });

  it('detects columns from the data when headings are missing', () => {
    const wb = parseWorkbookBuffer(makeBuffer([['Ramesh', 9876543210], ['Sunita', 9876543211], ['Anil', 9876543212]]));
    const t = sheetToTable(wb, 'Customers', false);
    expect(t.headers).toEqual(['Column A', 'Column B']);
    expect(detectColumns(t.headers, t.rows)).toMatchObject({ nameIdx: 0, phoneIdx: 1 });
  });

  it('lists several sheets', () => {
    const wb = parseWorkbookBuffer(makeBuffer([['Name', 'Mobile'], ['A', 9876543210]], 'One', { name: 'Two', aoa: [['Name', 'Mobile'], ['B', 9876543211]] }));
    expect(wb.SheetNames).toEqual(['One', 'Two']);
    expect(sheetToTable(wb, 'Two', true).rows[0][0]).toBe('B');
  });

  it('keeps a + sign and non-English names in CSV files', () => {
    const csv = 'Name,Mobile\nराम कुमार,+14155552671\nAnil,9876543210\n';
    const buf = new TextEncoder().encode(csv).buffer;
    const wb = parseWorkbookBuffer(buf, true);
    const t = sheetToTable(wb, wb.SheetNames[0], true);
    const built = buildContacts(t.rows, { ...detectColumns(t.headers, t.rows), source: 'x.csv' });
    expect(built.contacts[0].name).toBe('राम कुमार');
    expect(built.contacts[0].phone).toBe('+14155552671');
    expect(built.contacts[1].phone).toBe('+919876543210');
  });

  it('survives malformed rows', () => {
    const built = buildContacts([null, 'text', [], ['Only Name'], [undefined, '9876543210']], { nameIdx: 0, phoneIdx: 1 });
    expect(built.contacts.map((c) => c.name)).toEqual(['Only Name', 'Unnamed customer']);
    expect(built.contacts[0].valid).toBe(false);
    expect(built.skippedEmpty).toBe(3);
  });

  it('rejects unsupported or oversized files and damaged data', () => {
    expect(validateImportFile({ name: 'list.pdf', size: 10 }).ok).toBe(false);
    expect(validateImportFile({ name: 'list.xlsx', size: 0 }).ok).toBe(false);
    expect(validateImportFile({ name: 'list.xlsx', size: 11 * 1024 * 1024 }).ok).toBe(false);
    expect(validateImportFile({ name: 'LIST.XLSX', size: 1000 }).ok).toBe(true);
    expect(validateImportFile({ name: 'a.csv', size: 1000 }).ok).toBe(true);
    expect(validateImportFile(null).ok).toBe(false);
    expect(() => parseWorkbookBuffer(new Uint8Array([1, 2, 3, 4]).buffer)).not.toThrow(/undefined/);
  });

  it('protects exported cells from spreadsheet formulas', () => {
    expect(safeCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(safeCell('Ramesh')).toBe('Ramesh');
    const rows = contactsToRows(annotateContacts([contact({ name: '@evil', consent: 'opted_in' })]), 'csv');
    expect(rows[0]['Customer Name']).toBe("'@evil");
    expect(rows[0]['Mobile Number']).toBe('919876543210');
    expect(rows[0]['Marketing Consent']).toBe('Opted in');
  });
});

describe('message helpers', () => {
  it('personalises and converts to a template body', () => {
    expect(personalize('Hi {{customer_name}}!', 'Ramesh')).toBe('Hi Ramesh!');
    expect(personalize('Hi {{ Customer_Name }}!', 'Ramesh')).toBe('Hi Ramesh!');
    expect(toTemplateBody('Hi {{customer_name}}, offer')).toBe('Hi {{1}}, offer');
  });
  it('parses bold, italic and strike without HTML', () => {
    const [line] = parseWhatsAppText('a *bold* _it_ ~gone~ <b>x</b>');
    expect(line.find((p) => p.bold).text).toBe('bold');
    expect(line.find((p) => p.italic).text).toBe('it');
    expect(line.find((p) => p.strike).text).toBe('gone');
    expect(line.map((p) => p.text).join('')).toContain('<b>x</b>');
  });
  it('counts emoji as one character', () => {
    expect(charCount('Hi 🪔')).toBe(4);
  });
});

describe('WhatsApp service (placeholder)', () => {
  it('reports not connected and never claims success', async () => {
    const r = await checkConnection();
    expect(r.connected).toBe(false);
    expect(r.state).toBe('not_configured');
  });
  it('refuses to send without a backend', async () => {
    await expect(sendTemplateMessages({ campaignId: 'c1', templateName: 't', recipientIds: ['1'] })).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    await expect(sendTemplateMessages({ campaignId: 'c1', templateName: 't', recipientIds: [] })).rejects.toMatchObject({ code: 'NO_RECIPIENTS' });
  });
  it('turns errors into plain messages', () => {
    expect(handleApiError(new Error('boom')).message).toMatch(/went wrong/i);
  });
  it('builds a template request', () => {
    const t = buildTemplateRequest({ name: 'Diwali Greetings!', category: 'festival', message: 'Hi {{customer_name}}', media: { kind: 'image' } });
    expect(t.name).toBe('diwali_greetings');
    expect(t.category).toBe('MARKETING');
    expect(t.components[0]).toEqual({ type: 'HEADER', format: 'IMAGE' });
    expect(t.components[1].text).toBe('Hi {{1}}');
  });
});
