import { useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronDown,
  FileText,
  Globe2,
  History,
  Layers3,
  Menu,
  Plus,
  Radar,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { DisasterEvent, OperatorProfile } from '../../shared/types.ts';

export type NavRoute =
  | 'command'
  | 'events'
  | 'reports'
  | 'evidence'
  | 'audit'
  | 'architecture'
  | 'settings';

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  events: DisasterEvent[];
  selectedEventId: string;
  onSelectEventScope: (eventId: string) => void;
  unreadAlerts: number;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onPrimaryAction: () => void;
  primaryActionLabel: string;
  profile: OperatorProfile | null;
  children: ReactNode;
}

const PRIMARY_NAV: Array<{ id: NavRoute; label: string; icon: typeof Radar }> = [
  { id: 'command', label: 'Command Overview', icon: Radar },
  { id: 'events', label: 'Disaster Events', icon: Globe2 },
  { id: 'reports', label: 'Report Ingestion', icon: FileText },
  { id: 'evidence', label: 'Evidence Ledger', icon: ShieldCheck },
  { id: 'audit', label: 'Audit Log', icon: History },
];

function BrandMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2" y="2" width="20" height="20" rx="4" stroke="#38BDF8" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="5" stroke="#E2E8F0" strokeWidth="1.4" />
      <path d="M12 4.5V7M12 17V19.5M4.5 12H7M17 12H19.5" stroke="#38BDF8" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="12" cy="12" r="1.5" fill="#38BDF8" />
    </svg>
  );
}

export function AppShell({
  activeRoute,
  onNavigate,
  events,
  selectedEventId,
  onSelectEventScope,
  unreadAlerts,
  onOpenSearch,
  onOpenNotifications,
  onPrimaryAction,
  primaryActionLabel,
  profile,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleNavClick = (route: NavRoute) => {
    onNavigate(route);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0b121e] border-r border-slate-800/90">
      {/* Brand header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('command')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none"
        >
          <BrandMark />
          <span className="font-display text-[15px] font-semibold tracking-tight text-slate-100">
            RescueLedger
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-slate-100"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-slate-500">
            Operational Workspace
          </div>
          <ul className="space-y-0.5">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#162236] text-slate-50'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                    }`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-sky-400' : 'text-slate-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-slate-500">
            Platform Architecture
          </div>
          <ul className="space-y-0.5">
            <li>
              <button
                type="button"
                onClick={() => handleNavClick('architecture')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                  activeRoute === 'architecture'
                    ? 'bg-[#162236] text-slate-50'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                }`}
                aria-current={activeRoute === 'architecture' ? 'page' : undefined}
              >
                <Layers3
                  className={`w-4 h-4 shrink-0 ${
                    activeRoute === 'architecture' ? 'text-sky-400' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">Systems & Roadmap</span>
              </button>
            </li>
          </ul>
          <p className="px-2.5 mt-2 text-[11px] leading-relaxed text-slate-500">
            Stage 1 foundation covering 6 interconnected systems and 25 planned capabilities.
          </p>
        </div>
      </nav>

      {/* Operator profile footer */}
      <div className="p-3 border-t border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('settings')}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors ${
            activeRoute === 'settings'
              ? 'bg-[#162236] text-slate-100'
              : 'hover:bg-slate-800/50 text-slate-300'
          }`}
        >
          <div className="w-7 h-7 rounded-md bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
            <User className="w-3.5 h-3.5 text-slate-300" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-slate-100 truncate">
              {profile?.displayName || 'Duty Officer'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {profile?.roleTitle || 'Profile & settings'}
            </div>
          </div>
          <Settings className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#080d16] text-slate-100 flex">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-[900] bg-black/65 lg:hidden flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main viewport column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean single-row operational top bar */}
        <header className="h-14 sticky top-0 z-[500] bg-[#0b121e]/95 backdrop-blur-sm border-b border-slate-800/90 px-4 lg:px-6 flex items-center justify-between gap-4">
          {/* Left: Mobile menu + Contextual Incident/Event Selector */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 text-slate-300 hover:text-white rounded-md hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative min-w-0">
              <label htmlFor="event-scope-selector" className="sr-only">
                Active incident scope
              </label>
              <select
                id="event-scope-selector"
                value={selectedEventId}
                onChange={(e) => onSelectEventScope(e.target.value)}
                className="appearance-none bg-[#111b2c] hover:bg-[#162236] border border-slate-700/80 rounded-md pl-3 pr-8 py-1.5 text-xs font-medium text-slate-100 max-w-[210px] sm:max-w-[300px] truncate transition-colors cursor-pointer"
              >
                <option value="">All active events ({events.length})</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.code} — {ev.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Center: Global search trigger */}
          <div className="flex-1 max-w-md hidden md:block">
            <button
              type="button"
              onClick={onOpenSearch}
              className="w-full flex items-center justify-between gap-2 px-3 py-1.5 bg-[#080d16] hover:bg-[#111b2c] border border-slate-800 rounded-md text-xs text-slate-400 transition-colors"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">Search events, reports, evidence, sources...</span>
              </span>
              <kbd className="font-mono text-[10px] text-slate-500 shrink-0">Ctrl K</kbd>
            </button>
          </div>

          {/* Right: Mobile search icon + Notifications + Primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="md:hidden p-2 text-slate-300 hover:text-white rounded-md hover:bg-slate-800"
              aria-label="Search workspace"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative inline-flex items-center gap-1.5 px-2.5 py-2 text-xs text-slate-300 hover:text-white rounded-md hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0"
              aria-label={`Notifications (${unreadAlerts} unread)`}
            >
              <Bell className="w-4 h-4" />
              {unreadAlerts > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-semibold text-amber-400">
                  {unreadAlerts}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{primaryActionLabel}</span>
            </button>
          </div>
        </header>

        {/* Main operational workspace */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
