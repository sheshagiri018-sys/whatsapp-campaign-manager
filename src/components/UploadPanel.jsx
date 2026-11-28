import { useCallback, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-react';
import Modal from './Modal';
import Notice from './Notice';
import { useApp } from '../context/AppContext';
import {
  buildContacts,
  colLetter,
  detectColumns,
  downloadSampleTemplate,
  readWorkbook,
  sheetToTable,
  summarizeImport,
  validateImportFile,
} from '../utils/excelParser';
import { annotateContacts } from '../utils/contacts';
import { formatNumber } from '../utils/formatters';
import { maskPhone } from '../utils/phoneValidator';

/**
 * Three-step import window:
 *   1. choose a file  2. check the columns  3. summary
 * Nothing is saved until the user presses "Import customers". Nothing is ever sent.
 */
export default function UploadPanel({ open, onClose }) {
  const { contacts, settings, addContacts, toast, confirm } = useApp();
  const inputRef = useRef(null);

  const [step, setStep] = useState('choose');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  const [workbook, setWorkbook] = useState(null);
  const [sheetName, setSheetName] = useState('');
  const [hasHeader, setHasHeader] = useState(settings.firstRowHeadings);
  const [table, setTable] = useState({ headers: [], rows: [] });
  const [mapping, setMapping] = useState({ nameIdx: -1, phoneIdx: -1 });
  const [mode, setMode] = useState(settings.importMode);
  const [result, setResult] = useState(null);

  const reset = useCallback(() => {
    setStep('choose');
    setLoading(false);
    setError('');
    setFile(null);
    setWorkbook(null);
    setSheetName('');
    setTable({ headers: [], rows: [] });
    setMapping({ nameIdx: -1, phoneIdx: -1 });
    setResult(null);
    setHasHeader(settings.firstRowHeadings);
    setMode(settings.importMode);
  }, [settings.firstRowHeadings, settings.importMode]);

  const close = () => {
    reset();
    onClose();
  };

  const applySheet = useCallback((wb, name, header) => {
    const t = sheetToTable(wb, name, header);
    setTable(t);
    setMapping(detectColumns(t.headers, t.rows));
  }, []);

  const handleFile = async (picked) => {
    setError('');
    const check = validateImportFile(picked);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setLoading(true);
    try {
      const wb = await readWorkbook(picked);
      // Start on the first sheet that actually has rows.
      const firstWithData = wb.SheetNames.find((n) => sheetToTable(wb, n, true).rows.length > 0) || wb.SheetNames[0];
      setFile(picked);
      setWorkbook(wb);
      setSheetName(firstWithData);
      applySheet(wb, firstWithData, hasHeader);
      setStep('map');
    } catch (e) {
      setError(e?.message || 'We could not read this file.');
    } finally {
      setLoading(false);
    }
  };

  const onPick = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (picked) handleFile(picked);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const picked = e.dataTransfer?.files?.[0];
    if (picked) handleFile(picked);
  };

  const changeSheet = (name) => {
    setSheetName(name);
    applySheet(workbook, name, hasHeader);
  };

  const changeHeader = (value) => {
    setHasHeader(value);
    applySheet(workbook, sheetName, value);
  };

  const source = file?.name || 'Import';
  const built = useMemo(() => {
    if (step !== 'map' || mapping.phoneIdx < 0) return { contacts: [], skippedEmpty: 0 };
    return buildContacts(table.rows, { ...mapping, defaultCC: settings.defaultCountryCode, source });
  }, [step, table, mapping, settings.defaultCountryCode, source]);

  const summary = useMemo(() => summarizeImport(built.contacts, contacts, mode), [built, contacts, mode]);

  const previewRows = useMemo(() => {
    const ann = annotateContacts(built.contacts.slice(0, 5));
    return ann;
  }, [built]);

  const canImport = mapping.phoneIdx >= 0 && built.contacts.length > 0;

  const doImport = async () => {
    if (mode === 'replace' && contacts.length > 0) {
      const ok = await confirm({
        title: 'Replace your current customers?',
        message: `This will remove all ${formatNumber(contacts.length)} customers you already have and replace them with the new file. Consent choices will be lost. This cannot be undone.`,
        confirmLabel: 'Yes, replace them',
        tone: 'danger',
      });
      if (!ok) return;
    }
    addContacts(built.contacts, mode);
    setResult({ ...summary, skippedEmpty: built.skippedEmpty });
    setStep('done');
    toast(`${formatNumber(built.contacts.length)} customers imported. No messages were sent.`);
  };

  const colOptions = (allowNone) => (
    <>
      {allowNone ? <option value={-1}>— Not used —</option> : <option value={-1}>— Please choose —</option>}
      {table.headers.map((h, i) => (
        <option key={i} value={i}>
          {h} (column {colLetter(i)})
        </option>
      ))}
    </>
  );

  let footer = null;
  if (step === 'map') {
    footer = (
      <>
        <button type="button" className="btn-secondary" onClick={reset}>Choose a different file</button>
        <button type="button" className="btn-primary" disabled={!canImport} onClick={doImport}>
          Import {formatNumber(built.contacts.length)} customers
        </button>
      </>
    );
  } else if (step === 'done') {
    footer = (
      <button type="button" className="btn-primary" onClick={close}>
        View customers
      </button>
    );
  }

  return (
    <Modal open={open} onClose={close} title="Upload customer list" subtitle="Excel (.xlsx, .xls) or CSV file with names and mobile numbers" size="lg" footer={footer}>
      {step === 'choose' ? (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${dragging ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-slate-50/60'}`}
          >
            {loading ? (
              <>
                <Loader2 size={34} className="animate-spin text-brand-700" />
                <p className="mt-3 text-sm font-medium text-slate-700">Reading your file…</p>
              </>
            ) : (
              <>
                <UploadCloud size={36} className="text-brand-700" />
                <p className="mt-3 text-base font-semibold text-slate-900">Drag your Excel file here</p>
                <p className="mt-1 text-sm text-slate-500">or choose it from your computer</p>
                <button type="button" className="btn-primary mt-5" onClick={() => inputRef.current?.click()}>
                  <FileSpreadsheet size={17} /> Choose file
                </button>
                <input ref={inputRef} type="file" className="hidden" accept=".xlsx,.xls,.csv" onChange={onPick} aria-label="Choose customer file" />
                <p className="mt-4 text-xs text-slate-500">Maximum size 10 MB. Your file stays on this computer and is not uploaded anywhere.</p>
              </>
            )}
          </div>
          {error ? <Notice tone="danger" title="This file could not be used">{error}</Notice> : null}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <span>Not sure how the file should look?</span>
            <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={downloadSampleTemplate}>
              Download a sample file
            </button>
          </div>
        </div>
      ) : null}

      {step === 'map' ? (
        <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3.5 text-sm">
            <FileSpreadsheet size={20} className="shrink-0 text-brand-700" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{file?.name}</p>
              <p className="text-slate-500">{formatNumber(table.rows.length)} rows found in this sheet</p>
            </div>
          </div>

          {table.rows.length === 0 ? (
            <Notice tone="warning" title="This sheet is empty">
              {workbook && workbook.SheetNames.length > 1 ? 'Please choose another sheet below.' : 'Please choose a different file.'}
            </Notice>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            {workbook && workbook.SheetNames.length > 1 ? (
              <div>
                <label className="label" htmlFor="sheet">Worksheet</label>
                <select id="sheet" className="input" value={sheetName} onChange={(e) => changeSheet(e.target.value)}>
                  {workbook.SheetNames.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2.5 py-2.5 text-sm text-slate-700">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-400" checked={hasHeader} onChange={(e) => changeHeader(e.target.checked)} />
                The first row contains column headings
              </label>
            </div>
            <div>
              <label className="label" htmlFor="nameCol">Which column has the customer name?</label>
              <select id="nameCol" className="input" value={mapping.nameIdx} onChange={(e) => setMapping((m) => ({ ...m, nameIdx: Number(e.target.value) }))}>
                {colOptions(true)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="phoneCol">Which column has the mobile number?</label>
              <select id="phoneCol" className="input" value={mapping.phoneIdx} onChange={(e) => setMapping((m) => ({ ...m, phoneIdx: Number(e.target.value) }))}>
                {colOptions(false)}
              </select>
            </div>
          </div>

          {mapping.phoneIdx < 0 ? (
            <Notice tone="warning" title="Please choose the mobile number column">
              We could not find it automatically. Select the column that contains the mobile numbers.
            </Notice>
          ) : (
            <>
              <div>
                <p className="label">Check the first few rows</p>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[480px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Mobile number</th>
                        <th className="px-3 py-2">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.map((c) => (
                        <tr key={c.id}>
                          <td className="px-3 py-2">{c.name}</td>
                          <td className="px-3 py-2 tabular-nums">{c.phone ? maskPhone(c.phone) : c.rawPhone || '—'}</td>
                          <td className="px-3 py-2">
                            {c.validation === 'valid' ? <span className="text-brand-700">Valid</span> : <span className="text-red-600">{c.reason || 'Invalid'}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <p className="label">What will happen</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['Valid', summary.valid, 'text-brand-700'],
                    ['Invalid', summary.invalid, 'text-red-600'],
                    ['Duplicates', summary.duplicate, 'text-amber-700'],
                    ['Empty rows skipped', built.skippedEmpty, 'text-slate-600'],
                  ].map(([label, value, cls]) => (
                    <div key={label} className="rounded-xl bg-slate-50 p-3.5">
                      <p className={`text-xl font-bold ${cls}`}>{formatNumber(value)}</p>
                      <p className="text-xs text-slate-500">{label}</p>
                    </div>
                  ))}
                </div>
              </div>

              {contacts.length > 0 ? (
                <fieldset className="space-y-2">
                  <legend className="label">You already have {formatNumber(contacts.length)} customers. What should we do?</legend>
                  {[
                    ['add', 'Add to my current list', 'Keeps your existing customers and their consent choices.'],
                    ['replace', 'Replace my current list', 'Removes the existing customers first.'],
                  ].map(([value, title, text]) => (
                    <label key={value} className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${mode === value ? 'border-brand-600 bg-brand-50/60' : 'border-slate-200'}`}>
                      <input type="radio" name="mode" className="mt-1 text-brand-700 focus:ring-brand-400" checked={mode === value} onChange={() => setMode(value)} />
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">{title}</span>
                        <span className="block text-sm text-slate-500">{text}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : null}

              <Notice tone="info">
                Imported customers are marked <strong>Not confirmed</strong> for marketing messages. Having a number does not mean the customer agreed to receive offers.
                You can set consent on the Customers page. Importing never sends any message.
              </Notice>
            </>
          )}
        </div>
      ) : null}

      {step === 'done' && result ? (
        <div className="space-y-5 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <CheckCircle2 size={30} />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{formatNumber(result.total)} customers imported</h3>
            <p className="mt-1 text-sm text-slate-500">No messages were sent. Next, mark which customers have agreed to receive messages.</p>
          </div>
          <div className="mx-auto grid max-w-md grid-cols-3 gap-3 text-left">
            <div className="rounded-xl bg-slate-50 p-3.5"><p className="text-xl font-bold text-brand-700">{formatNumber(result.valid)}</p><p className="text-xs text-slate-500">Valid</p></div>
            <div className="rounded-xl bg-slate-50 p-3.5"><p className="text-xl font-bold text-red-600">{formatNumber(result.invalid)}</p><p className="text-xs text-slate-500">Invalid</p></div>
            <div className="rounded-xl bg-slate-50 p-3.5"><p className="text-xl font-bold text-amber-700">{formatNumber(result.duplicate)}</p><p className="text-xs text-slate-500">Duplicates</p></div>
          </div>
          {result.skippedEmpty > 0 ? <p className="text-xs text-slate-500">{formatNumber(result.skippedEmpty)} empty rows were skipped.</p> : null}
        </div>
      ) : null}
    </Modal>
  );
}
