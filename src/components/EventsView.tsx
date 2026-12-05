import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FilePlus2,
  Loader2,
  Plus,
  RefreshCw,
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

interface EventsViewProps {
  events: DisasterEvent[];
  activeEventId: string | null;
  includeSample: boolean;
  basemapMode: 'dark_tiles' | 'vector_only';
  timezone: string;
  onSelectEvent: (eventId: string | null) => void;
  onCreateEvent: () => void;
  onSubmitReportForEvent: (eventId: string) => void;
  onLogEvidenceForEvent: (eventId: string, reportId?: string) => void;
  onCreateGapForEvent: (eventId: string) => void;
  onOpenEvidenceRecord: (evidenceId: string) => void;
  onOpenReportRecord: (reportId: string) => void;
  onDataChanged: () => void;
}

type WorkspaceTab = 'overview' | 'reports' | 'evidence' | 'context' | 'gaps' | 'audit';

export function EventsView({
  events,
  activeEventId,
  basemapMode,
  timezone,
  onSelectEvent,
  onCreateEvent,
  onSubmitReportForEvent,
  onLogEvidenceForEvent,
  onCreateGapForEvent,
  onOpenEvidenceRecord,
  onOpenReportRecord,
  onDataChanged,
}: EventsViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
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
        <div className="p-6 space-y-4">
          <div className="h-16 bg-[#0d1522] border border-slate-800 rounded-md animate-pulse" />
          <div className="h-96 bg-[#0d1522] border border-slate-800 rounded-md animate-pulse" />
        </div>
      );
    }

    if (wsError || !workspace) {
      return (
        <div className="p-6">
          <button
            type="button"
            onClick={() => onSelectEvent(null)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-100 mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to all events</span>
          </button>
          <div className="p-6 bg-[#0d1522] border border-rose-900/70 rounded-md max-w-lg text-xs">
            <div className="text-rose-300 font-semibold">Unable to open event workspace</div>
            <p className="text-slate-300 mt-1">{wsError || 'Event record not found.'}</p>
            <button
              type="button"
              onClick={() => void loadWorkspace(activeEventId)}
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 text-slate-100 rounded"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      );
    }

    const ev = workspace.event;

    return (
      <div className="flex flex-col min-w-0">
        {/* Event Header */}
        <div className="px-4 lg:px-6 py-4 bg-[#0b121e] border-b border-slate-800/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectEvent(null)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-100 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All disaster events</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSubmitReportForEvent(ev.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#162236] hover:bg-[#1f304a] text-slate-100 border border-slate-700/80 rounded-md transition-colors whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Submit report</span>
              </button>
              <button
                type="button"
                onClick={() => onLogEvidenceForEvent(ev.id, workspace.reports[0]?.id)}
                disabled={workspace.reports.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#162236] hover:bg-[#1f304a] disabled:opacity-45 text-slate-100 border border-slate-700/80 rounded-md transition-colors whitespace-nowrap"
              >
                <ShieldPlus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Log evidence</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateGapForEvent(ev.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#162236] hover:bg-[#1f304a] text-slate-100 border border-slate-700/80 rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>Log info gap</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                <span className="font-mono text-slate-200">{ev.code}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-500">{ev.id}</span>
                <span aria-hidden="true">·</span>
                <span>{DISASTER_TYPE_LABELS[ev.disasterType]}</span>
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
              <h1 className="font-display text-xl font-semibold text-slate-50 mt-1 text-balance">
                {ev.name}
              </h1>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                {ev.description}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-400">
                <span>
                  Location: {ev.location.name}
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
              className="bg-[#080d16] border border-slate-800 rounded-md p-3 space-y-2 text-xs shrink-0 lg:w-80"
            >
              <div className="text-[11px] font-medium text-slate-400">Update event status</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Event status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as EventStatus)}
                  className="bg-[#0d1522] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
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
                  className="bg-[#0d1522] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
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
                  className="flex-1 min-w-0 bg-[#0d1522] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-100"
                />
                <button
                  type="submit"
                  disabled={
                    updatingStatus ||
                    (nextStatus === ev.status && nextSeverity === ev.severity)
                  }
                  className="px-3 py-1 bg-sky-400 hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold rounded text-[11px] whitespace-nowrap transition-colors"
                >
                  {updatingStatus ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Save'}
                </button>
              </div>
              {updateMsg && <div className="text-[11px] text-emerald-400">{updateMsg}</div>}
              {updateErr && <div className="text-[11px] text-rose-400">{updateErr}</div>}
            </form>
          </div>

          {/* Event workspace tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pt-1 border-t border-slate-800/70">
            {(
              [
                ['overview', 'Map & Timeline'],
                ['reports', `Reports (${workspace.reports.length})`],
                ['evidence', `Evidence (${workspace.evidence.length})`],
                ['context', `Forecasts & Infra (${workspace.forecasts.length + workspace.infrastructure.length})`],
                ['gaps', `Gaps & Tasks (${workspace.assessments.length + workspace.tasks.length})`],
                ['audit', `Decisions & Audit (${workspace.audit.length})`],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setWsTab(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  wsTab === tab
                    ? 'bg-[#162236] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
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
              heightClass="h-[420px]"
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
          <div className="p-4 lg:p-6">
            {workspace.reports.length === 0 ? (
              <div className="p-10 bg-[#0d1522] border border-slate-800 rounded-md text-center text-xs text-slate-400 space-y-3">
                <p>No reports have been ingested for {ev.code} yet.</p>
                <button
                  type="button"
                  onClick={() => onSubmitReportForEvent(ev.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-400 text-slate-950 font-semibold rounded-md"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Submit first report</span>
                </button>
              </div>
            ) : (
              <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400 bg-[#0b121e]">
                      <th className="py-2.5 px-4 font-medium">ID</th>
                      <th className="py-2.5 px-4 font-medium">Report title</th>
                      <th className="py-2.5 px-4 font-medium">Source</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium">Evidence</th>
                      <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {workspace.reports.map((rpt) => (
                      <tr
                        key={rpt.id}
                        onClick={() => onOpenReportRecord(rpt.id)}
                        className="hover:bg-[#111b2c] cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {rpt.id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-100">{rpt.title}</div>
                          <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {rpt.rawContent}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                          {rpt.source.name}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <ReportStatusLabel status={rpt.status} />
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-400">
                          {rpt.evidenceCount ?? 0}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-400 text-right whitespace-nowrap">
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
          <div className="p-4 lg:p-6">
            {workspace.evidence.length === 0 ? (
              <div className="p-10 bg-[#0d1522] border border-slate-800 rounded-md text-center text-xs text-slate-400 space-y-3">
                <p>No evidence records linked to {ev.code} yet.</p>
                {workspace.reports.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onLogEvidenceForEvent(ev.id, workspace.reports[0].id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-400 text-slate-950 font-semibold rounded-md"
                  >
                    <ShieldPlus className="w-3.5 h-3.5" />
                    <span>Log evidence from report</span>
                  </button>
                ) : (
                  <p className="text-slate-500">Submit a report first to preserve source provenance.</p>
                )}
              </div>
            ) : (
              <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400 bg-[#0b121e]">
                      <th className="py-2.5 px-4 font-medium">ID</th>
                      <th className="py-2.5 px-4 font-medium">Evidence</th>
                      <th className="py-2.5 px-4 font-medium">Source report</th>
                      <th className="py-2.5 px-4 font-medium">Verification</th>
                      <th className="py-2.5 px-4 font-medium text-right">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {workspace.evidence.map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => onOpenEvidenceRecord(rec.id)}
                        className="hover:bg-[#111b2c] cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {rec.id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-100">{rec.title}</div>
                          <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            {rec.statusRationale}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {rec.reportId}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <VerificationLabel status={rec.verificationStatus} />
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-400 text-right whitespace-nowrap">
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
          <div className="p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#0b121e] flex items-center justify-between">
                <h2 className="font-semibold text-slate-200">
                  Forecast Records ({workspace.forecasts.length})
                </h2>
                <span className="text-[11px] text-slate-500">System A schema active</span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {workspace.forecasts.length === 0 ? (
                  <div className="p-6 text-slate-400">
                    No forecast issuances linked. Automated multi-hazard ensemble ingestion arrives in Stage 2 (RescuePredict).
                  </div>
                ) : (
                  workspace.forecasts.map((f) => (
                    <div key={f.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span className="font-mono">{f.id} · {f.modelName}</span>
                        {f.isSample && <SampleMarker />}
                      </div>
                      <div className="font-medium text-slate-100">{f.hazardMetric}</div>
                      <p className="text-slate-300 leading-relaxed">{f.summary}</p>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums pt-1">
                        Valid {formatShortTime(f.validFrom, timezone)} → {formatShortTime(f.validTo, timezone)} · {f.confidenceBand}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#0b121e] flex items-center justify-between">
                <h2 className="font-semibold text-slate-200">
                  Infrastructure Assets ({workspace.infrastructure.length})
                </h2>
                <span className="text-[11px] text-slate-500">System B schema active</span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {workspace.infrastructure.length === 0 ? (
                  <div className="p-6 text-slate-400">
                    No infrastructure assets mapped to this event yet.
                  </div>
                ) : (
                  workspace.infrastructure.map((inf) => (
                    <div key={inf.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-100">{inf.name}</span>
                        <InfraStatusLabel status={inf.operationalStatus} />
                      </div>
                      <div className="text-[11px] text-slate-400 capitalize">
                        {inf.assetType.replace('_', ' ')} · {inf.location.name}
                      </div>
                      {inf.dependencyNotes && (
                        <p className="text-slate-300 text-[11px] pt-0.5">{inf.dependencyNotes}</p>
                      )}
                      {inf.capacityNote && (
                        <div className="text-[11px] text-slate-500">{inf.capacityNote}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {wsTab === 'gaps' && (
          <div className="p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#0b121e] flex items-center justify-between">
                <h2 className="font-semibold text-slate-200">
                  Critical Information Gaps & Assessments ({workspace.assessments.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onCreateGapForEvent(ev.id)}
                  className="text-sky-400 hover:text-sky-300 font-medium"
                >
                  + Add gap
                </button>
              </div>
              <div className="divide-y divide-slate-800/70">
                {workspace.assessments.length === 0 ? (
                  <div className="p-6 text-slate-400">No critical unknowns logged for this event.</div>
                ) : (
                  workspace.assessments.map((a) => (
                    <div key={a.id} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <SeverityLabel severity={a.priority} />
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400 capitalize">{a.assessmentType.replace('_', ' ')}</span>
                        </div>
                        <span className={a.status === 'resolved' ? 'text-emerald-400' : 'text-amber-400'}>
                          {a.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="font-medium text-slate-100">{a.title}</div>
                      <p className="text-slate-300 leading-relaxed">{a.summary}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span>Owner: {a.ownerName}</span>
                        {a.status !== 'resolved' ? (
                          <button
                            type="button"
                            onClick={() => void handleGapStatus(a.id, 'resolved')}
                            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Resolve</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleGapStatus(a.id, 'open')}
                            className="text-slate-400 hover:text-slate-200"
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

            <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#0b121e] flex items-center justify-between">
                <h2 className="font-semibold text-slate-200">
                  Coordination Tasks ({workspace.tasks.length})
                </h2>
                <span className="text-[11px] text-slate-500">Full task engine in Stage 3</span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {workspace.tasks.length === 0 ? (
                  <div className="p-6 text-slate-400">No coordination tasks associated yet.</div>
                ) : (
                  workspace.tasks.map((t) => (
                    <div key={t.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <SeverityLabel severity={t.priority} />
                        <span className="text-slate-400 capitalize">{t.status.replace('_', ' ')}</span>
                      </div>
                      <div className="font-medium text-slate-100">{t.title}</div>
                      {t.description && <p className="text-slate-400">{t.description}</p>}
                      <div className="text-[11px] text-slate-500 pt-1">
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
          <div className="p-4 lg:p-6 space-y-6 text-xs">
            <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#0b121e]">
                <h2 className="font-semibold text-slate-200">
                  Human Decisions ({workspace.decisions.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-800/70">
                {workspace.decisions.length === 0 ? (
                  <div className="p-5 text-slate-400">
                    No human decision records logged for this event yet. Decision Delta Engine expands in Stage 3.
                  </div>
                ) : (
                  workspace.decisions.map((d) => (
                    <div key={d.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span className="font-mono">{d.id} · {d.status}</span>
                        <span className="font-mono tabular-nums">{formatTimestamp(d.decidedAt, timezone)}</span>
                      </div>
                      <div className="font-semibold text-slate-100">{d.title}</div>
                      <p className="text-slate-300">{d.decisionSummary}</p>
                      <div className="text-[11px] text-slate-400">
                        Rationale: {d.rationale} · By {d.decisionMaker}
                      </div>
                      {d.linkedEvidenceIds.length > 0 && (
                        <div className="text-[11px] font-mono text-sky-400 pt-1">
                          Linked evidence: {d.linkedEvidenceIds.join(', ')}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border border-slate-800 rounded-md bg-[#0d1522] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 bg-[#0b121e]">
                <h2 className="font-semibold text-slate-200">
                  Event Audit Trail ({workspace.audit.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-800/70">
                {workspace.audit.map((a) => (
                  <div key={a.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-slate-100">{a.summary}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono">{a.id}</span> · {a.actorName} ({a.actorRole}) · {a.action}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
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

  return (
    <div className="p-4 lg:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-100">Disaster Events</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Create, monitor, update status, and open dedicated intelligence workspaces for each hazard event.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateEvent}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-md transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Event</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by event name, code, or location..."
          className="bg-[#0d1522] border border-slate-800 rounded-md px-3 py-1.5 text-xs text-slate-100 w-full sm:w-64 focus:border-sky-400 focus:outline-none"
        />

        <div className="flex items-center gap-0.5 bg-[#0d1522] p-0.5 rounded-md border border-slate-800 overflow-x-auto">
          {(['all', 'active', 'watch', 'monitoring', 'contained', 'recovery', 'archived'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === s
                  ? 'bg-[#162236] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {s === 'all' ? 'All statuses' : EVENT_STATUS_LABELS[s]}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by disaster type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="bg-[#0d1522] border border-slate-800 rounded-md px-3 py-1.5 text-xs text-slate-200"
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
      <div className="border border-slate-800/90 rounded-md bg-[#0d1522] overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 space-y-3">
            <p>No disaster events match the active filters.</p>
            <button
              type="button"
              onClick={onCreateEvent}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sky-400 text-slate-950 font-semibold rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create disaster event</span>
            </button>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400 bg-[#0b121e]">
                <th className="py-2.5 px-4 font-medium">Event code</th>
                <th className="py-2.5 px-4 font-medium">Name & hazard</th>
                <th className="py-2.5 px-4 font-medium">Location</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Severity</th>
                <th className="py-2.5 px-4 font-medium text-right">Reports</th>
                <th className="py-2.5 px-4 font-medium text-right">Evidence</th>
                <th className="py-2.5 px-4 font-medium text-right">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/75">
              {filtered.map((ev) => (
                <tr
                  key={ev.id}
                  onClick={() => onSelectEvent(ev.id)}
                  className="hover:bg-[#111b2c] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 font-mono text-[11px] text-sky-300 whitespace-nowrap">
                    {ev.code}
                  </td>
                  <td className="py-3 px-4 max-w-sm">
                    <div className="font-semibold text-slate-100 truncate">{ev.name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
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
                    <div className="text-slate-200">
                      {ev.location.name}, {ev.location.country}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatCoords(ev.location.latitude, ev.location.longitude)}
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <EventStatusLabel status={ev.status} />
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <SeverityLabel severity={ev.severity} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                    {ev.stats?.reportCount ?? 0}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="text-emerald-400">{ev.stats?.verifiedCount ?? 0}</span>
                    <span className="text-slate-600"> / </span>
                    <span className="text-slate-300">{ev.stats?.evidenceCount ?? 0}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                    {formatShortTime(ev.startedAt, timezone)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
