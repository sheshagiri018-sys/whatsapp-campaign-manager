import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bold, CalendarClock, CheckCircle2, Circle, Copy, FileText, Italic, Paperclip, Search, Smile, Trash2, UserRound, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import MessagePreview from '../components/MessagePreview';
import Modal from '../components/Modal';
import Notice from '../components/Notice';
import InfoTip from '../components/InfoTip';
import DataTable from '../components/DataTable';
import EmptyState from '../components/EmptyState';
import { CATEGORIES, EMOJIS, MAX_MESSAGE_LENGTH, MEDIA_RULES } from '../utils/constants';
import { computeStats, filterContacts, getGroups, resolveRecipients } from '../utils/contacts';
import { charCount, formatFileSize, formatNumber, toTemplateBody, uid } from '../utils/formatters';
import { maskPhone } from '../utils/phoneValidator';
import { buildTemplateRequest } from '../services/whatsappService';

/** Checks a chosen attachment. Returns { ok, kind, error }. */
export function validateMedia(file) {
  const name = (file.name || '').toLowerCase();
  const isImage = ['image/jpeg', 'image/png'].includes(file.type) || /\.(jpe?g|png)$/.test(name);
  const isPdf = file.type === 'application/pdf' || name.endsWith('.pdf');
  if (!isImage && !isPdf) {
    return { ok: false, error: 'Only JPG, PNG and PDF files can be attached.' };
  }
  const kind = isPdf ? 'pdf' : 'image';
  const rule = MEDIA_RULES[kind];
  if (file.size > rule.maxBytes) {
    return { ok: false, error: `This ${kind === 'pdf' ? 'PDF' : 'image'} is too large (${formatFileSize(file.size)}). The limit is ${rule.maxLabel}.` };
  }
  if (file.size === 0) return { ok: false, error: 'This file is empty.' };
  return { ok: true, kind, error: '' };
}

function initialForm(existing) {
  return {
    name: existing?.name || '',
    category: existing?.category || 'festival',
    message: existing?.message || '',
    recipientMode: existing?.recipientMode || 'all',
    selectedIds: existing?.selectedIds || [],
    groupKeys: existing?.groupKeys || [],
  };
}

function Composer({ id }) {
  const navigate = useNavigate();
  const { annotated, campaigns, settings, saveCampaign, toast } = useApp();
  const existing = useMemo(() => (id ? campaigns.find((c) => c.id === id) : null), [id, campaigns]);

  const [form, setForm] = useState(() => initialForm(existing));
  const [file, setFile] = useState(null);
  const [savedMedia, setSavedMedia] = useState(existing?.media || null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [mediaError, setMediaError] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [prepareOpen, setPrepareOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [sampleName, setSampleName] = useState('Ramesh');
  const [showErrors, setShowErrors] = useState(false);
  const [dragging, setDragging] = useState(false);

  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const emojiRef = useRef(null);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  /* Attachment preview address (cleaned up when the file changes) */
  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  /* Close the emoji box when clicking elsewhere */
  useEffect(() => {
    if (!emojiOpen) return undefined;
    const onDown = (e) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target)) setEmojiOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [emojiOpen]);

  /* ------------------------------ Recipients ------------------------------ */
  const stats = useMemo(() => computeStats(annotated), [annotated]);
  const groups = useMemo(() => getGroups(annotated), [annotated]);
  const selectedSet = useMemo(() => new Set(form.selectedIds), [form.selectedIds]);
  const recipients = useMemo(
    () => resolveRecipients(annotated, { mode: form.recipientMode, selectedIds: selectedSet, groupKeys: form.groupKeys }),
    [annotated, form.recipientMode, selectedSet, form.groupKeys],
  );

  /* ------------------------------ Message editor ------------------------------ */
  const length = charCount(form.message);
  const overLimit = length > MAX_MESSAGE_LENGTH;

  const insertAtCursor = (before, after = '', placeholder = '') => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : form.message.length;
    const end = ta ? ta.selectionEnd : form.message.length;
    const selected = form.message.slice(start, end) || placeholder;
    const next = `${form.message.slice(0, start)}${before}${selected}${after}${form.message.slice(end)}`;
    set({ message: next });
    requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      const pos = start + before.length + selected.length + (selected ? after.length : 0);
      const cursor = selected ? pos : start + before.length;
      ta.setSelectionRange(cursor, cursor);
    });
  };

  /* ------------------------------ Attachment ------------------------------ */
  const attach = (picked) => {
    if (!picked) return;
    const check = validateMedia(picked);
    if (!check.ok) {
      setMediaError(check.error);
      return;
    }
    setMediaError('');
    setFile(picked);
    setSavedMedia(null);
  };
  const removeMedia = () => {
    setFile(null);
    setSavedMedia(null);
    setMediaError('');
  };

  const mediaMeta = file
    ? { name: file.name, type: file.type, size: file.size, kind: validateMedia(file).kind }
    : savedMedia;
  const previewMedia = file
    ? { kind: mediaMeta.kind, url: previewUrl, name: file.name, size: file.size }
    : savedMedia
      ? { kind: savedMedia.kind, name: savedMedia.name, size: savedMedia.size, missing: true }
      : null;

  /* ------------------------------ Checklist ------------------------------ */
  const checks = [
    { id: 'name', label: 'Campaign name added', ok: form.name.trim().length > 0 },
    { id: 'message', label: 'Message written', ok: form.message.trim().length > 0 },
    { id: 'length', label: `Message is within ${formatNumber(MAX_MESSAGE_LENGTH)} characters`, ok: !overLimit },
    { id: 'recipients', label: 'At least one eligible customer will receive it', ok: recipients.length > 0 },
  ];
  const allOk = checks.every((c) => c.ok);

  /* ------------------------------ Saving ------------------------------ */
  const build = (status) => {
    const now = new Date().toISOString();
    return {
      ...(existing || {}),
      id: existing?.id || uid(),
      name: form.name.trim(),
      category: form.category,
      message: form.message,
      media: mediaMeta || null,
      recipientMode: form.recipientMode,
      selectedIds: form.selectedIds,
      groupKeys: form.groupKeys,
      recipientCount: recipients.length,
      status,
      sent: 0,
      delivered: 0,
      failed: 0,
      isDemo: false,
      templateStatus: 'not_submitted',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
  };

  const saveDraft = () => {
    if (!form.name.trim()) {
      setShowErrors(true);
      toast('Please give your campaign a name first.', 'error');
      return;
    }
    saveCampaign(build('draft'));
    toast('Draft saved.');
    navigate('/campaigns');
  };

  const openPrepare = () => {
    setShowErrors(true);
    if (!allOk) {
      toast('Please fix the items marked in the checklist first.', 'error');
      return;
    }
    setAgreed(false);
    setPrepareOpen(true);
  };

  const confirmPrepare = () => {
    saveCampaign(build('ready'));
    setPrepareOpen(false);
    toast('Campaign prepared. Nothing was sent. It is now “Ready for API integration”.');
    navigate('/campaigns');
  };

  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(toTemplateBody(form.message));
      toast('Template text copied.');
    } catch {
      toast('Could not copy automatically. Please select the text and copy it.', 'error');
    }
  };

  /* ------------------------------ Guards ------------------------------ */
  if (id && !existing) {
    return (
      <div className="card">
        <EmptyState icon={FileText} title="Campaign not found" text="It may have been deleted." action={<Link to="/campaigns" className="btn-primary">Go to campaigns</Link>} />
      </div>
    );
  }
  if (existing && (existing.isDemo || !['draft', 'ready'].includes(existing.status))) {
    return (
      <div className="card">
        <EmptyState
          icon={FileText}
          title="This campaign cannot be edited"
          text="Only your own drafts and prepared campaigns can be edited. Demo and sent campaigns are view-only."
          action={<Link to="/campaigns" className="btn-primary">Back to campaigns</Link>}
        />
      </div>
    );
  }

  const templateRequest = buildTemplateRequest({ name: form.name, category: form.category, message: form.message, media: mediaMeta });
  const eligiblePickerRows = filterContacts(annotated.filter((c) => c.eligible), { search: '' });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        <Notice tone="info" title="How WhatsApp campaigns work">
          Messages that a business starts (greetings, offers, announcements) must use a <strong>message template approved by WhatsApp</strong>, and
          only go to customers who agreed to receive them. Free text can only be sent within 24 hours after a customer writes to you. This page
          prepares your message. Sending will be possible after the official WhatsApp Business connection is set up.
        </Notice>

        {/* 1. Details */}
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">1. Campaign details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="cname">Campaign name</label>
              <input id="cname" className="input" value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} placeholder="For example: Diwali Greetings 2026" />
              {showErrors && !form.name.trim() ? <p className="mt-1 text-sm text-red-600">Please enter a name. Only you will see it.</p> : null}
            </div>
            <div>
              <label className="label" htmlFor="ccat">Type of message</label>
              <select id="ccat" className="input" value={form.category} onChange={(e) => set({ category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* 2. Message */}
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">2. Write your message</h2>
          <div className="mt-4 overflow-visible rounded-xl border border-slate-300 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-400/30">
            <div className="relative flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
              <button type="button" className="btn-ghost !p-2" title="Bold: makes the selected text bold" aria-label="Bold" onClick={() => insertAtCursor('*', '*', 'bold text')}>
                <Bold size={16} />
              </button>
              <button type="button" className="btn-ghost !p-2" title="Italic: makes the selected text slanted" aria-label="Italic" onClick={() => insertAtCursor('_', '_', 'italic text')}>
                <Italic size={16} />
              </button>
              <div ref={emojiRef} className="relative">
                <button type="button" className="btn-ghost !p-2" title="Add an emoji" aria-label="Add emoji" aria-expanded={emojiOpen} onClick={() => setEmojiOpen((v) => !v)}>
                  <Smile size={16} />
                </button>
                {emojiOpen ? (
                  <div className="absolute left-0 top-full z-20 mt-1 grid w-64 grid-cols-6 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-pop">
                    {EMOJIS.map((em) => (
                      <button key={em} type="button" className="rounded-lg p-1.5 text-xl hover:bg-slate-100" onClick={() => { insertAtCursor(em); setEmojiOpen(false); }} aria-label={`Insert ${em}`}>
                        {em}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <button type="button" className="btn-ghost !px-2.5 !py-1.5 text-xs" title="Adds the customer’s name. Each customer will see their own name." onClick={() => insertAtCursor('{{customer_name}}')}>
                <UserRound size={14} /> Add customer name
              </button>
            </div>
            <textarea
              ref={textareaRef}
              value={form.message}
              onChange={(e) => set({ message: e.target.value })}
              rows={8}
              className="block w-full resize-y rounded-b-xl border-0 px-3.5 py-3 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-0"
              placeholder={'Hello {{customer_name}}, wishing you a very happy festival!'}
              aria-label="Message text"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-slate-500">
              Tip: <code className="rounded bg-slate-100 px-1">{'{{customer_name}}'}</code> is replaced with each customer’s name.
            </p>
            <p className={overLimit ? 'font-semibold text-red-600' : 'text-slate-500'} aria-live="polite">
              {formatNumber(length)} / {formatNumber(MAX_MESSAGE_LENGTH)} characters
            </p>
          </div>
          {showErrors && !form.message.trim() ? <p className="mt-1 text-sm text-red-600">Please write your message.</p> : null}
          {overLimit ? <p className="mt-1 text-sm text-red-600">This message is too long. WhatsApp allows up to {formatNumber(MAX_MESSAGE_LENGTH)} characters.</p> : null}
        </section>

        {/* 3. Attachment */}
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">
            3. Picture or document <span className="text-sm font-normal text-slate-500">(optional)</span>
          </h2>
          {previewMedia ? (
            <div className="mt-4 flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              {previewMedia.kind === 'image' && previewMedia.url ? (
                <img src={previewMedia.url} alt="Selected picture" className="h-16 w-16 rounded-lg object-cover" />
              ) : (
                <div className={`flex h-16 w-16 items-center justify-center rounded-lg ${previewMedia.kind === 'pdf' ? 'bg-red-100 text-red-600' : 'bg-slate-200 text-slate-500'}`}>
                  <FileText size={26} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{previewMedia.name}</p>
                <p className="text-xs text-slate-500">{previewMedia.kind === 'pdf' ? 'PDF document' : 'Picture'} · {formatFileSize(previewMedia.size)}</p>
                {previewMedia.missing ? <p className="mt-1 text-xs text-amber-700">Only the file name was saved with your draft. Please attach it again.</p> : null}
              </div>
              <button type="button" className="btn-ghost !p-2 hover:!text-red-600" onClick={removeMedia} aria-label="Remove attachment" title="Remove attachment">
                <Trash2 size={18} />
              </button>
            </div>
          ) : (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); attach(e.dataTransfer?.files?.[0]); }}
              className={`mt-4 flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-7 text-center ${dragging ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-slate-50/60'}`}
            >
              <Paperclip size={24} className="text-slate-400" />
              <p className="mt-2 text-sm text-slate-600">Drag a file here, or</p>
              <button type="button" className="btn-secondary mt-3" onClick={() => fileRef.current?.click()}>Choose a file</button>
              <p className="mt-3 text-xs text-slate-500">JPG or PNG up to {MEDIA_RULES.image.maxLabel} · PDF up to {MEDIA_RULES.pdf.maxLabel}</p>
            </div>
          )}
          {previewMedia && !file ? (
            <button type="button" className="btn-secondary mt-3" onClick={() => fileRef.current?.click()}>Attach the file again</button>
          ) : null}
          <input ref={fileRef} type="file" className="hidden" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ''; }} aria-label="Choose picture or PDF" />
          {mediaError ? <p className="mt-2 text-sm text-red-600" role="alert">{mediaError}</p> : null}
        </section>

        {/* 4. Recipients */}
        <section className="card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            4. Who should receive it?
            <InfoTip text="Only customers who are valid, not duplicates, and marked ‘Opted in’ can be chosen." />
          </h2>

          {stats.eligible === 0 ? (
            <div className="mt-4">
              <Notice tone="warning" title="No eligible customers yet">
                You need customers marked <strong>Opted in</strong> before you can prepare a campaign.{' '}
                <Link to="/customers" className="font-semibold underline">Go to Customers</Link>
              </Notice>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {[
                ['all', 'All eligible customers', `${formatNumber(stats.eligible)} customers`],
                ['selected', 'Selected customers', `${formatNumber(form.selectedIds.filter((x) => annotated.some((c) => c.id === x && c.eligible)).length)} chosen`],
                ['group', 'A group of customers', form.groupKeys.length ? `${form.groupKeys.length} group(s) chosen` : 'Choose below'],
              ].map(([value, title, sub]) => (
                <label key={value} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 ${form.recipientMode === value ? 'border-brand-600 bg-brand-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <span className="flex items-center gap-3">
                    <input type="radio" name="recipientMode" className="text-brand-700 focus:ring-brand-400" checked={form.recipientMode === value} onChange={() => set({ recipientMode: value })} />
                    <span className="text-sm font-semibold text-slate-900">{title}</span>
                  </span>
                  <span className="text-sm text-slate-500">{sub}</span>
                </label>
              ))}

              {form.recipientMode === 'selected' ? (
                <button type="button" className="btn-secondary" onClick={() => setPickerOpen(true)}>
                  <Users size={16} /> Choose customers
                </button>
              ) : null}

              {form.recipientMode === 'group' ? (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Customer groups">
                  {groups.map((g) => {
                    const on = form.groupKeys.includes(g.key);
                    return (
                      <button
                        key={g.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set({ groupKeys: on ? form.groupKeys.filter((k) => k !== g.key) : [...form.groupKeys, g.key] })}
                        className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${on ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                      >
                        {g.label} ({formatNumber(g.count)})
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          )}

          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <p className="text-sm text-slate-600">This campaign will be prepared for</p>
            <p className="text-3xl font-bold text-slate-900" aria-live="polite">{formatNumber(recipients.length)} <span className="text-base font-medium text-slate-500">customers</span></p>
            {stats.total > 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Left out automatically: {formatNumber(stats.excluded.notConfirmed)} not confirmed · {formatNumber(stats.excluded.optedOut)} opted out ·{' '}
                {formatNumber(stats.excluded.invalid)} invalid numbers · {formatNumber(stats.excluded.duplicate)} duplicates
              </p>
            ) : null}
          </div>
          {showErrors && recipients.length === 0 && stats.eligible > 0 ? <p className="mt-2 text-sm text-red-600">Please choose at least one customer or group.</p> : null}
        </section>

        {/* 5. Schedule */}
        <section className="card p-5 opacity-80 sm:p-6">
          <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-slate-900">
            5. Schedule <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Coming soon</span>
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <CalendarClock size={20} className="text-slate-400" />
            <input type="datetime-local" className="input max-w-xs" disabled aria-label="Schedule date and time (not available yet)" />
          </div>
          <p className="mt-2 text-sm text-slate-500">Scheduling will work once the secure messaging server is connected. For now, campaigns are prepared and saved.</p>
        </section>
      </div>

      {/* Right column: preview and actions */}
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">Preview</h2>
          <label className="flex items-center gap-2 text-xs text-slate-500">
            Shown as
            <input className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-sm" value={sampleName} maxLength={30} onChange={(e) => setSampleName(e.target.value)} aria-label="Sample customer name for preview" />
          </label>
        </div>
        <MessagePreview message={form.message} media={previewMedia} businessName={settings.businessName} sampleName={sampleName.trim() || 'Customer'} />

        <div className="card p-4">
          <h3 className="text-sm font-semibold text-slate-900">Before you prepare</h3>
          <ul className="mt-3 space-y-2">
            {checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-sm">
                {c.ok ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-brand-600" /> : <Circle size={17} className={`mt-0.5 shrink-0 ${showErrors ? 'text-red-500' : 'text-slate-300'}`} />}
                <span className={c.ok ? 'text-slate-700' : showErrors ? 'text-red-700' : 'text-slate-500'}>{c.label}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
            <button type="button" className="btn-secondary flex-1" onClick={saveDraft}>Save as draft</button>
            <button type="button" className="btn-primary flex-1" onClick={openPrepare}>Prepare campaign</button>
          </div>
          <p className="mt-3 text-xs text-slate-500">“Prepare” only saves your campaign. It does not send anything.</p>
        </div>

        <details className="card p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-slate-900">Template text for WhatsApp approval</summary>
          <p className="mt-2 text-xs text-slate-500">
            WhatsApp numbers the variables, so the customer name becomes <code>{'{{1}}'}</code>. Suggested type: <strong>{templateRequest.category}</strong> (WhatsApp makes the final decision).
          </p>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{toTemplateBody(form.message) || 'Write your message first.'}</pre>
          <button type="button" className="btn-secondary mt-2 !px-3 !py-1.5" onClick={copyTemplate} disabled={!form.message.trim()}>
            <Copy size={14} /> Copy
          </button>
        </details>
      </aside>

      {/* Customer picker */}
      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title="Choose customers" subtitle="Only eligible customers (valid and opted in) are shown." size="lg" footer={<button type="button" className="btn-primary" onClick={() => setPickerOpen(false)}>Done ({formatNumber(form.selectedIds.length)} chosen)</button>}>
        <CustomerPicker rows={eligiblePickerRows} selected={selectedSet} onChange={(ids) => set({ selectedIds: ids })} />
      </Modal>

      {/* Prepare confirmation */}
      <Modal
        open={prepareOpen}
        onClose={() => setPrepareOpen(false)}
        title="Prepare this campaign?"
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setPrepareOpen(false)}>Go back</button>
            <button type="button" className="btn-primary" disabled={!agreed} onClick={confirmPrepare}>Yes, prepare it</button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-slate-600">
          <p>
            <strong className="text-slate-900">{form.name}</strong> will be saved for <strong className="text-slate-900">{formatNumber(recipients.length)} customers</strong> as
            “Ready for API integration”.
          </p>
          <Notice tone="info">No message will be sent now. WhatsApp is not connected in this version.</Notice>
          <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-400" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>I confirm that these customers have agreed to receive messages from my business.</span>
          </label>
        </div>
      </Modal>
    </div>
  );
}

function CustomerPicker({ rows, selected, onChange }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const shown = useMemo(() => filterContacts(rows, { search }), [rows, search]);
  useEffect(() => setPage(1), [search]);

  const update = (mutate) => {
    const next = new Set(selected);
    mutate(next);
    onChange([...next]);
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input type="search" className="input !pl-10" placeholder="Search by name or number" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search eligible customers" />
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => update((s) => shown.forEach((c) => s.add(c.id)))}>Select all {formatNumber(shown.length)} shown</button>
        <button type="button" className="font-semibold text-slate-600 hover:underline" onClick={() => update((s) => s.clear())}>Clear</button>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <DataTable
          columns={[
            { key: 'name', header: 'Customer', render: (c) => <span className="font-medium text-slate-900">{c.name}</span> },
            { key: 'phone', header: 'Number', render: (c) => <span className="tabular-nums">{maskPhone(c.phone)}</span> },
          ]}
          rows={shown}
          selectable
          selectedIds={selected}
          onToggleRow={(row) => update((s) => (s.has(row.id) ? s.delete(row.id) : s.add(row.id)))}
          onTogglePage={(pageRows, checked) => update((s) => pageRows.forEach((r) => (checked ? s.add(r.id) : s.delete(r.id))))}
          page={page}
          pageSize={8}
          onPageChange={setPage}
          empty={<EmptyState compact icon={Search} title="No customers found" text="Try a different search." />}
        />
      </div>
    </div>
  );
}

/** Wrapper so that moving between "new" and "edit" always starts with a fresh form. */
export default function CampaignComposer() {
  const { id } = useParams();
  return <Composer key={id || 'new'} id={id} />;
}
