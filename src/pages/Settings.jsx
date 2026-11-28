import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Database, Download, FlaskConical, Lock, PlugZap, RefreshCw, Save, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { DEFAULT_SETTINGS, useApp } from '../context/AppContext';
import Notice from '../components/Notice';
import ExportModal from '../components/ExportModal';
import { checkConnection, isBackendConfigured } from '../services/whatsappService';
import { COUNTRY_OPTIONS } from '../utils/phoneValidator';
import { CATEGORY_LABELS, STATUS_LABELS } from '../utils/constants';
import { formatNumber } from '../utils/formatters';
import { downloadText } from '../utils/formatters';
import { writeRows } from '../utils/excelParser';

function Section({ icon: Icon, title, children, description }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <Icon size={18} />
        </span>
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default function Settings() {
  const { settings, updateSettings, stats, contacts, campaigns, hasDemoData, clearDemoData, resetAllData, toast, confirm } = useApp();
  const [draft, setDraft] = useState(settings);
  const [exportOpen, setExportOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [connection, setConnection] = useState(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const patch = (p) => setDraft((d) => ({ ...d, ...p }));

  const save = (e) => {
    e.preventDefault();
    updateSettings({
      ...draft,
      businessName: draft.businessName.trim(),
      businessPhone: draft.businessPhone.trim(),
      businessEmail: draft.businessEmail.trim(),
      businessAddress: draft.businessAddress.trim(),
      businessDescription: draft.businessDescription.trim(),
    });
    toast('Settings saved.');
  };

  const runCheck = async () => {
    setChecking(true);
    try {
      setConnection(await checkConnection());
    } finally {
      setChecking(false);
    }
  };

  const exportCampaigns = () => {
    if (campaigns.length === 0) {
      toast('There are no campaigns to export yet.', 'error');
      return;
    }
    writeRows(
      campaigns.map((c) => ({
        Campaign: c.name,
        Type: CATEGORY_LABELS[c.category] || '',
        Status: STATUS_LABELS[c.status] || c.status,
        Created: c.createdAt,
        Recipients: c.recipientCount || 0,
        Sent: c.sent || 0,
        Delivered: c.delivered || 0,
        Failed: c.failed || 0,
        'Demo data': c.isDemo ? 'Yes' : 'No',
      })),
      'Campaigns',
      'campaigns',
      'xlsx',
    );
    toast('Campaign list downloaded.');
  };

  const backup = () => {
    // Contains customer data but NEVER any WhatsApp credentials (none exist in this app).
    downloadText('campaign-manager-backup.json', JSON.stringify({ exportedAt: new Date().toISOString(), settings, contacts, campaigns }, null, 2), 'application/json');
    toast('Backup downloaded. Keep this file private: it contains your customer list.');
  };

  const askClearDemo = async () => {
    const ok = await confirm({
      title: 'Remove demo data?',
      message: 'All example campaigns and sample customers will be removed. Your own customers and campaigns are not touched.',
      confirmLabel: 'Yes, remove demo data',
      tone: 'danger',
    });
    if (!ok) return;
    clearDemoData();
    toast('Demo data removed.');
  };

  const askReset = async () => {
    const ok = await confirm({
      title: 'Delete everything?',
      message: `This will permanently delete all ${formatNumber(contacts.length)} customers, all ${formatNumber(campaigns.length)} campaigns and your settings from this browser. Download a backup first if you need one. This cannot be undone.`,
      confirmLabel: 'Yes, delete everything',
      tone: 'danger',
    });
    if (!ok) return;
    resetAllData();
    setDraft({ ...DEFAULT_SETTINGS });
    toast('All data was deleted from this browser.');
  };

  const stateStyle = connection?.state === 'connected' ? 'success' : connection ? 'warning' : 'warning';

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <form onSubmit={save} className="space-y-6">
        <Section icon={Building2} title="Business profile" description="Shown in the message preview and on the Dashboard.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="bn">Business name</label>
              <input id="bn" className="input" value={draft.businessName} maxLength={80} onChange={(e) => patch({ businessName: e.target.value })} placeholder="Your business name" />
            </div>
            <div>
              <label className="label" htmlFor="bp">Business phone</label>
              <input id="bp" className="input" inputMode="tel" value={draft.businessPhone} maxLength={25} onChange={(e) => patch({ businessPhone: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="be">Email</label>
              <input id="be" type="email" className="input" value={draft.businessEmail} maxLength={80} onChange={(e) => patch({ businessEmail: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="ba">Address</label>
              <input id="ba" className="input" value={draft.businessAddress} maxLength={160} onChange={(e) => patch({ businessAddress: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="bd">About your business</label>
              <textarea id="bd" rows={3} className="input" value={draft.businessDescription} maxLength={300} onChange={(e) => patch({ businessDescription: e.target.value })} />
            </div>
          </div>
        </Section>

        <Section icon={Upload} title="Customer list preferences" description="How Excel files are read.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="cc">Default country code</label>
              <select id="cc" className="input" value={draft.defaultCountryCode} onChange={(e) => patch({ defaultCountryCode: e.target.value })}>
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c.cc} value={c.cc}>{c.label}</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">Used for numbers written without a country code. Numbers that start with + keep their own code.</p>
            </div>
            <div>
              <label className="label" htmlFor="im">When I upload a new file</label>
              <select id="im" className="input" value={draft.importMode} onChange={(e) => patch({ importMode: e.target.value })}>
                <option value="add">Add to my current customers</option>
                <option value="replace">Replace my current customers</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-400" checked={draft.firstRowHeadings} onChange={(e) => patch({ firstRowHeadings: e.target.checked })} />
              My Excel files have headings in the first row
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-400" checked={draft.maskNumbers} onChange={(e) => patch({ maskNumbers: e.target.checked })} />
              Hide the middle digits of mobile numbers on screen
            </label>
          </div>
          <p className="mt-3 text-xs text-slate-500">Changes apply to future uploads. Customers already in your list are not changed.</p>
        </Section>

        <div className="flex items-center justify-end gap-3">
          {dirty ? <span className="text-sm text-amber-700">You have unsaved changes</span> : null}
          <button type="button" className="btn-secondary" disabled={!dirty} onClick={() => setDraft(settings)}>Undo changes</button>
          <button type="submit" className="btn-primary" disabled={!dirty}>
            <Save size={16} /> Save settings
          </button>
        </div>

        <Section icon={ShieldCheck} title="Consent management" description="Marketing messages may only go to customers who agreed to receive them.">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-brand-50 p-3.5"><p className="text-2xl font-bold text-brand-800">{formatNumber(stats.optedIn)}</p><p className="text-xs text-slate-600">Opted in</p></div>
            <div className="rounded-xl bg-slate-50 p-3.5"><p className="text-2xl font-bold text-slate-800">{formatNumber(stats.notConfirmed)}</p><p className="text-xs text-slate-600">Not confirmed</p></div>
            <div className="rounded-xl bg-red-50 p-3.5"><p className="text-2xl font-bold text-red-700">{formatNumber(stats.optedOut)}</p><p className="text-xs text-slate-600">Opted out</p></div>
          </div>
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
            <li>Only “Opted in” customers can be chosen for a campaign.</li>
            <li>Customers marked “Opted out” are blocked, even if the same number is listed again.</li>
            <li>If someone asks to stop receiving messages, mark them as opted out right away.</li>
          </ul>
          <Link to="/customers" className="btn-secondary mt-4 inline-flex">Manage consent in Customers</Link>
        </Section>
      </form>

      <div className="space-y-6">
        <Section icon={PlugZap} title="WhatsApp connection" description="Official WhatsApp Business Platform (Cloud API)">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-amber-900">Not connected</p>
              <p className="text-xs text-amber-800">{isBackendConfigured() ? 'A messaging server address is set. Check the connection.' : 'No messaging server is set up yet.'}</p>
            </div>
            <button type="button" className="btn-secondary !px-3 !py-2" onClick={runCheck} disabled={checking}>
              <RefreshCw size={15} className={checking ? 'animate-spin' : ''} /> Check
            </button>
          </div>
          {connection ? (
            <Notice tone={stateStyle} className="mt-3">{connection.message}</Notice>
          ) : null}
          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <p className="flex items-start gap-2"><Lock size={16} className="mt-0.5 shrink-0 text-slate-500" /> For safety, WhatsApp access keys are never entered or stored in this website. They will live on a secure server.</p>
            <p>What is needed in the next stage:</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>A Meta (Facebook) Business account and WhatsApp Business number</li>
              <li>A secure backend that holds the access key</li>
              <li>WhatsApp-approved message templates</li>
              <li>Customer permission records (already supported here)</li>
            </ol>
          </div>
        </Section>

        <Section icon={Database} title="Your data" description="Everything is stored only in this browser.">
          <div className="grid gap-2.5">
            <button type="button" className="btn-secondary justify-start" onClick={() => setExportOpen(true)} disabled={stats.total === 0}><Download size={16} /> Download customer list</button>
            <button type="button" className="btn-secondary justify-start" onClick={exportCampaigns} disabled={campaigns.length === 0}><Download size={16} /> Download campaign list</button>
            <button type="button" className="btn-secondary justify-start" onClick={backup}><Download size={16} /> Download full backup</button>
            <button type="button" className="btn-secondary justify-start" onClick={askClearDemo} disabled={!hasDemoData}><FlaskConical size={16} /> Clear demo data</button>
            <button type="button" className="btn-danger justify-start" onClick={askReset}><Trash2 size={16} /> Delete all my data</button>
          </div>
          <p className="mt-3 text-xs text-slate-500">Clearing your browser data or using another computer will not show this information. Download a backup to keep a copy.</p>
        </Section>
      </div>

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
}
