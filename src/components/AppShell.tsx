import { useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Bell,
  ChevronDown,
  ChevronRight,
  Compass,
  FileText,
  Globe2,
  History,
  Layers3,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
  HelpCircle,
} from 'lucide-react';
import type { DisasterEvent, OperatorProfile } from '../../shared/types.ts';

export type NavRoute =
  | 'command'
  | 'intelligence'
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
  openGapCount: number;
  pendingVerificationCount: number;
  includeSample: boolean;
  apiHealthy: boolean;
  onToggleIncludeSample: (next: boolean) => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onOpenGapsInCommand: () => void;
  onPrimaryAction: () => void;
  primaryActionLabel: string;
  profile: OperatorProfile | null;
  children: ReactNode;
}

interface NavItemDef {
  id: string;
  label: string;
  icon: typeof Compass;
  route?: NavRoute;
  action?: 'notifications' | 'gaps';
  count?: number;
}

interface NavGroupDef {
  id: string;
  label: string;
  items: NavItemDef[];
}

function RescueLedgerMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="9.25" stroke="rgba(255,255,255,0.18)" strokeWidth="1.25" />
      <circle cx="12" cy="12" r="5" stroke="#F2F4F6" strokeWidth="1.3" />
      <path
        d="M12 2.75V6M12 18V21.25M2.75 12H6M18 12H21.25"
        stroke="#78A9E8"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.5" fill="#78A9E8" />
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
  openGapCount,
  pendingVerificationCount,
  includeSample,
  apiHealthy,
  onToggleIncludeSample,
  onOpenSearch,
  onOpenNotifications,
  onOpenGapsInCommand,
  onPrimaryAction,
  primaryActionLabel,
  profile,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    command: true,
    prediction: true,
    geographic: true,
    evidence: true,
    operations: true,
    evaluation: true,
    platform: true,
  });

  // 7-group operational information architecture exposing ONLY live, functional destinations.
  const navGroups: NavGroupDef[] = [
    {
      id: 'command',
      label: 'Command',
      items: [{ id: 'command', label: 'Command Overview', icon: Compass, route: 'command' }],
    },
    {
      id: 'prediction',
      label: 'Prediction & Intelligence',
      items: [
        {
          id: 'intelligence',
          label: 'Hazard Intelligence',
          icon: Activity,
          route: 'intelligence',
        },
      ],
    },
    {
      id: 'geographic',
      label: 'Geographic Intelligence',
      items: [
        {
          id: 'events',
          label: 'Disaster Events',
          icon: Globe2,
          route: 'events',
          count: events.length,
        },
      ],
    },
    {
      id: 'evidence',
      label: 'Evidence Intelligence',
      items: [
        {
          id: 'evidence',
          label: 'Evidence Ledger',
          icon: ShieldCheck,
          route: 'evidence',
          count: pendingVerificationCount > 0 ? pendingVerificationCount : undefined,
        },
        {
          id: 'reports',
          label: 'Report Ingestion',
          icon: FileText,
          route: 'reports',
        },
      ],
    },
    {
      id: 'operations',
      label: 'Preparedness & Ops',
      items: [
        {
          id: 'gaps',
          label: 'Information Gaps',
          icon: HelpCircle,
          action: 'gaps',
          count: openGapCount > 0 ? openGapCount : undefined,
        },
        {
          id: 'alerts',
          label: 'Alerts & Escalation',
          icon: Bell,
          action: 'notifications',
          count: unreadAlerts > 0 ? unreadAlerts : undefined,
        },
      ],
    },
    {
      id: 'evaluation',
      label: 'Evaluation & Learning',
      items: [{ id: 'audit', label: 'Audit Log', icon: History, route: 'audit' }],
    },
    {
      id: 'platform',
      label: 'Platform & Settings',
      items: [
        {
          id: 'architecture',
          label: 'Architecture & Roadmap',
          icon: Layers3,
          route: 'architecture',
        },
        { id: 'settings', label: 'Settings & Profile', icon: Settings, route: 'settings' },
      ],
    },
  ];

  // Unused import guard note: ensure clean icon consistency across groups

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleItemActivate = (item: NavItemDef) => {
    if (item.route) {
      onNavigate(item.route);
    } else if (item.action === 'notifications') {
      onOpenNotifications();
    } else if (item.action === 'gaps') {
      onOpenGapsInCommand();
    }
    setMobileNavOpen(false);
  };

  const renderSidebarBody = (isMobile = false) => {
    const isMini = !isMobile && collapsed;
    return (
      <div className="flex flex-col h-full bg-[#0D1117] border-r border-white/[0.08] select-none">
        {isMobile && (
          <div className="h-12 px-4 flex items-center justify-between border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <RescueLedgerMark size={19} />
              <span className="font-display text-sm font-medium tracking-tight text-[#F2F4F6]">
                RescueLedger
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 text-[#75818D] hover:text-[#F2F4F6] rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav
          className={`flex-1 overflow-y-auto ${isMini ? 'px-2 py-3 space-y-2' : 'px-2.5 py-3 space-y-3'}`}
          aria-label="Primary operational navigation"
        >
          {navGroups.map((group) => {
            const isOpen = expandedGroups[group.id] !== false;
            return (
              <div key={group.id}>
                {!isMini && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[10.5px] font-medium text-[#75818D] hover:text-[#A6B0BA] transition-colors"
                    aria-expanded={isOpen}
                  >
                    <span className="truncate">{group.label}</span>
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3 shrink-0 opacity-60" />
                    ) : (
                      <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                    )}
                  </button>
                )}

                {(isMini || isOpen) && (
                  <ul className={`space-y-0.5 ${isMini ? '' : 'mt-0.5'}`}>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = item.route ? activeRoute === item.route : false;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleItemActivate(item)}
                            title={isMini ? `${group.label} — ${item.label}` : undefined}
                            aria-current={isActive ? 'page' : undefined}
                            className={`w-full flex items-center ${
                              isMini ? 'justify-center px-0 py-2' : 'justify-between px-2.5 py-1.5'
                            } rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                              isActive
                                ? 'bg-[#1B232C] text-[#F2F4F6]'
                                : 'text-[#A6B0BA] hover:text-[#F2F4F6] hover:bg-white/[0.04]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isActive ? 'text-[#78A9E8]' : 'text-[#75818D]'
                                }`}
                                strokeWidth={1.65}
                              />
                              {!isMini && <span className="truncate">{item.label}</span>}
                            </span>
                            {!isMini && item.count !== undefined && (
                              <span
                                className={`font-mono text-[10.5px] tabular-nums ml-2 shrink-0 ${
                                  item.id === 'alerts' && unreadAlerts > 0
                                    ? 'text-[#F2A65A]'
                                    : isActive
                                      ? 'text-[#F2F4F6]'
                                      : 'text-[#75818D]'
                                }`}
                              >
                                {item.count}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom rail toggle & operator summary */}
        <div className="p-2 border-t border-white/[0.08] flex items-center justify-between gap-1 shrink-0">
          {!isMini && (
            <button
              type="button"
              onClick={() => {
                onNavigate('settings');
                setMobileNavOpen(false);
              }}
              className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.04] text-left transition-colors"
            >
              <div className="w-6 h-6 rounded-md bg-[#1B232C] border border-white/[0.08] flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5 text-[#A6B0BA]" />
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium text-[#F2F4F6] truncate">
                  {profile?.displayName || 'Duty Officer'}
                </div>
                <div className="text-[10px] text-[#75818D] truncate">
                  {profile?.timezone || 'UTC'}
                </div>
              </div>
            </button>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              className={`${
                isMini ? 'w-full justify-center' : ''
              } inline-flex items-center p-2 text-[#75818D] hover:text-[#F2F4F6] hover:bg-white/[0.05] rounded-lg transition-colors shrink-0`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full bg-[#0D1117] text-[#F2F4F6] flex flex-col">
      {/* Compact Global Top Bar (48px) */}
      <header className="h-12 sticky top-0 z-[600] bg-[#0D1117]/95 backdrop-blur-md border-b border-white/[0.08] px-3 lg:px-4 flex items-center justify-between gap-3 shrink-0">
        {/* Left Zone: Brand Identity + Event Scope Selector */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="lg:hidden p-1.5 text-[#A6B0BA] hover:text-[#F2F4F6] rounded-lg hover:bg-white/[0.05]"
            aria-label="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('command')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 focus:outline-none"
          >
            <RescueLedgerMark size={20} />
            <span className="font-display text-[14px] font-medium tracking-tight text-[#F2F4F6]">
              RescueLedger
            </span>
          </button>

          <span className="hidden sm:block h-4 w-px bg-white/[0.1] shrink-0" aria-hidden="true" />

          <div className="relative min-w-0">
            <label htmlFor="global-event-selector" className="sr-only">
              Active event scope
            </label>
            <select
              id="global-event-selector"
              value={selectedEventId}
              onChange={(e) => onSelectEventScope(e.target.value)}
              className="appearance-none bg-[#141A21] hover:bg-[#1B232C] border border-white/[0.08] rounded-lg pl-2.5 pr-7 py-1 text-[12px] font-medium text-[#F2F4F6] max-w-[165px] sm:max-w-[260px] truncate transition-colors cursor-pointer"
            >
              <option value="">All events ({events.length})</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.code} — {ev.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#75818D] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Center Zone: Global Search Trigger */}
        <div className="flex-1 max-w-sm hidden md:block">
          <button
            type="button"
            onClick={onOpenSearch}
            className="w-full flex items-center justify-between gap-2 px-3 py-1 bg-[#141A21]/90 hover:bg-[#1B232C] border border-white/[0.08] rounded-lg text-[12px] text-[#75818D] hover:text-[#A6B0BA] transition-colors"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Search events, evidence, reports...</span>
            </span>
            <kbd className="font-mono text-[10px] text-[#616D79] shrink-0">⌘K</kbd>
          </button>
        </div>

        {/* Right Zone: Dataset Scope + System Status + Alerts + Profile + Primary Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Operational status & dataset transparency indicator */}
          <button
            type="button"
            onClick={() => onToggleIncludeSample(!includeSample)}
            title={
              includeSample
                ? 'Showing sample demonstration records alongside user records. Click to show user-created records only.'
                : 'Showing user-created records only. Click to include sample demonstration records.'
            }
            className="hidden xl:inline-flex items-center gap-2 px-2.5 py-1 text-[11px] text-[#A6B0BA] hover:text-[#F2F4F6] hover:bg-white/[0.04] rounded-lg transition-colors whitespace-nowrap"
          >
            <span className={apiHealthy ? 'text-[#65C58A]' : 'text-[#FF555B]'}>
              {apiHealthy ? 'Connected' : 'API error'}
            </span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span className={includeSample ? 'text-[#F2A65A]/90' : 'text-[#A6B0BA]'}>
              {includeSample ? 'Includes demo data' : 'User data only'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            className="md:hidden p-1.5 text-[#A6B0BA] hover:text-[#F2F4F6] rounded-lg hover:bg-white/[0.05]"
            aria-label="Global search"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={`Notifications (${unreadAlerts} unacknowledged)`}
            className="inline-flex items-center gap-1.5 px-2 py-1.5 text-[12px] text-[#A6B0BA] hover:text-[#F2F4F6] hover:bg-white/[0.05] rounded-lg transition-colors whitespace-nowrap"
          >
            <Bell className="w-4 h-4" strokeWidth={1.65} />
            {unreadAlerts > 0 && (
              <span className="font-mono tabular-nums text-[11px] font-medium text-[#F2A65A]">
                {unreadAlerts}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Operator profile and settings"
            title={profile ? `${profile.displayName} — ${profile.roleTitle}` : 'Profile & Settings'}
            className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#141A21] hover:bg-[#1B232C] border border-white/[0.08] text-[#A6B0BA] hover:text-[#F2F4F6] transition-colors"
          >
            <User className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.1} />
            <span>{primaryActionLabel}</span>
          </button>
        </div>
      </header>

      {/* Body: Collapsible Sidebar + Active Workspace Viewport */}
      <div className="flex-1 flex min-w-0 min-h-0">
        <aside
          className={`hidden lg:block shrink-0 sticky top-12 h-[calc(100vh-48px)] transition-[width] duration-150 ${
            collapsed ? 'w-[56px]' : 'w-[228px]'
          }`}
        >
          {renderSidebarBody(false)}
        </aside>

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[900] bg-black/65 backdrop-blur-[2px] lg:hidden flex"
              onClick={() => setMobileNavOpen(false)}
            >
              <motion.aside
                initial={{ x: -24, opacity: 0.7 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -24, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="w-64 h-full"
                onClick={(e) => e.stopPropagation()}
              >
                {renderSidebarBody(true)}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 min-w-0 flex flex-col">{children}</main>
      </div>
    </div>
  );
}
