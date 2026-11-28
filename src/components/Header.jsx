import { Link, useLocation } from 'react-router-dom';
import { Menu, PlugZap } from 'lucide-react';
import { useApp } from '../context/AppContext';

const TITLES = [
  { match: (p) => p === '/', title: 'Dashboard', subtitle: 'Your customers and campaigns at a glance' },
  { match: (p) => p.startsWith('/customers'), title: 'Customers', subtitle: 'Upload, check and organise your customer list' },
  { match: (p) => p.startsWith('/composer'), title: 'New Campaign', subtitle: 'Write a message, add a picture and choose who receives it' },
  { match: (p) => p.startsWith('/campaigns'), title: 'Campaigns', subtitle: 'All your prepared and past campaigns' },
  { match: (p) => p.startsWith('/analytics'), title: 'Analytics', subtitle: 'How your campaigns are performing' },
  { match: (p) => p.startsWith('/settings'), title: 'Settings', subtitle: 'Business details, WhatsApp connection and data' },
];

export default function Header({ onMenu }) {
  const { pathname } = useLocation();
  const { settings } = useApp();
  const page = TITLES.find((t) => t.match(pathname)) || TITLES[0];
  const initial = (settings.businessName || 'B').trim().charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <button type="button" onClick={onMenu} className="btn-ghost -ml-2 !p-2 lg:hidden" aria-label="Open menu">
          <Menu size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-slate-900 sm:text-xl">{page.title}</h1>
          <p className="hidden truncate text-sm text-slate-500 sm:block">{page.subtitle}</p>
        </div>
        <Link
          to="/settings"
          className="flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          title="WhatsApp is not connected yet. Click to see what is needed."
        >
          <PlugZap size={14} />
          <span className="hidden sm:inline">WhatsApp not connected</span>
          <span className="sm:hidden">Not connected</span>
        </Link>
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-800 text-sm font-bold text-white" aria-hidden="true">
          {initial}
        </div>
      </div>
    </header>
  );
}
