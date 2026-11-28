import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ban, Download, Eye, EyeOff, FlaskConical, Pencil, Search, Trash2, Upload, UserPlus, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import DataTable from '../components/DataTable';
import UploadPanel from '../components/UploadPanel';
import ExportModal from '../components/ExportModal';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import Notice from '../components/Notice';
import InfoTip from '../components/InfoTip';
import { DemoBadge } from '../components/StatusBadge';
import { CONSENT, CONSENT_LABELS } from '../utils/constants';
import { filterContacts } from '../utils/contacts';
import { formatNumber, uid } from '../utils/formatters';
import { formatPhone, maskPhone, normalizePhone } from '../utils/phoneValidator';

const VALIDATION_BADGE = {
  valid: 'bg-brand-50 text-brand-800 ring-brand-200',
  invalid: 'bg-red-50 text-red-700 ring-red-200',
  duplicate: 'bg-amber-50 text-amber-800 ring-amber-200',
};
const VALIDATION_LABEL = { valid: 'Valid', invalid: 'Invalid', duplicate: 'Duplicate' };

function ContactForm({ state, onClose }) {
  const { annotated, settings, addContacts, updateContact, toast } = useApp();
  const editing = state?.mode === 'edit';
  const contact = state?.contact;

  const [name, setName] = useState(contact?.name || '');
  const [phone, setPhone] = useState(contact?.phone || contact?.rawPhone || '');
  const [consent, setConsent] = useState(contact?.consent || CONSENT.NOT_CONFIRMED);
  const [touched, setTouched] = useState(false);

  const check = normalizePhone(phone, settings.defaultCountryCode);
  const exists = check.valid && annotated.some((c) => c.phone === check.e164 && c.id !== contact?.id);
  const nameError = touched && !name.trim() ? 'Please enter the customer’s name.' : '';
  const phoneError = touched && !check.valid ? check.reason : '';

  const submit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (!name.trim() || !check.valid) return;
    if (editing) {
      updateContact(contact.id, { name: name.trim(), phone: check.e164, rawPhone: phone.trim(), valid: true, reason: '', consent });
      toast('Customer updated.');
    } else {
      addContacts([
        { id: uid(), name: name.trim(), phone: check.e164, rawPhone: phone.trim(), valid: true, reason: '', consent, source: 'Added manually', addedAt: new Date().toISOString() },
      ]);
      toast('Customer added.');
    }
    onClose();
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="cname">Customer name</label>
          <input id="cname" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoFocus placeholder="For example: Ramesh Kumar" />
          {nameError ? <p className="mt-1 text-sm text-red-600">{nameError}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="cphone">Mobile number</label>
          <input id="cphone" className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={25} placeholder="98765 43210 or +91 98765 43210" />
          {phoneError ? <p className="mt-1 text-sm text-red-600">{phoneError}</p> : null}
          {!phoneError && check.valid ? <p className="mt-1 text-sm text-brand-700">Will be saved as {formatPhone(check.e164)}</p> : null}
          {exists ? <p className="mt-1 text-sm text-amber-700">This number is already in your list. This record will be marked as a duplicate.</p> : null}
          <p className="mt-1 text-xs text-slate-500">Numbers without a country code are treated as +{settings.defaultCountryCode}. For other countries, start with + and the country code.</p>
        </div>
        <fieldset>
          <legend className="label">Has this customer agreed to receive promotional messages?</legend>
          <div className="space-y-2">
            {[
              [CONSENT.OPTED_IN, 'Yes, they agreed (Opted in)'],
              [CONSENT.NOT_CONFIRMED, 'Not sure yet (Not confirmed)'],
              [CONSENT.OPTED_OUT, 'No, they asked us to stop (Opted out)'],
            ].map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input type="radio" name="consent" className="text-brand-700 focus:ring-brand-400" checked={consent === value} onChange={() => setConsent(value)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary">{editing ? 'Save changes' : 'Add customer'}</button>
      </div>
    </form>
  );
}

export default function Customers() {
  const { annotated, stats, settings, removeContacts, setConsent, loadDemoContacts, toast, confirm } = useApp();
  const [params, setParams] = useSearchParams();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [form, setForm] = useState(null);
  const [search, setSearch] = useState('');
  const [validation, setValidation] = useState('all');
  const [consent, setConsentFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState(() => new Set());
  const [showFull, setShowFull] = useState(!settings.maskNumbers);

  // The Dashboard shortcut opens this page with ?upload=1
  useEffect(() => {
    if (params.get('upload') === '1') {
      setUploadOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const filtered = useMemo(() => filterContacts(annotated, { search, validation, consent }), [annotated, search, validation, consent]);

  useEffect(() => setPage(1), [search, validation, consent, pageSize]);

  // Forget selections for records that no longer exist.
  useEffect(() => {
    setSelected((prev) => {
      const ids = new Set(annotated.map((c) => c.id));
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [annotated]);

  const selectedIds = [...selected];

  const toggleRow = (row) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(row.id)) next.delete(row.id);
      else next.add(row.id);
      return next;
    });
  const togglePage = (rows, checked) =>
    setSelected((prev) => {
      const next = new Set(prev);
      rows.forEach((r) => (checked ? next.add(r.id) : next.delete(r.id)));
      return next;
    });

  const askConsent = async (ids, value) => {
    if (ids.length === 0) return;
    const many = ids.length > 1;
    if (value === CONSENT.OPTED_IN) {
      const ok = await confirm({
        title: 'Confirm customer permission',
        message: `Only choose “Opted in” if ${many ? `these ${ids.length} customers have` : 'this customer has'} clearly agreed to receive messages from your business (for example in person, by message or on a form). Invalid or duplicate numbers will still be left out of campaigns.`,
        confirmLabel: 'Yes, they agreed',
      });
      if (!ok) return;
    }
    if (value === CONSENT.OPTED_OUT) {
      const ok = await confirm({
        title: 'Stop messaging?',
        message: `${many ? `These ${ids.length} customers` : 'This customer'} will be excluded from all future campaigns. You can change this later.`,
        confirmLabel: 'Yes, opt out',
        tone: 'danger',
      });
      if (!ok) return;
    }
    setConsent(ids, value);
    toast(`${many ? `${ids.length} customers` : 'Customer'} marked as “${CONSENT_LABELS[value]}”.`);
  };

  const askDelete = async (ids, label) => {
    if (ids.length === 0) return;
    const ok = await confirm({
      title: 'Delete customer records?',
      message: `${label} will be removed from your list. This cannot be undone.`,
      confirmLabel: 'Yes, delete',
      tone: 'danger',
    });
    if (!ok) return;
    removeContacts(ids);
    setSelected(new Set());
    toast(`${ids.length} record${ids.length === 1 ? '' : 's'} deleted.`);
  };

  const removeByType = (type) => {
    const ids = annotated.filter((c) => c.validation === type).map((c) => c.id);
    askDelete(ids, `All ${formatNumber(ids.length)} ${type} records`);
  };

  const fmt = (c) => {
    if (!c.phone) return <span className="text-slate-500">{c.rawPhone || '—'}</span>;
    return <span className="tabular-nums">{showFull ? formatPhone(c.phone) : maskPhone(c.phone)}</span>;
  };

  const columns = [
    {
      key: 'name',
      header: 'Customer Name',
      render: (c) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-900">{c.name}</span>
          {c.isDemo ? <DemoBadge /> : null}
        </div>
      ),
    },
    { key: 'phone', header: 'Mobile Number', render: fmt },
    {
      key: 'validation',
      header: 'Validation',
      render: (c) => (
        <span
          title={c.validation === 'invalid' ? c.reason : c.validation === 'duplicate' ? 'This number appears earlier in your list.' : 'This number looks correct.'}
          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${VALIDATION_BADGE[c.validation]}`}
        >
          {VALIDATION_LABEL[c.validation]}
        </span>
      ),
    },
    {
      key: 'consent',
      header: 'Marketing Consent',
      render: (c) => (
        <div>
          <select
            aria-label={`Marketing consent for ${c.name}`}
            value={c.consent}
            onChange={(e) => askConsent([c.id], e.target.value)}
            className={`rounded-lg border py-1.5 pl-2.5 pr-8 text-sm font-medium ${
              c.consent === CONSENT.OPTED_IN ? 'border-brand-200 bg-brand-50 text-brand-800' : c.consent === CONSENT.OPTED_OUT ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {Object.entries(CONSENT_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
          {c.blocked ? <p className="mt-1 text-[11px] text-red-600">Blocked: same number opted out</p> : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (c) => (
        <div className="flex justify-end gap-1">
          <button type="button" className="btn-ghost !p-2" title="Edit customer" aria-label={`Edit ${c.name}`} onClick={() => setForm({ mode: 'edit', contact: c })}>
            <Pencil size={16} />
          </button>
          {c.consent !== CONSENT.OPTED_OUT ? (
            <button type="button" className="btn-ghost !p-2" title="Opt out: never message this customer" aria-label={`Opt out ${c.name}`} onClick={() => askConsent([c.id], CONSENT.OPTED_OUT)}>
              <Ban size={16} />
            </button>
          ) : null}
          <button type="button" className="btn-ghost !p-2 hover:!text-red-600" title="Delete customer" aria-label={`Delete ${c.name}`} onClick={() => askDelete([c.id], `${c.name}`)}>
            <Trash2 size={16} />
          </button>
        </div>
      ),
    },
  ];

  const chips = [
    { label: 'All customers', value: stats.total, active: validation === 'all' && consent === 'all', apply: () => { setValidation('all'); setConsentFilter('all'); } },
    { label: 'Valid', value: stats.valid, active: validation === 'valid', apply: () => { setValidation('valid'); setConsentFilter('all'); } },
    { label: 'Invalid', value: stats.invalid, active: validation === 'invalid', apply: () => { setValidation('invalid'); setConsentFilter('all'); } },
    { label: 'Duplicates', value: stats.duplicate, active: validation === 'duplicate', apply: () => { setValidation('duplicate'); setConsentFilter('all'); } },
    { label: 'Opted in', value: stats.optedIn, active: consent === CONSENT.OPTED_IN && validation === 'all', apply: () => { setValidation('all'); setConsentFilter(CONSENT.OPTED_IN); } },
  ];

  const hasFilters = search || validation !== 'all' || consent !== 'all';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-slate-600">
          Upload your Excel list, check the numbers, and mark who has agreed to receive messages.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={() => setUploadOpen(true)}>
            <Upload size={17} /> Upload Excel file
          </button>
          <button type="button" className="btn-secondary" onClick={() => setForm({ mode: 'add' })}>
            <UserPlus size={17} /> Add customer
          </button>
          <button type="button" className="btn-secondary" onClick={() => setExportOpen(true)} disabled={stats.total === 0}>
            <Download size={17} /> Download list
          </button>
        </div>
      </div>

      {stats.total === 0 ? (
        <div className="card">
          <EmptyState
            icon={Users}
            title="No customers yet"
            text="Upload the Excel file with your customers’ names and mobile numbers. We will check every number for you. Nothing is sent when you upload."
            action={
              <>
                <button type="button" className="btn-primary" onClick={() => setUploadOpen(true)}>
                  <Upload size={17} /> Upload Excel file
                </button>
                <button type="button" className="btn-secondary" onClick={() => { loadDemoContacts(); toast('Sample customers added. They are marked “Demo”.', 'info'); }}>
                  <FlaskConical size={17} /> Try with sample customers
                </button>
              </>
            }
          />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {chips.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={c.apply}
                aria-pressed={c.active}
                className={`card px-4 py-3 text-left transition-colors ${c.active ? '!border-brand-600 ring-1 ring-brand-600' : 'hover:bg-slate-50'}`}
              >
                <p className="text-xs font-medium text-slate-500">{c.label}</p>
                <p className="mt-0.5 text-xl font-bold text-slate-900">{formatNumber(c.value)}</p>
              </button>
            ))}
          </div>

          {stats.eligible === 0 ? (
            <Notice tone="warning" title="No customers can receive promotions yet">
              Promotional campaigns can only go to customers marked <strong>Opted in</strong>. Mark the customers who have agreed, using the Marketing Consent column.
            </Notice>
          ) : null}

          <div className="card">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="search" className="input !pl-10" placeholder="Search by name or mobile number" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers" />
              </div>
              <select className="input lg:w-44" value={validation} onChange={(e) => setValidation(e.target.value)} aria-label="Filter by validation">
                <option value="all">All numbers</option>
                <option value="valid">Valid only</option>
                <option value="invalid">Invalid only</option>
                <option value="duplicate">Duplicates only</option>
              </select>
              <select className="input lg:w-48" value={consent} onChange={(e) => setConsentFilter(e.target.value)} aria-label="Filter by consent">
                <option value="all">All consent types</option>
                {Object.entries(CONSENT_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
              <button type="button" className="btn-secondary" onClick={() => setShowFull((v) => !v)} title="Numbers are partly hidden for privacy">
                {showFull ? <EyeOff size={16} /> : <Eye size={16} />} {showFull ? 'Hide numbers' : 'Show numbers'}
              </button>
            </div>

            {selected.size > 0 ? (
              <div className="flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50/70 px-4 py-3 text-sm">
                <span className="font-semibold text-brand-900">{formatNumber(selected.size)} selected</span>
                {filtered.length > selected.size ? (
                  <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setSelected(new Set(filtered.map((c) => c.id)))}>
                    Select all {formatNumber(filtered.length)} matching
                  </button>
                ) : null}
                <span className="mx-1 hidden h-4 w-px bg-brand-200 sm:block" />
                <button type="button" className="btn-secondary !px-3 !py-1.5" onClick={() => askConsent(selectedIds, CONSENT.OPTED_IN)}>Mark as opted in</button>
                <button type="button" className="btn-secondary !px-3 !py-1.5" onClick={() => askConsent(selectedIds, CONSENT.NOT_CONFIRMED)}>Mark as not confirmed</button>
                <button type="button" className="btn-secondary !px-3 !py-1.5" onClick={() => askConsent(selectedIds, CONSENT.OPTED_OUT)}>Opt out</button>
                <button type="button" className="btn-danger !px-3 !py-1.5" onClick={() => askDelete(selectedIds, `${selectedIds.length} selected records`)}>Delete</button>
                <button type="button" className="ml-auto font-medium text-slate-600 hover:underline" onClick={() => setSelected(new Set())}>Clear selection</button>
              </div>
            ) : null}

            <DataTable
              caption="Customer list"
              columns={columns}
              rows={filtered}
              selectable
              selectedIds={selected}
              onToggleRow={toggleRow}
              onTogglePage={togglePage}
              page={page}
              pageSize={pageSize}
              pageSizes={[10, 25, 50, 100]}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              empty={
                <EmptyState
                  icon={Search}
                  title="No customers match"
                  text={hasFilters ? 'Try a different search or clear the filters.' : 'Your list is empty.'}
                  action={hasFilters ? <button type="button" className="btn-secondary" onClick={() => { setSearch(''); setValidation('all'); setConsentFilter('all'); }}>Clear search and filters</button> : null}
                  compact
                />
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            <span className="flex items-center gap-1.5">Clean up your list <InfoTip text="Invalid numbers and duplicates are never used in campaigns, but you can remove them to keep the list tidy." /></span>
            <button type="button" className="font-semibold text-brand-700 hover:underline disabled:text-slate-400 disabled:no-underline" disabled={stats.duplicate === 0} onClick={() => removeByType('duplicate')}>
              Remove all duplicates ({formatNumber(stats.duplicate)})
            </button>
            <button type="button" className="font-semibold text-brand-700 hover:underline disabled:text-slate-400 disabled:no-underline" disabled={stats.invalid === 0} onClick={() => removeByType('invalid')}>
              Remove all invalid numbers ({formatNumber(stats.invalid)})
            </button>
          </div>
        </>
      )}

      <UploadPanel open={uploadOpen} onClose={() => setUploadOpen(false)} />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.mode === 'edit' ? 'Edit customer' : 'Add a customer'} size="sm">
        {form ? <ContactForm key={form.contact?.id || 'new'} state={form} onClose={() => setForm(null)} /> : null}
      </Modal>
    </div>
  );
}
