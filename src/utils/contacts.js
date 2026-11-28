import { CONSENT } from './constants';

/**
 * Contact rules live here so they can be tested without any UI.
 *
 * A stored contact looks like:
 *   { id, name, phone (+E.164 or ''), rawPhone, valid, reason, consent, source, addedAt, isDemo? }
 *
 * "Duplicate" and "eligible" are NEVER stored. They are worked out from the whole list,
 * so deleting or editing a record always keeps them correct.
 */

export function countryOf(phone) {
  if (!phone) return '';
  return phone.startsWith('+91') ? 'IN' : 'INTL';
}

export function annotateContacts(contacts) {
  // A phone number that is opted out ANYWHERE in the list is blocked everywhere.
  const optedOutPhones = new Set();
  for (const c of contacts) {
    if (c.valid && c.phone && c.consent === CONSENT.OPTED_OUT) optedOutPhones.add(c.phone);
  }

  const seen = new Set();
  return contacts.map((c) => {
    let validation = 'valid';
    if (!c.valid || !c.phone) validation = 'invalid';
    else if (seen.has(c.phone)) validation = 'duplicate';
    else seen.add(c.phone);

    const blocked =
      validation === 'valid' && c.consent !== CONSENT.OPTED_OUT && optedOutPhones.has(c.phone);

    return {
      ...c,
      validation,
      blocked,
      eligible: validation === 'valid' && c.consent === CONSENT.OPTED_IN && !blocked,
    };
  });
}

export function computeStats(annotated) {
  const stats = {
    total: annotated.length,
    valid: 0,
    invalid: 0,
    duplicate: 0,
    eligible: 0,
    optedIn: 0,
    notConfirmed: 0,
    optedOut: 0,
    excluded: { invalid: 0, duplicate: 0, notConfirmed: 0, optedOut: 0 },
  };
  for (const c of annotated) {
    if (c.validation === 'valid') stats.valid += 1;
    else if (c.validation === 'invalid') stats.invalid += 1;
    else stats.duplicate += 1;

    if (c.consent === CONSENT.OPTED_IN) stats.optedIn += 1;
    else if (c.consent === CONSENT.OPTED_OUT) stats.optedOut += 1;
    else stats.notConfirmed += 1;

    if (c.eligible) stats.eligible += 1;
    else if (c.validation === 'invalid') stats.excluded.invalid += 1;
    else if (c.validation === 'duplicate') stats.excluded.duplicate += 1;
    else if (c.consent === CONSENT.OPTED_OUT || c.blocked) stats.excluded.optedOut += 1;
    else stats.excluded.notConfirmed += 1;
  }
  return stats;
}

export function filterContacts(annotated, { search = '', validation = 'all', consent = 'all' } = {}) {
  const q = search.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  return annotated.filter((c) => {
    if (validation !== 'all' && c.validation !== validation) return false;
    if (consent !== 'all' && c.consent !== consent) return false;
    if (!q) return true;
    if (c.name.toLowerCase().includes(q)) return true;
    if (qDigits.length >= 3) {
      const phone = (c.phone || '').replace(/\D/g, '');
      const raw = (c.rawPhone || '').replace(/\D/g, '');
      return phone.includes(qDigits) || raw.includes(qDigits);
    }
    return false;
  });
}

export function matchesGroup(contact, key) {
  if (key === 'country:IN') return countryOf(contact.phone) === 'IN';
  if (key === 'country:INTL') return countryOf(contact.phone) === 'INTL';
  if (key.startsWith('source:')) return contact.source === key.slice('source:'.length);
  return false;
}

/** Groups are built from eligible customers only, with live counts. */
export function getGroups(annotated) {
  const eligible = annotated.filter((c) => c.eligible);
  const groups = [
    { key: 'country:IN', label: 'India (+91)' },
    { key: 'country:INTL', label: 'International numbers' },
  ];
  const sources = [...new Set(eligible.map((c) => c.source).filter(Boolean))];
  for (const s of sources) groups.push({ key: `source:${s}`, label: `From file: ${s}` });
  return groups
    .map((g) => ({ ...g, count: eligible.filter((c) => matchesGroup(c, g.key)).length }))
    .filter((g) => g.count > 0);
}

/** Only eligible (valid, unique, opted-in) contacts can ever be recipients. */
export function resolveRecipients(annotated, { mode = 'all', selectedIds = new Set(), groupKeys = [] } = {}) {
  const eligible = annotated.filter((c) => c.eligible);
  if (mode === 'selected') return eligible.filter((c) => selectedIds.has(c.id));
  if (mode === 'group') {
    if (!groupKeys.length) return [];
    return eligible.filter((c) => groupKeys.some((k) => matchesGroup(c, k)));
  }
  return eligible;
}
