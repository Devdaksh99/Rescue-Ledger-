import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  FilePlus2,
  Loader2,
  Plus,
  Search,
  ShieldPlus,
} from 'lucide-react';
import {
  DISASTER_TYPES,
  DISASTER_TYPE_LABELS,
  EVENT_STATUSES,
  EVENT_STATUS_LABELS,
  SEVERITY_LEVELS,
  SEVERITY_LABELS,
  type DisasterEvent,
  type EventStatus,
  type EventWorkspacePayload,
  type SeverityLevel,
} from '../../shared/types.ts';
import { api, ClientApiError } from '../lib/api.ts';
import { formatCoords, formatShortTime, formatTimestamp } from '../lib/format.ts';
import { GeoIntelligenceMap } from './GeoIntelligenceMap.tsx';
import { OperationalTimeline } from './OperationalTimeline.tsx';
import {
  EventStatusLabel,
  InfraStatusLabel,
  ReportStatusLabel,
  SampleMarker,
  SeverityLabel,
  VerificationLabel,
} from './StatusIndicators.tsx';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  SectionHeader,
  SegmentedTabs,
  VerificationMicroBar,
} from './ui/WorkspacePrimitives.tsx';

interface EventsViewProps {
  events: DisasterEvent[];
  activeEventId: string | null;
  includeSample: boolean;
  basemapMode: 'dark_tiles' | 'vector_only';
  timezone: string;
  onSelectEvent: (eventId: string | null) => void;
  onCreateEvent: () => void;
  onOpenIntelligence?: (eventId: string) => void;
  onSubmitReportForEvent: (eventId: string) => void;
  onLogEvidenceForEvent: (eventId: string, reportId?: string) => void;
  onCreateGapForEvent: (eventId: string) => void;
  onOpenEvidenceRecord: (evidenceId: string) => void;
  onOpenReportRecord: (reportId: string) => void;
  onDataChanged: () => void;
}

type WorkspaceTab = 'overview' | 'reports' | 'evidence' | 'context' | 'gaps' | 'audit';
type StatusFilterValue = 'all' | EventStatus;

export function EventsView({
  events,
  activeEventId,
  basemapMode,
  timezone,
  onSelectEvent,
  onCreateEvent,
  onOpenIntelligence,
  onSubmitReportForEvent,
  onLogEvidenceForEvent,
  onCreateGapForEvent,
  onOpenEvidenceRecord,
  onOpenReportRecord,
  onDataChanged,
}: EventsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const [workspace, setWorkspace] = useState<EventWorkspacePayload | null>(null);
  const [wsLoading, setWsLoading] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsTab, setWsTab] = useState<WorkspaceTab>('overview');

  // Inline event status / severity update controls
  const [nextStatus, setNextStatus] = useState<EventStatus>('monitoring');
  const [nextSeverity, setNextSeverity] = useState<SeverityLevel>('moderate');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateErr, setUpdateErr] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (id: string) => {
    setWsLoading(true);
    setWsError(null);
    try {
      const data = await api.getEventWorkspace(id);
      setWorkspace(data);
      setNextStatus(data.event.status);
      setNextSeverity(data.event.severity);
    } catch (err) {
      setWsError(err instanceof Error ? err.message : 'Unable to load event workspace');
    } finally {
      setWsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeEventId) {
      void loadWorkspace(activeEventId);
    } else {
      setWorkspace(null);
      setWsTab('overview');
      setUpdateMsg(null);
      setUpdateErr(null);
    }
  }, [activeEventId, loadWorkspace]);

  const handleUpdateEventStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setUpdatingStatus(true);
    setUpdateMsg(null);
    setUpdateErr(null);
    try {
      await api.updateEvent(workspace.event.id, {
        status: nextStatus,
        severity: nextSeverity,
        statusNote: statusNote.trim() || undefined,
      });
      setStatusNote('');
      setUpdateMsg('Event status updated and logged to audit trail.');
      await loadWorkspace(workspace.event.id);
      onDataChanged();
    } catch (err) {
      setUpdateErr(err instanceof ClientApiError ? err.message : 'Failed to update event status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleGapStatus = async (id: string, status: 'open' | 'in_review' | 'resolved') => {
    if (!workspace) return;
    await api.updateAssessment(id, { status });
    await loadWorkspace(workspace.event.id);
    onDataChanged();
  };

  // ── Individual Event Workspace ────────────────────────────────────────────
  if (activeEventId) {
    if (wsLoading && !workspace) {
      return (
        <div className="p-5 lg:p-7 max-w-[1600px] mx-auto">
          <LoadingState rows={6} />
        </div>
      );
    }

    if (wsError || !workspace) {
      return (
        <div className="p-5 lg:p-7 max-w-[1600px] mx-auto space-y-4">
          <button
            type="button"
            onClick={() => onSelectEvent(null)}
            className="inline-flex items-center gap-1.5 text-xs text-[#A6B0BA] hover:text-[#F2F4F6] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to all events</span>
          </button>
          <ErrorState
            title="Unable to open event workspace"
            message={wsError || 'Event record not found.'}
            onRetry={() => void loadWorkspace(activeEventId)}
          />
        </div>
      );
    }

    const ev = workspace.event;

    return (
      <div className="flex flex-col min-w-0">
        {/* Event Header */}
        <div className="px-5 lg:px-7 py-4 bg-[#141A21] border-b border-white/[0.08] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectEvent(null)}
              className="inline-flex items-center gap-1.5 text-xs text-[#A6B0BA] hover:text-[#F2F4F6] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All disaster events</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenIntelligence && (
                <button
                  type="button"
                  onClick={() => onOpenIntelligence(ev.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
                >
                  <Activity className="w-3.5 h-3.5 text-[#78A9E8]" />
                  <span>Hazard Intelligence</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSubmitReportForEvent(ev.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#78A9E8]" />
                <span>Submit report</span>
              </button>
              <button
                type="button"
                onClick={() => onLogEvidenceForEvent(ev.id, workspace.reports[0]?.id)}
                disabled={workspace.reports.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B232C] hover:bg-[#222C36] disabled:opacity-40 text-[#F2F4F6] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
              >
                <ShieldPlus className="w-3.5 h-3.5 text-[#65C58A]" />
                <span>Log evidence</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateGapForEvent(ev.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#F2A65A]" />
                <span>Log info gap</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#75818D]">
                <span className="font-mono text-[#F2F4F6]">{ev.code}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#75818D]">{ev.id}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#A6B0BA]">{DISASTER_TYPE_LABELS[ev.disasterType]}</span>
                <span aria-hidden="true">·</span>
                <EventStatusLabel status={ev.status} />
                <span aria-hidden="true">·</span>
                <SeverityLabel severity={ev.severity} />
                {ev.isSample && (
                  <>
                    <span aria-hidden="true">·</span>
                    <SampleMarker />
                  </>
                )}
              </div>
              <h1 className="font-display text-xl font-medium tracking-tight text-[#F2F4F6] mt-1.5 text-balance">
                {ev.name}
              </h1>
              <p className="text-xs text-[#A6B0BA] mt-1.5 leading-relaxed">
                {ev.description}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2.5 text-[11px] text-[#75818D]">
                <span className="text-[#A6B0BA]">
                  {ev.location.name}
                  {ev.location.region ? `, ${ev.location.region}` : ''}, {ev.location.country}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatCoords(ev.location.latitude, ev.location.longitude)}
                </span>
                {ev.location.radiusKm && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Est. radius {ev.location.radiusKm} km
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Started {formatTimestamp(ev.startedAt, timezone)}
                </span>
              </div>
            </div>

            {/* Compact status transition control */}
            <form
              onSubmit={handleUpdateEventStatus}
              className="bg-[#0D1117] border border-white/[0.08] rounded-xl p-3.5 space-y-2 text-xs shrink-0 lg:w-80"
            >
              <div className="text-[11px] font-medium text-[#75818D]">Update event status</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Event status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as EventStatus)}
                  className="rl-input px-2.5 py-1.5 text-xs"
                >
                  {EVENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {EVENT_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Event severity"
                  value={nextSeverity}
                  onChange={(e) => setNextSeverity(e.target.value as SeverityLevel)}
                  className="rl-input px-2.5 py-1.5 text-xs"
                >
                  {SEVERITY_LEVELS.map((s) => (
                    <option key={s} value={s}>
                      {SEVERITY_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional rationale for audit log"
                  className="rl-input flex-1 min-w-0 px-2.5 py-1.5 text-[11px]"
                />
                <button
                  type="submit"
                  disabled={
                    updatingStatus ||
                    (nextStatus === ev.status && nextSeverity === ev.severity)
                  }
                  className="px-3 py-1.5 bg-[#F2F4F6] hover:bg-white disabled:bg-[#1B232C] disabled:text-[#75818D] text-[#0D1117] font-medium rounded-lg text-[11px] whitespace-nowrap transition-colors"
                >
                  {updatingStatus ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Save'}
                </button>
              </div>
              {updateMsg && <div className="text-[11px] text-[#65C58A]">{updateMsg}</div>}
              {updateErr && <div className="text-[11px] text-[#FF555B]">{updateErr}</div>}
            </form>
          </div>

          {/* Event workspace tabs */}
          <div className="pt-1 border-t border-white/[0.06]">
            <SegmentedTabs
              compact
              value={wsTab}
              onChange={setWsTab}
              options={[
                { value: 'overview', label: 'Map & Timeline' },
                { value: 'reports', label: 'Reports', count: workspace.reports.length },
                { value: 'evidence', label: 'Evidence', count: workspace.evidence.length },
                {
                  value: 'context',
                  label: 'Forecasts & Infra',
                  count: workspace.forecasts.length + workspace.infrastructure.length,
                },
                {
                  value: 'gaps',
                  label: 'Gaps & Tasks',
                  count: workspace.assessments.length + workspace.tasks.length,
                },
                { value: 'audit', label: 'Decisions & Audit', count: workspace.audit.length },
              ]}
            />
          </div>
        </div>

        {/* Tab content */}
        {wsTab === 'overview' && (
          <div className="flex flex-col">
            <GeoIntelligenceMap
              events={[ev]}
              reports={workspace.reports}
              evidence={workspace.evidence}
              infrastructure={workspace.infrastructure}
              focusedEventId={ev.id}
              basemapMode={basemapMode}
              timezone={timezone}
              heightClass="h-[460px]"
              onSelectEvidence={onOpenEvidenceRecord}
              onSelectReport={onOpenReportRecord}
            />
            <OperationalTimeline
              items={workspace.timeline}
              timezone={timezone}
              onSelectItem={(item) => {
                if (item.kind === 'report') onOpenReportRecord(item.entityId);
                else if (item.kind === 'evidence') onOpenEvidenceRecord(item.entityId);
              }}
            />
          </div>
        )}

        {wsTab === 'reports' && (
          <div className="p-5 lg:p-7 max-w-[1600px] w-full mx-auto">
            {workspace.reports.length === 0 ? (
              <div className="rl-surface rounded-xl">
                <EmptyState
                  title={`No reports have been ingested for ${ev.code} yet`}
                  description="Submit a field report, bulletin, or observation with verbatim text preservation."
                  action={
                    <button
                      type="button"
                      onClick={() => onSubmitReportForEvent(ev.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#F2F4F6] hover:bg-white text-[#0D1117] rounded-lg transition-colors"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>Submit first report</span>
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="rl-surface rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] text-[#75818D] bg-[#141A21]">
                      <th className="py-2.5 px-4 font-medium">ID</th>
                      <th className="py-2.5 px-4 font-medium">Report title</th>
                      <th className="py-2.5 px-4 font-medium">Source</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Evidence</th>
                      <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {workspace.reports.map((rpt) => (
                      <tr
                        key={rpt.id}
                        onClick={() => onOpenReportRecord(rpt.id)}
                        className="hover:bg-[#1B232C]/70 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-[#75818D] whitespace-nowrap">
                          {rpt.id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#F2F4F6]">{rpt.title}</div>
                          <div className="text-[11px] text-[#75818D] line-clamp-1 mt-0.5">
                            {rpt.rawContent}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#A6B0BA] whitespace-nowrap">
                          {rpt.source.name}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <ReportStatusLabel status={rpt.status} />
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#A6B0BA]">
                          {rpt.evidenceCount ?? 0}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-[#75818D] text-right whitespace-nowrap">
                          {formatShortTime(rpt.observationAt, timezone)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {wsTab === 'evidence' && (
          <div className="p-5 lg:p-7 max-w-[1600px] w-full mx-auto">
            {workspace.evidence.length === 0 ? (
              <div className="rl-surface rounded-xl">
                <EmptyState
                  title={`No evidence records linked to ${ev.code} yet`}
                  description={
                    workspace.reports.length > 0
                      ? 'Promote an ingested report into an auditable Evidence Ledger entry.'
                      : 'Submit a report first to preserve source provenance.'
                  }
                  action={
                    workspace.reports.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => onLogEvidenceForEvent(ev.id, workspace.reports[0].id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#F2F4F6] hover:bg-white text-[#0D1117] rounded-lg transition-colors"
                      >
                        <ShieldPlus className="w-3.5 h-3.5" />
                        <span>Log evidence from report</span>
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="rl-surface rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] text-[#75818D] bg-[#141A21]">
                      <th className="py-2.5 px-4 font-medium">ID</th>
                      <th className="py-2.5 px-4 font-medium">Evidence</th>
                      <th className="py-2.5 px-4 font-medium">Source report</th>
                      <th className="py-2.5 px-4 font-medium">Verification</th>
                      <th className="py-2.5 px-4 font-medium text-right">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {workspace.evidence.map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => onOpenEvidenceRecord(rec.id)}
                        className="hover:bg-[#1B232C]/70 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-[#75818D] whitespace-nowrap">
                          {rec.id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#F2F4F6]">{rec.title}</div>
                          <div className="text-[11px] text-[#75818D] line-clamp-1 mt-0.5">
                            {rec.statusRationale}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#A6B0BA] whitespace-nowrap">
                          {rec.reportId}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <VerificationLabel status={rec.verificationStatus} />
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-[#75818D] text-right whitespace-nowrap">
                          {formatShortTime(rec.updatedAt, timezone)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {wsTab === 'context' && (
          <div className="p-5 lg:p-7 max-w-[1600px] w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <div className="bg-[#141A21] border border-dashed border-[#78A9E8]/30 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0D1117]/50 flex items-center justify-between gap-2">
                <h2 className="font-display font-medium text-[#F2F4F6]">
                  Stored Forecast Records ({workspace.forecasts.length})
                </h2>
                <span className="text-[11px] text-[#78A9E8]">Forecast · System A schema</span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {workspace.forecasts.length === 0 ? (
                  <EmptyState
                    compact
                    title="No forecast issuances linked"
                    description="Automated multi-hazard ensemble ingestion arrives in Stage 2 (RescuePredict)."
                  />
                ) : (
                  workspace.forecasts.map((f) => (
                    <div key={f.id} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#75818D]">
                        <span className="font-mono">
                          {f.id} · {f.modelName}
                        </span>
                        {f.isSample && <SampleMarker />}
                      </div>
                      <div className="font-medium text-[#F2F4F6]">{f.hazardMetric}</div>
                      <p className="text-[#A6B0BA] leading-relaxed">{f.summary}</p>
                      <div className="text-[11px] text-[#75818D] font-mono tabular-nums pt-0.5">
                        Valid {formatShortTime(f.validFrom, timezone)} →{' '}
                        {formatShortTime(f.validTo, timezone)} · {f.confidenceBand}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rl-surface rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0D1117]/50 flex items-center justify-between gap-2">
                <h2 className="font-display font-medium text-[#F2F4F6]">
                  Infrastructure Assets ({workspace.infrastructure.length})
                </h2>
                <span className="text-[11px] text-[#75818D]">System B schema</span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {workspace.infrastructure.length === 0 ? (
                  <EmptyState
                    compact
                    title="No infrastructure assets mapped"
                    description="Assets associated with this event will appear here and on the geospatial command map."
                  />
                ) : (
                  workspace.infrastructure.map((inf) => (
                    <div key={inf.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#F2F4F6]">{inf.name}</span>
                        <InfraStatusLabel status={inf.operationalStatus} />
                      </div>
                      <div className="text-[11px] text-[#75818D] capitalize">
                        {inf.assetType.replace('_', ' ')} · {inf.location.name}
                      </div>
                      {inf.dependencyNotes && (
                        <p className="text-[#A6B0BA] text-[11px] pt-0.5 leading-relaxed">
                          {inf.dependencyNotes}
                        </p>
                      )}
                      {inf.capacityNote && (
                        <div className="text-[11px] text-[#75818D]">{inf.capacityNote}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {wsTab === 'gaps' && (
          <div className="p-5 lg:p-7 max-w-[1600px] w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <div className="rl-surface rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0D1117]/50 flex items-center justify-between">
                <h2 className="font-display font-medium text-[#F2F4F6]">
                  Critical Information Gaps ({workspace.assessments.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onCreateGapForEvent(ev.id)}
                  className="text-[11.5px] text-[#78A9E8] hover:underline font-medium"
                >
                  + Add gap
                </button>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {workspace.assessments.length === 0 ? (
                  <EmptyState
                    compact
                    title="No critical unknowns logged"
                    description="Record missing facts needed before operational decisions."
                  />
                ) : (
                  workspace.assessments.map((a) => (
                    <div key={a.id} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <SeverityLabel severity={a.priority} />
                          <span className="text-[#75818D]">·</span>
                          <span className="text-[#75818D] capitalize">
                            {a.assessmentType.replace('_', ' ')}
                          </span>
                        </div>
                        <span
                          className={`capitalize ${
                            a.status === 'resolved' ? 'text-[#65C58A]' : 'text-[#F2A65A]'
                          }`}
                        >
                          {a.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="font-medium text-[#F2F4F6]">{a.title}</div>
                      <p className="text-[#A6B0BA] leading-relaxed">{a.summary}</p>
                      <div className="flex items-center justify-between text-[11px] text-[#75818D] pt-1">
                        <span>Owner: {a.ownerName}</span>
                        {a.status !== 'resolved' ? (
                          <button
                            type="button"
                            onClick={() => void handleGapStatus(a.id, 'resolved')}
                            className="inline-flex items-center gap-1 text-[#65C58A] hover:underline"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Resolve</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleGapStatus(a.id, 'open')}
                            className="text-[#A6B0BA] hover:text-[#F2F4F6]"
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rl-surface rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0D1117]/50 flex items-center justify-between">
                <h2 className="font-display font-medium text-[#F2F4F6]">
                  Coordination Tasks ({workspace.tasks.length})
                </h2>
                <span className="text-[11px] text-[#75818D]">Full task engine in Stage 3</span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {workspace.tasks.length === 0 ? (
                  <EmptyState
                    compact
                    title="No coordination tasks associated yet"
                    description="Tasks linked to this event appear here as preparedness workflows expand."
                  />
                ) : (
                  workspace.tasks.map((t) => (
                    <div key={t.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <SeverityLabel severity={t.priority} />
                        <span className="text-[#A6B0BA] capitalize">
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="font-medium text-[#F2F4F6]">{t.title}</div>
                      {t.description && <p className="text-[#A6B0BA]">{t.description}</p>}
                      <div className="text-[11px] text-[#75818D] pt-1">
                        Assigned: {t.assigneeName}
                        {t.dueAt ? ` · Due ${formatShortTime(t.dueAt, timezone)}` : ''}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {wsTab === 'audit' && (
          <div className="p-5 lg:p-7 max-w-[1600px] w-full mx-auto space-y-5 text-xs">
            <div className="rl-surface rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0D1117]/50">
                <h2 className="font-display font-medium text-[#F2F4F6]">
                  Human Decisions ({workspace.decisions.length})
                </h2>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {workspace.decisions.length === 0 ? (
                  <EmptyState
                    compact
                    title="No human decision records logged yet"
                    description="Decision Delta Engine expands in Stage 3."
                  />
                ) : (
                  workspace.decisions.map((d) => (
                    <div key={d.id} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[#75818D]">
                        <span className="font-mono">
                          {d.id} · {d.status}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatTimestamp(d.decidedAt, timezone)}
                        </span>
                      </div>
                      <div className="font-medium text-[#F2F4F6]">{d.title}</div>
                      <p className="text-[#A6B0BA] leading-relaxed">{d.decisionSummary}</p>
                      <div className="text-[11px] text-[#75818D]">
                        Rationale: {d.rationale} · By {d.decisionMaker}
                      </div>
                      {d.linkedEvidenceIds.length > 0 && (
                        <div className="text-[11px] font-mono text-[#78A9E8] pt-0.5">
                          Linked evidence: {d.linkedEvidenceIds.join(', ')}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rl-surface rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.07] bg-[#0D1117]/50">
                <h2 className="font-display font-medium text-[#F2F4F6]">
                  Event Audit Trail ({workspace.audit.length})
                </h2>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {workspace.audit.map((a) => (
                  <div
                    key={a.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#1B232C]/45 transition-colors"
                  >
                    <div>
                      <div className="text-[#F2F4F6]">{a.summary}</div>
                      <div className="text-[11px] text-[#75818D] mt-0.5">
                        <span className="font-mono text-[#A6B0BA]">{a.id}</span> · {a.actorName} (
                        {a.actorRole}) · <span className="font-mono">{a.action}</span>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-[#75818D] whitespace-nowrap">
                      {formatTimestamp(a.createdAt, timezone)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Events Registry List ──────────────────────────────────────────────────
  const filtered = events.filter((ev) => {
    if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
    if (typeFilter !== 'all' && ev.disasterType !== typeFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.code.toLowerCase().includes(q) ||
        ev.location.name.toLowerCase().includes(q) ||
        ev.location.country.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const statusOptions = [
    { value: 'all' as const, label: 'All', count: events.length },
    ...EVENT_STATUSES.map((s) => ({
      value: s,
      label: EVENT_STATUS_LABELS[s],
      count: events.filter((e) => e.status === s).length,
    })),
  ];

  return (
    <div className="p-5 lg:p-7 space-y-5 max-w-[1600px] mx-auto">
      <SectionHeader
        title="Disaster Events"
        subtitle="Create, monitor, update status, and open dedicated geospatial intelligence workspaces for each hazard event."
        action={
          <button
            type="button"
            onClick={onCreateEvent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Event</span>
          </button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#75818D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by event name, code, location..."
            className="rl-input w-full pl-8 pr-3 py-1.5 text-xs"
          />
        </div>

        <SegmentedTabs
          compact
          value={statusFilter}
          onChange={setStatusFilter}
          options={statusOptions}
        />

        <select
          aria-label="Filter by disaster type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rl-input px-3 py-1.5 text-xs"
        >
          <option value="all">All hazard types</option>
          {DISASTER_TYPES.map((t) => (
            <option key={t} value={t}>
              {DISASTER_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      {/* Registry table */}
      <div className="rl-surface rounded-xl overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState
            title="No disaster events match the active filters"
            description="Adjust search or status filters above, or register a new hazard event."
            action={
              <button
                type="button"
                onClick={onCreateEvent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#F2F4F6] hover:bg-white text-[#0D1117] rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create disaster event</span>
              </button>
            }
          />
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] text-[#75818D] bg-[#141A21]">
                <th className="py-2.5 px-4 font-medium">Event code</th>
                <th className="py-2.5 px-4 font-medium">Name & hazard</th>
                <th className="py-2.5 px-4 font-medium">Location</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Severity</th>
                <th className="py-2.5 px-4 font-medium text-right">Reports</th>
                <th className="py-2.5 px-4 font-medium w-36">Verification</th>
                <th className="py-2.5 px-4 font-medium text-right">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((ev) => {
                const verified = ev.stats?.verifiedCount ?? 0;
                const pending = ev.stats?.pendingCount ?? 0;
                const disputed = ev.stats?.disputedCount ?? 0;
                const totalEvd = ev.stats?.evidenceCount ?? 0;
                return (
                  <tr
                    key={ev.id}
                    onClick={() => onSelectEvent(ev.id)}
                    className="hover:bg-[#1B232C]/70 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-[11px] text-[#78A9E8] whitespace-nowrap">
                      {ev.code}
                    </td>
                    <td className="py-3 px-4 max-w-sm">
                      <div className="font-medium text-[#F2F4F6] truncate">{ev.name}</div>
                      <div className="text-[11px] text-[#75818D] flex items-center gap-1.5 mt-0.5">
                        <span>{DISASTER_TYPE_LABELS[ev.disasterType]}</span>
                        {ev.isSample && (
                          <>
                            <span aria-hidden="true">·</span>
                            <SampleMarker />
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="text-[#F2F4F6]">
                        {ev.location.name}, {ev.location.country}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#75818D]">
                        {formatCoords(ev.location.latitude, ev.location.longitude)}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <EventStatusLabel status={ev.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <SeverityLabel severity={ev.severity} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#A6B0BA]">
                      {ev.stats?.reportCount ?? 0}
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-1.5 min-w-[104px]">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="text-[#65C58A]">{verified}</span>
                          <span className="text-[#75818D]">/ {totalEvd}</span>
                        </div>
                        <VerificationMicroBar
                          verified={verified}
                          pending={pending}
                          disputed={disputed}
                          total={totalEvd}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[11px] text-[#75818D] whitespace-nowrap">
                      {formatShortTime(ev.startedAt, timezone)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
