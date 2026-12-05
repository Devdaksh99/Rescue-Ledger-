import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AlertRecord,
  DisasterEvent,
  EvidenceRecord,
  OperatorProfile,
  OverviewPayload,
  ReportRecord,
  SourceRecord,
} from '../shared/types.ts';
import { AppShell, type NavRoute } from './components/AppShell.tsx';
import { ArchitectureView } from './components/ArchitectureView.tsx';
import { AuditLogView } from './components/AuditLogView.tsx';
import { CommandOverview, type CommandRailTab } from './components/CommandOverview.tsx';
import { CommandSearchModal } from './components/CommandSearchModal.tsx';
import { CreateEventModal } from './components/CreateEventModal.tsx';
import { CreateEvidenceModal } from './components/CreateEvidenceModal.tsx';
import { CreateGapModal } from './components/CreateGapModal.tsx';
import { EventsView } from './components/EventsView.tsx';
import { EvidenceLedgerView } from './components/EvidenceLedgerView.tsx';
import { IntelligenceView } from './components/IntelligenceView.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { api } from './lib/api.ts';

export default function App() {
  const [route, setRoute] = useState<NavRoute>('command');
  const [commandRailTab, setCommandRailTab] = useState<CommandRailTab>('events');
  const [profile, setProfile] = useState<OperatorProfile | null>(null);
  const [includeSample, setIncludeSample] = useState<boolean>(true);
  const [selectedEventScope, setSelectedEventScope] = useState<string>('');

  // Shared core datasets refreshed cleanly from backend SQLite
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [allEvents, setAllEvents] = useState<DisasterEvent[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [evidence, setEvidence] = useState<EvidenceRecord[]>([]);
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);

  const [loadingOverview, setLoadingOverview] = useState<boolean>(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // Active sub-selection states
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [reportsSubTab, setReportsSubTab] = useState<'registry' | 'submit' | 'pipelines'>('registry');
  const [reportDraftEventId, setReportDraftEventId] = useState<string | undefined>(undefined);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null);

  // Overlays & modals
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [createEventOpen, setCreateEventOpen] = useState(false);
  const [createEvidenceOpen, setCreateEvidenceOpen] = useState(false);
  const [evidenceInitialReportId, setEvidenceInitialReportId] = useState<string | null>(null);
  const [createGapOpen, setCreateGapOpen] = useState(false);
  const [gapDefaultEventId, setGapDefaultEventId] = useState<string | undefined>(undefined);

  // Initial profile fetch
  useEffect(() => {
    api
      .getProfile()
      .then((prof) => {
        setProfile(prof);
        setIncludeSample(prof.showSampleData);
      })
      .catch(() => {});
  }, []);

  const refreshData = useCallback(async () => {
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const [ov, evRes, rptRes, evdRes, srcRes, altRes] = await Promise.all([
        api.getOverview({ eventId: selectedEventScope || undefined, includeSample }),
        api.listEvents({ includeSample }),
        api.listReports({ includeSample }),
        api.listEvidence({ includeSample }),
        api.listSources(includeSample),
        api.listAlerts(includeSample),
      ]);
      setOverview(ov);
      setAllEvents(evRes.events);
      setReports(rptRes.reports);
      setEvidence(evdRes.evidence);
      setSources(srcRes.sources);
      setAlerts(altRes.alerts);
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Failed to reach RescueLedger API');
    } finally {
      setLoadingOverview(false);
    }
  }, [includeSample, selectedEventScope]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  // Global keyboard shortcut: Cmd/Ctrl + K for Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const timezone = profile?.timezone || 'UTC';
  const basemapMode = profile?.mapBasemap || 'dark_tiles';
  const unreadAlerts = useMemo(() => alerts.filter((a) => !a.isRead).length, [alerts]);
  const openGapCount = useMemo(
    () => allEvents.reduce((sum, ev) => sum + (ev.stats?.openGapCount ?? 0), 0),
    [allEvents]
  );
  const pendingVerificationCount = useMemo(
    () =>
      evidence.filter(
        (rec) =>
          rec.verificationStatus === 'unreviewed' ||
          rec.verificationStatus === 'pending_verification'
      ).length,
    [evidence]
  );

  // Navigation helpers
  const openEventWorkspace = (eventId: string) => {
    setActiveEventId(eventId);
    setRoute('events');
  };

  const openIntelligenceView = (eventId?: string) => {
    if (eventId) {
      setSelectedEventScope(eventId);
    }
    setRoute('intelligence');
  };

  const openReportsView = (reportId?: string) => {
    setReportsSubTab('registry');
    setSelectedReportId(reportId ?? null);
    setRoute('reports');
  };

  const startReportSubmit = (eventId?: string) => {
    setReportDraftEventId(eventId || selectedEventScope || allEvents[0]?.id);
    setReportsSubTab('submit');
    setRoute('reports');
  };

  const openEvidenceView = (evidenceId?: string) => {
    setSelectedEvidenceId(evidenceId ?? null);
    setRoute('evidence');
  };

  const handleNavigate = (nextRoute: NavRoute) => {
    setRoute(nextRoute);
    if (nextRoute === 'command') {
      setCommandRailTab('events');
    }
    if (nextRoute === 'events') {
      setActiveEventId(null);
    }
    if (nextRoute === 'reports') {
      setReportsSubTab('registry');
    }
  };

  const handleOpenGapsInCommand = () => {
    setCommandRailTab('gaps');
    setRoute('command');
  };

  const handleSelectEventScope = (eventId: string) => {
    setSelectedEventScope(eventId);
    if (route === 'events' && eventId) {
      setActiveEventId(eventId);
    }
  };

  const handleToggleIncludeSample = (next: boolean) => {
    setIncludeSample(next);
    setSelectedEventScope('');
  };

  const primaryActionConfig = (() => {
    if (route === 'reports') {
      return {
        label: 'Submit Report',
        handler: () => startReportSubmit(selectedEventScope || undefined),
      };
    }
    if (route === 'evidence') {
      return {
        label: 'Log Evidence',
        handler: () => {
          setEvidenceInitialReportId(null);
          setCreateEvidenceOpen(true);
        },
      };
    }
    return { label: 'New Event', handler: () => setCreateEventOpen(true) };
  })();

  const handleMarkAlertRead = async (id: string) => {
    await api.markAlertRead(id);
    await refreshData();
  };

  const handleMarkAllAlertsRead = async () => {
    await api.markAllAlertsRead();
    await refreshData();
  };

  const handleResolveGap = async (
    gapId: string,
    nextStatus: 'open' | 'in_review' | 'resolved'
  ) => {
    await api.updateAssessment(gapId, { status: nextStatus });
    await refreshData();
  };

  return (
    <>
      <AppShell
        activeRoute={route}
        onNavigate={handleNavigate}
        events={allEvents}
        selectedEventId={selectedEventScope}
        onSelectEventScope={handleSelectEventScope}
        unreadAlerts={unreadAlerts}
        openGapCount={openGapCount}
        pendingVerificationCount={pendingVerificationCount}
        includeSample={includeSample}
        apiHealthy={overviewError === null}
        onToggleIncludeSample={handleToggleIncludeSample}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenNotifications={() => setNotificationsOpen(true)}
        onOpenGapsInCommand={handleOpenGapsInCommand}
        onPrimaryAction={primaryActionConfig.handler}
        primaryActionLabel={primaryActionConfig.label}
        profile={profile}
      >
        {route === 'command' && (
          <CommandOverview
            overview={overview}
            loading={loadingOverview}
            error={overviewError}
            selectedEventId={selectedEventScope}
            includeSample={includeSample}
            basemapMode={basemapMode}
            timezone={timezone}
            initialRailTab={commandRailTab}
            onToggleIncludeSample={handleToggleIncludeSample}
            onRefresh={() => void refreshData()}
            onOpenEvent={openEventWorkspace}
            onOpenIntelligence={openIntelligenceView}
            onOpenReports={openReportsView}
            onStartReportSubmit={startReportSubmit}
            onOpenEvidence={openEvidenceView}
            onOpenAudit={() => setRoute('audit')}
            onCreateEvent={() => setCreateEventOpen(true)}
            onCreateGap={() => {
              setGapDefaultEventId(selectedEventScope || allEvents[0]?.id);
              setCreateGapOpen(true);
            }}
            onResolveGap={handleResolveGap}
          />
        )}

        {route === 'intelligence' && (
          <IntelligenceView
            events={allEvents}
            reports={reports}
            evidence={evidence}
            sources={sources}
            selectedEventId={selectedEventScope}
            timezone={timezone}
            aiProviderConfigured={overview?.serverConfig?.aiProviderConfigured ?? false}
            onSelectEventScope={handleSelectEventScope}
            onOpenEvent={openEventWorkspace}
            onOpenArchitecture={() => setRoute('architecture')}
          />
        )}

        {route === 'events' && (
          <EventsView
            events={allEvents}
            activeEventId={activeEventId}
            includeSample={includeSample}
            basemapMode={basemapMode}
            timezone={timezone}
            onSelectEvent={(id) => setActiveEventId(id)}
            onCreateEvent={() => setCreateEventOpen(true)}
            onOpenIntelligence={openIntelligenceView}
            onSubmitReportForEvent={(evId) => startReportSubmit(evId)}
            onLogEvidenceForEvent={(_evId, rptId) => {
              setEvidenceInitialReportId(rptId ?? null);
              setCreateEvidenceOpen(true);
            }}
            onCreateGapForEvent={(evId) => {
              setGapDefaultEventId(evId);
              setCreateGapOpen(true);
            }}
            onOpenEvidenceRecord={(evdId) => openEvidenceView(evdId)}
            onOpenReportRecord={(rptId) => openReportsView(rptId)}
            onDataChanged={() => void refreshData()}
          />
        )}

        {route === 'reports' && (
          <ReportsView
            events={allEvents}
            reports={reports}
            sources={sources}
            selectedReportId={selectedReportId}
            initialSubTab={reportsSubTab}
            defaultEventId={reportDraftEventId}
            basemapMode={basemapMode}
            timezone={timezone}
            onSelectReport={(id) => setSelectedReportId(id)}
            onPromoteToEvidence={(rpt) => {
              setEvidenceInitialReportId(rpt.id);
              setCreateEvidenceOpen(true);
            }}
            onOpenEvent={openEventWorkspace}
            onReportCreated={() => {
              void refreshData();
            }}
            onDataChanged={() => void refreshData()}
          />
        )}

        {route === 'evidence' && (
          <EvidenceLedgerView
            events={allEvents}
            sources={sources}
            evidenceList={evidence}
            selectedEvidenceId={selectedEvidenceId}
            timezone={timezone}
            onSelectEvidence={(id) => setSelectedEvidenceId(id)}
            onCreateEvidence={() => {
              setEvidenceInitialReportId(null);
              setCreateEvidenceOpen(true);
            }}
            onOpenReport={(rptId) => openReportsView(rptId)}
            onOpenEvent={openEventWorkspace}
            onDataChanged={() => void refreshData()}
          />
        )}

        {route === 'audit' && (
          <AuditLogView
            events={allEvents}
            timezone={timezone}
            onOpenEvent={openEventWorkspace}
            onOpenEvidence={(id) => openEvidenceView(id)}
            onOpenReport={(id) => openReportsView(id)}
          />
        )}

        {route === 'architecture' && (
          <ArchitectureView onNavigate={handleNavigate} />
        )}

        {route === 'settings' && (
          <SettingsView
            profile={profile}
            serverConfig={overview?.serverConfig}
            onProfileUpdated={(next) => {
              setProfile(next);
              setIncludeSample(next.showSampleData);
              void refreshData();
            }}
            onSampleDataReset={() => {
              setIncludeSample(true);
              void refreshData();
            }}
          />
        )}
      </AppShell>

      <CommandSearchModal
        open={searchOpen}
        includeSample={includeSample}
        onClose={() => setSearchOpen(false)}
        onOpenEvent={openEventWorkspace}
        onOpenReport={(id) => openReportsView(id)}
        onOpenEvidence={(id) => openEvidenceView(id)}
      />

      <NotificationsDrawer
        open={notificationsOpen}
        alerts={alerts}
        timezone={timezone}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={handleMarkAlertRead}
        onMarkAllRead={handleMarkAllAlertsRead}
        onOpenEvent={openEventWorkspace}
      />

      <CreateEventModal
        open={createEventOpen}
        basemapMode={basemapMode}
        onClose={() => setCreateEventOpen(false)}
        onCreated={(created) => {
          void refreshData();
          openEventWorkspace(created.id);
        }}
      />

      <CreateEvidenceModal
        open={createEvidenceOpen}
        reports={reports}
        initialReportId={evidenceInitialReportId}
        onClose={() => setCreateEvidenceOpen(false)}
        onCreated={(record) => {
          void refreshData();
          openEvidenceView(record.id);
        }}
      />

      <CreateGapModal
        open={createGapOpen}
        events={allEvents}
        defaultEventId={gapDefaultEventId}
        onClose={() => setCreateGapOpen(false)}
        onCreated={() => {
          void refreshData();
        }}
      />
    </>
  );
}
