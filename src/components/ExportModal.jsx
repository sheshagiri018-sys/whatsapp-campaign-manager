import { useState } from 'react';
import { Download } from 'lucide-react';
import Modal from './Modal';
import { useApp } from '../context/AppContext';
import { exportContacts } from '../utils/excelParser';

export default function ExportModal({ open, onClose }) {
  const { annotated, toast } = useApp();
  const [scope, setScope] = useState('clean');
  const [format, setFormat] = useState('xlsx');

  const cleanCount = annotated.filter((c) => c.validation === 'valid').length;
  const list = scope === 'clean' ? annotated.filter((c) => c.validation === 'valid') : annotated;

  const run = () => {
    if (list.length === 0) {
      toast('There are no customers to export for this choice.', 'error');
      return;
    }
    try {
      exportContacts(list, { format, filename: scope === 'clean' ? 'customers-cleaned' : 'customers-all' });
      toast(`Exported ${list.length} customer${list.length === 1 ? '' : 's'}.`);
      onClose();
    } catch {
      toast('The file could not be created. Please try again.', 'error');
    }
  };

  const Option = ({ name, value, current, onChange, title, text }) => (
    <label className={`flex cursor-pointer gap-3 rounded-xl border p-3.5 ${current === value ? 'border-brand-600 bg-brand-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
      <input type="radio" name={name} className="mt-1 text-brand-700 focus:ring-brand-400" checked={current === value} onChange={() => onChange(value)} />
      <span>
        <span className="block text-sm font-semibold text-slate-900">{title}</span>
        <span className="block text-sm text-slate-500">{text}</span>
      </span>
    </label>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Download customer list"
      size="sm"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={run}>
            <Download size={16} /> Download
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="label">What to include</legend>
          <Option name="scope" value="clean" current={scope} onChange={setScope} title={`Cleaned list (${cleanCount})`} text="Only valid numbers, with duplicates removed." />
          <Option name="scope" value="all" current={scope} onChange={setScope} title={`Everything (${annotated.length})`} text="All records, including invalid and duplicate ones." />
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="label">File type</legend>
          <Option name="format" value="xlsx" current={format} onChange={setFormat} title="Excel (.xlsx)" text="Recommended. Opens in Excel and keeps numbers exactly." />
          <Option name="format" value="csv" current={format} onChange={setFormat} title="CSV (.csv)" text="Plain text file. Numbers are saved without the + sign." />
        </fieldset>
      </div>
    </Modal>
  );
}
