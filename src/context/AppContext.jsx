import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { annotateContacts, computeStats } from '../utils/contacts';
import { makeDemoCampaigns, makeDemoContacts } from '../utils/demoData';
import { uid } from '../utils/formatters';
import ConfirmDialog from '../components/ConfirmDialog';
import Toasts from '../components/Toasts';

/**
 * Central app state. Everything is kept in the browser (LocalStorage) for this stage.
 * Only non-sensitive data is stored. NO WhatsApp tokens or passwords are ever stored.
 */

const KEYS = {
  contacts: 'wcm.v1.contacts',
  campaigns: 'wcm.v1.campaigns',
  settings: 'wcm.v1.settings',
  demoHandled: 'wcm.v1.demoHandled',
};

export const DEFAULT_SETTINGS = {
  businessName: '',
  businessPhone: '',
  businessEmail: '',
  businessAddress: '',
  businessDescription: '',
  defaultCountryCode: '91',
  importMode: 'add',
  firstRowHeadings: true,
  maskNumbers: true,
};

const AppContext = createContext(null);

function readJson(key, fallback, isValid) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const value = JSON.parse(raw);
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeKey(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* storage unavailable: nothing to remove */
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

export function AppProvider({ children }) {
  const [contacts, setContacts] = useState(() =>
    readJson(KEYS.contacts, [], (v) => Array.isArray(v) && v.every((c) => isPlainObject(c) && typeof c.id === 'string')),
  );
  const [campaigns, setCampaigns] = useState(() => {
    const stored = readJson(KEYS.campaigns, null, (v) => Array.isArray(v) && v.every((c) => isPlainObject(c) && typeof c.id === 'string'));
    if (stored) return stored;
    try {
      if (window.localStorage.getItem(KEYS.demoHandled)) return [];
    } catch {
      /* ignore */
    }
    return makeDemoCampaigns();
  });
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...readJson(KEYS.settings, {}, isPlainObject),
  }));
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const storageWarned = useRef(false);

  /* ----------------------------- Toasts ----------------------------- */
  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (message, type = 'success') => {
      const id = uid();
      setToasts((t) => [...t.slice(-3), { id, message, type }]);
      setTimeout(() => dismissToast(id), type === 'error' ? 7000 : 4500);
    },
    [dismissToast],
  );

  /* --------------------------- Confirmations --------------------------- */
  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        setConfirmState({ ...options, resolve });
      }),
    [],
  );
  const answerConfirm = useCallback((answer) => {
    setConfirmState((current) => {
      current?.resolve(answer);
      return null;
    });
  }, []);

  /* --------------------------- Persistence --------------------------- */
  const persist = useCallback(
    (key, value) => {
      if (!writeJson(key, value) && !storageWarned.current) {
        storageWarned.current = true;
        toast('Your browser could not save data on this device. Changes may be lost when you close the page.', 'error');
      }
    },
    [toast],
  );
  useEffect(() => persist(KEYS.contacts, contacts), [contacts, persist]);
  useEffect(() => persist(KEYS.campaigns, campaigns), [campaigns, persist]);
  useEffect(() => persist(KEYS.settings, settings), [settings, persist]);
  useEffect(() => {
    // Remember that demo campaigns were shown once, so "Clear demo data" is permanent.
    writeJson(KEYS.demoHandled, true);
  }, []);

  /* ------------------------------ Derived ------------------------------ */
  const annotated = useMemo(() => annotateContacts(contacts), [contacts]);
  const stats = useMemo(() => computeStats(annotated), [annotated]);

  /* ---------------------------- Contact actions ---------------------------- */
  const addContacts = useCallback((list, mode = 'add') => {
    setContacts((prev) => (mode === 'replace' ? list : [...prev, ...list]));
  }, []);
  const updateContact = useCallback((id, patch) => {
    setContacts((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);
  const removeContacts = useCallback((ids) => {
    const set = new Set(ids);
    setContacts((prev) => prev.filter((c) => !set.has(c.id)));
  }, []);
  const setConsent = useCallback((ids, consent) => {
    const set = new Set(ids);
    setContacts((prev) => prev.map((c) => (set.has(c.id) ? { ...c, consent } : c)));
  }, []);
  const loadDemoContacts = useCallback(() => {
    setContacts((prev) => [...prev, ...makeDemoContacts(uid)]);
  }, []);

  /* --------------------------- Campaign actions --------------------------- */
  const saveCampaign = useCallback((campaign) => {
    setCampaigns((prev) => {
      const exists = prev.some((c) => c.id === campaign.id);
      return exists ? prev.map((c) => (c.id === campaign.id ? campaign : c)) : [campaign, ...prev];
    });
  }, []);
  const deleteCampaign = useCallback((id) => {
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
  }, []);

  /* ----------------------------- Settings ----------------------------- */
  const updateSettings = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), []);

  /* ------------------------------ Data reset ------------------------------ */
  const clearDemoData = useCallback(() => {
    setContacts((prev) => prev.filter((c) => !c.isDemo));
    setCampaigns((prev) => prev.filter((c) => !c.isDemo));
  }, []);
  const resetAllData = useCallback(() => {
    setContacts([]);
    setCampaigns([]);
    setSettings({ ...DEFAULT_SETTINGS });
    [KEYS.contacts, KEYS.campaigns, KEYS.settings].forEach(removeKey);
  }, []);

  const hasDemoData = useMemo(
    () => contacts.some((c) => c.isDemo) || campaigns.some((c) => c.isDemo),
    [contacts, campaigns],
  );

  const value = useMemo(
    () => ({
      contacts,
      annotated,
      stats,
      campaigns,
      settings,
      hasDemoData,
      addContacts,
      updateContact,
      removeContacts,
      setConsent,
      loadDemoContacts,
      saveCampaign,
      deleteCampaign,
      updateSettings,
      clearDemoData,
      resetAllData,
      toast,
      confirm,
    }),
    [
      contacts, annotated, stats, campaigns, settings, hasDemoData, addContacts, updateContact,
      removeContacts, setConsent, loadDemoContacts, saveCampaign, deleteCampaign, updateSettings,
      clearDemoData, resetAllData, toast, confirm,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <Toasts toasts={toasts} onDismiss={dismissToast} />
      <ConfirmDialog state={confirmState} onAnswer={answerConfirm} />
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>.');
  return ctx;
}
