import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  ShieldPlus,
  X,
} from 'lucide-react';
import {
  EVIDENCE_TYPES,
  EVIDENCE_TYPE_LABELS,
  INGESTION_CHANNEL_LABELS,
  RELIABILITY_TIERS,
  RELIABILITY_TIER_LABELS,
  REPORT_STATUSES,
  REPORT_STATUS_LABELS,
  SOURCE_TYPES,
  SOURCE_TYPE_LABELS,
  type DisasterEvent,
  type EvidenceType,
  type ReliabilityTier,
  type ReportRecord,
  type ReportStatus,
  type SourceRecord,
  type SourceType,
} from '../../shared/types.ts';
import { api, ClientApiError, type ArchitectureResponse } from '../lib/api.ts';
import {
  formatCoords,
  formatShortTime,
  formatTimestamp,
  getSafeExternalUrl,
  toDatetimeLocalValue,
  truncateHash,
} from '../lib/format.ts';
import { CoordinatePickerMap } from './GeoIntelligenceMap.tsx';
import { ReportStatusLabel, SampleMarker } from './StatusIndicators.tsx';

interface ReportsViewProps {
  events: DisasterEvent[];
  reports: ReportRecord[];
  sources: SourceRecord[];
  selectedReportId: string | null;
  initialSubTab?: 'registry' | 'submit' | 'pipelines';
  defaultEventId?: string;
  basemapMode: 'dark_tiles' | 'vector_only';
  timezone: string;
  onSelectReport: (reportId: string | null) => void;
  onPromoteToEvidence: (report: ReportRecord) => void;
  onOpenEvent: (eventId: string) => void;
  onReportCreated: (report: ReportRecord, createdEvidenceId?: string) => void;
  onDataChanged: () => void;
}

export function ReportsView({
  events,
  reports,
  sources,
  selectedReportId,
  initialSubTab = 'registry',
  defaultEventId,
  basemapMode,
  timezone,
  onSelectReport,
  onPromoteToEvidence,
  onOpenEvent,
  onReportCreated,
  onDataChanged,
}: ReportsViewProps) {
  const [subTab, setSubTab] = useState<'registry' | 'submit' | 'pipelines'>(initialSubTab);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [adapters, setAdapters] = useState<ArchitectureResponse['ingestionAdapters']>([]);

  // Sync subTab when user clicks "Submit report" shortcut from another view
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (subTab === 'pipelines' && adapters.length === 0) {
      api.getIngestionAdapters().then((r) => setAdapters(r.adapters)).catch(() => {});
    }
  }, [subTab, adapters.length]);

  // Manual ingestion form state
  const [eventId, setEventId] = useState(defaultEventId || events[0]?.id || '');
  const [title, setTitle] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [sourceMode, setSourceMode] = useState<'existing' | 'new'>(
    sources.length > 0 ? 'existing' : 'new'
  );
  const [sourceId, setSourceId] = useState(sources[0]?.id || '');
  const [newSrcName, setNewSrcName] = useState('');
  const [newSrcType, setNewSrcType] = useState<SourceType>('field_team');
  const [newSrcOrg, setNewSrcOrg] = useState('');
  const [newSrcContact, setNewSrcContact] = useState('');
  const [newSrcTier, setNewSrcTier] = useState<ReliabilityTier>('unknown');

  const [observationAt, setObservationAt] = useState(() => toDatetimeLocalValue());
  const [publishedAt, setPublishedAt] = useState('');
  const [externalRef, setExternalRef] = useState('');

  const [locName, setLocName] = useState('');
  const [locRegion, setLocRegion] = useState('');
  const [locCountry, setLocCountry] = useState('');
  const [latitude, setLatitude] = useState('20.3166');
  const [longitude, setLongitude] = useState('86.6114');

  const [createEvidenceRecord, setCreateEvidenceRecord] = useState(true);
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('observation');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Inherit default location when user chooses an event
  useEffect(() => {
    if (defaultEventId) setEventId(defaultEventId);
  }, [defaultEventId]);

  const effectiveEventId = eventId || events[0]?.id || '';

  const copyEventLocation = (targetId: string) => {
    const ev = events.find((e) => e.id === targetId);
    if (!ev) return;
    setLocName(ev.location.name);
    setLocRegion(ev.location.region);
    setLocCountry(ev.location.country);
    setLatitude(String(ev.location.latitude));
    setLongitude(String(ev.location.longitude));
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!effectiveEventId) {
      setFormError('Create or select a disaster event before submitting a report.');
      return;
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      setFormError('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      setFormError('Longitude must be between -180 and 180.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        eventId: effectiveEventId,
        title: title.trim(),
        rawContent,
        observationAt: new Date(`${observationAt}:00Z`).toISOString(),
        publishedAt: publishedAt ? new Date(`${publishedAt}:00Z`).toISOString() : null,
        ingestionChannel: 'manual_entry',
        externalRef: externalRef.trim(),
        location: {
          name: locName.trim(),
          region: locRegion.trim(),
          country: locCountry.trim(),
          latitude: latNum,
          longitude: lngNum,
        },
        createEvidenceRecord,
        evidenceType,
        isSample: false,
      };

      if (sourceMode === 'existing' && sourceId) {
        payload.sourceId = sourceId;
      } else {
        payload.newSource = {
          name: newSrcName.trim(),
          sourceType: newSrcType,
          organization: newSrcOrg.trim(),
          contactOrUrl: newSrcContact.trim(),
          reliabilityTier: newSrcTier,
        };
      }

      const res = await api.createReport(payload);
      setTitle('');
      setRawContent('');
      setExternalRef('');
      setNewSrcName('');
      setNewSrcOrg('');
      setNewSrcContact('');
      setFormSuccess(
        res.evidence
          ? `Report ${res.report.id} preserved with SHA-256 hash and linked to unreviewed evidence ${res.evidence.id}.`
          : `Report ${res.report.id} preserved with SHA-256 content integrity fingerprint.`
      );
      onReportCreated(res.report, res.evidence?.id);
      setSubTab('registry');
      onSelectReport(res.report.id);
    } catch (err) {
      setFormError(err instanceof ClientApiError ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (reportId: string, nextStatus: ReportStatus) => {
    setUpdatingStatus(true);
    try {
      await api.updateReportStatus(reportId, nextStatus);
      onDataChanged();
    } finally {
      setUpdatingStatus(false);
    }
  };

  const filteredReports = reports.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (eventFilter !== 'all' && r.eventId !== eventFilter) return false;
    return true;
  });

  const activeReport = reports.find((r) => r.id === selectedReportId) ?? null;

  return (
    <div className="p-4 lg:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-100">
            Report & Information Ingestion
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Every ingested report preserves its original author text intact with a SHA-256 integrity hash and source attribution.
          </p>
        </div>

        <div className="flex items-center gap-0.5 bg-[#0d1522] p-0.5 rounded-md border border-slate-800">
          {(
            [
              ['registry', `Submitted Reports (${reports.length})`],
              ['submit', 'Submit Manual Report'],
              ['pipelines', 'Ingestion Adapters'],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSubTab(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                subTab === tab
                  ? 'bg-[#162236] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {formSuccess && (
        <div className="px-4 py-2.5 bg-emerald-950/40 border border-emerald-800/70 rounded-md flex items-center justify-between gap-3 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{formSuccess}</span>
          </span>
          <button
            type="button"
            onClick={() => setFormSuccess(null)}
            className="text-emerald-300 hover:text-white"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-view 1: Submitted Reports Registry + Inspector */}
      {subTab === 'registry' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              aria-label="Filter reports by event"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="bg-[#0d1522] border border-slate-800 rounded-md px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All events</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.code} — {ev.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-0.5 bg-[#0d1522] p-0.5 rounded-md border border-slate-800 overflow-x-auto">
              {(['all', ...REPORT_STATUSES] as const).map((s) => (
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
                  {s === 'all' ? 'All statuses' : REPORT_STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div
              className={`${
                activeReport ? 'xl:col-span-7' : 'xl:col-span-12'
              } border border-slate-800/90 rounded-md bg-[#0d1522] overflow-x-auto`}
            >
              {filteredReports.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400 space-y-3">
                  <p>No ingested reports match the current filter.</p>
                  <button
                    type="button"
                    onClick={() => setSubTab('submit')}
                    className="px-3.5 py-2 bg-sky-400 text-slate-950 font-semibold rounded-md"
                  >
                    Submit first report
                  </button>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400 bg-[#0b121e]">
                      <th className="py-2.5 px-4 font-medium">ID</th>
                      <th className="py-2.5 px-4 font-medium">Report title</th>
                      <th className="py-2.5 px-4 font-medium">Source</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/75">
                    {filteredReports.map((rpt) => {
                      const isSel = activeReport?.id === rpt.id;
                      return (
                        <tr
                          key={rpt.id}
                          onClick={() => onSelectReport(rpt.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#162236]' : 'hover:bg-[#111b2c]'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                            {rpt.id}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-medium text-slate-100 truncate">{rpt.title}</div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono">{rpt.eventCode}</span>
                              <span aria-hidden="true">·</span>
                              <span>{rpt.location.name}</span>
                              {rpt.isSample && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <SampleMarker />
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-300 max-w-[180px] truncate">
                            {rpt.source.name}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <ReportStatusLabel status={rpt.status} />
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-400 text-right whitespace-nowrap">
                            {formatShortTime(rpt.observationAt, timezone)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {activeReport && (
              <aside className="xl:col-span-5 border border-slate-800 rounded-md bg-[#0d1522] p-5 space-y-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                      <span>{activeReport.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">
                        {INGESTION_CHANNEL_LABELS[activeReport.ingestionChannel]}
                      </span>
                      {activeReport.isSample && (
                        <>
                          <span aria-hidden="true">·</span>
                          <SampleMarker />
                        </>
                      )}
                    </div>
                    <h2 className="text-sm font-semibold text-slate-100 mt-1 leading-snug">
                      {activeReport.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectReport(null)}
                    aria-label="Close report inspector"
                    className="p-1 text-slate-400 hover:text-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Immutable original content panel */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                      <Lock className="w-3 h-3 text-sky-400" />
                      Original report content (immutable)
                    </span>
                    <span className="font-mono text-slate-500" title={activeReport.contentHash}>
                      SHA-256 {truncateHash(activeReport.contentHash)}
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap break-words font-sans text-xs text-slate-200 bg-[#080d16] border border-slate-800 rounded-md p-3.5 leading-relaxed max-h-60 overflow-y-auto">
                    {activeReport.rawContent}
                  </pre>
                </div>

                {/* Structured provenance metadata */}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-2 border-t border-slate-800/80 text-[11px]">
                  <div>
                    <dt className="text-slate-500">Source</dt>
                    <dd className="text-slate-200 font-medium mt-0.5">{activeReport.source.name}</dd>
                    <dd className="text-slate-400">
                      {SOURCE_TYPE_LABELS[activeReport.source.sourceType]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Reliability tier</dt>
                    <dd className="text-slate-200 mt-0.5">
                      {RELIABILITY_TIER_LABELS[activeReport.source.reliabilityTier]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Observed timestamp</dt>
                    <dd className="font-mono tabular-nums text-slate-200 mt-0.5">
                      {formatTimestamp(activeReport.observationAt, timezone)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Ingested timestamp</dt>
                    <dd className="font-mono tabular-nums text-slate-200 mt-0.5">
                      {formatTimestamp(activeReport.ingestedAt, timezone)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Location</dt>
                    <dd className="text-slate-200 mt-0.5">
                      {activeReport.location.name}, {activeReport.location.country}
                    </dd>
                    <dd className="font-mono tabular-nums text-slate-400">
                      {formatCoords(activeReport.location.latitude, activeReport.location.longitude)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Associated event</dt>
                    <dd className="mt-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenEvent(activeReport.eventId)}
                        className="text-sky-400 hover:text-sky-300 font-mono"
                      >
                        {activeReport.eventCode}
                      </button>
                    </dd>
                    {activeReport.externalRef && (
                      <dd className="text-slate-400 font-mono truncate">
                        Ref: {activeReport.externalRef}
                      </dd>
                    )}
                  </div>
                </dl>

                {getSafeExternalUrl(activeReport.source.contactOrUrl) && (
                  <a
                    href={getSafeExternalUrl(activeReport.source.contactOrUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[11px] text-sky-400 hover:text-sky-300"
                  >
                    <span>Open source reference URL</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                {/* Workflow status + Promote to Evidence */}
                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="rpt-status-select" className="text-[11px] text-slate-400">
                      Workflow status
                    </label>
                    <select
                      id="rpt-status-select"
                      disabled={updatingStatus}
                      value={activeReport.status}
                      onChange={(e) =>
                        void handleStatusChange(activeReport.id, e.target.value as ReportStatus)
                      }
                      className="bg-[#080d16] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      {REPORT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {REPORT_STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPromoteToEvidence(activeReport)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-md transition-colors"
                  >
                    <ShieldPlus className="w-3.5 h-3.5" />
                    <span>
                      Promote to Evidence Ledger ({activeReport.evidenceCount ?? 0} linked)
                    </span>
                  </button>
                </div>
              </aside>
            )}
          </div>
        </div>
      )}

      {/* Sub-view 2: Manual Report Submission Form */}
      {subTab === 'submit' && (
        <form
          onSubmit={handleSubmitReport}
          className="max-w-3xl border border-slate-800 rounded-md bg-[#0d1522] p-6 space-y-5 text-xs"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Submit Manual Report</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Once ingested, the original report text is hashed (SHA-256) and locked against modification.
            </p>
          </div>

          {formError && (
            <div className="p-3 bg-rose-950/50 border border-rose-800/70 rounded text-rose-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="rpt-event" className="block text-slate-300 font-medium mb-1">
                Associated disaster event *
              </label>
              <div className="flex gap-2">
                <select
                  id="rpt-event"
                  required
                  value={effectiveEventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="flex-1 bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} — {ev.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => copyEventLocation(effectiveEventId)}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md text-[11px] whitespace-nowrap"
                >
                  Use event location
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="rpt-title" className="block text-slate-300 font-medium mb-1">
                Report title *
              </label>
              <input
                id="rpt-title"
                type="text"
                required
                minLength={3}
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Field Radio Check-In: North Causeway Water Depth"
                className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="rpt-obs" className="block text-slate-300 font-medium mb-1">
                Observation / event timestamp (UTC) *
              </label>
              <input
                id="rpt-obs"
                type="datetime-local"
                required
                value={observationAt}
                onChange={(e) => setObservationAt(e.target.value)}
                className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs font-mono text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="rpt-pub" className="block text-slate-300 font-medium mb-1">
                Publication timestamp (UTC, optional)
              </label>
              <input
                id="rpt-pub"
                type="datetime-local"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs font-mono text-slate-100"
              />
            </div>
          </div>

          {/* Source provenance */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-200">Source Provenance *</span>
              <div className="flex items-center gap-0.5 bg-[#080d16] p-0.5 rounded border border-slate-800">
                <button
                  type="button"
                  onClick={() => setSourceMode('existing')}
                  disabled={sources.length === 0}
                  className={`px-2.5 py-1 text-[11px] rounded ${
                    sourceMode === 'existing' ? 'bg-[#162236] text-slate-100' : 'text-slate-400'
                  }`}
                >
                  Existing source
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('new')}
                  className={`px-2.5 py-1 text-[11px] rounded ${
                    sourceMode === 'new' ? 'bg-[#162236] text-slate-100' : 'text-slate-400'
                  }`}
                >
                  New source
                </button>
              </div>
            </div>

            {sourceMode === 'existing' ? (
              <select
                aria-label="Select existing source"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
              >
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({SOURCE_TYPE_LABELS[s.sourceType]} · {RELIABILITY_TIER_LABELS[s.reliabilityTier]})
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newSrcName}
                  onChange={(e) => setNewSrcName(e.target.value)}
                  placeholder="Source name * (e.g. District Hydro Station 12)"
                  className="bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
                />
                <select
                  aria-label="Source type"
                  value={newSrcType}
                  onChange={(e) => setNewSrcType(e.target.value as SourceType)}
                  className="bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
                >
                  {SOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {SOURCE_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSrcOrg}
                  onChange={(e) => setNewSrcOrg(e.target.value)}
                  placeholder="Organization (optional)"
                  className="bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
                />
                <select
                  aria-label="Reliability tier"
                  value={newSrcTier}
                  onChange={(e) => setNewSrcTier(e.target.value as ReliabilityTier)}
                  className="bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
                >
                  {RELIABILITY_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {RELIABILITY_TIER_LABELS[tier]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSrcContact}
                  onChange={(e) => setNewSrcContact(e.target.value)}
                  placeholder="Source URL (https://...) or radio/contact reference"
                  className="sm:col-span-2 bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
                />
              </div>
            )}

            <input
              type="text"
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              placeholder="External bulletin / dispatch ID (optional, e.g. MET-BUL-2026-19)"
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs font-mono text-slate-100"
            />
          </div>

          {/* Location */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <span className="font-semibold text-slate-200 block">Observation Location *</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="Locality / site name *"
                className="bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
              />
              <input
                type="text"
                value={locRegion}
                onChange={(e) => setLocRegion(e.target.value)}
                placeholder="Region / district"
                className="bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
              />
              <input
                type="text"
                required
                value={locCountry}
                onChange={(e) => setLocCountry(e.target.value)}
                placeholder="Country *"
                className="bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
              />
            </div>

            <CoordinatePickerMap
              latitude={Number(latitude)}
              longitude={Number(longitude)}
              basemapMode={basemapMode}
              onChange={(lat, lng) => {
                setLatitude(String(lat));
                setLongitude(String(lng));
              }}
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rpt-lat" className="block text-[11px] text-slate-400 mb-1">
                  Latitude *
                </label>
                <input
                  id="rpt-lat"
                  type="number"
                  step="0.0001"
                  required
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="rpt-lng" className="block text-[11px] text-slate-400 mb-1">
                  Longitude *
                </label>
                <input
                  id="rpt-lng"
                  type="number"
                  step="0.0001"
                  required
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Original immutable content */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <label htmlFor="rpt-content" className="block font-semibold text-slate-200">
              Original report content (stored verbatim) *
            </label>
            <textarea
              id="rpt-content"
              required
              minLength={10}
              maxLength={20000}
              rows={6}
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              placeholder="Paste or transcribe the original message, advisory, gauge reading, or field dispatch without altering source wording..."
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2.5 text-xs text-slate-100 leading-relaxed focus:border-sky-400 focus:outline-none"
            />
          </div>

          {/* Optional immediate Evidence creation */}
          <div className="p-3.5 bg-[#080d16] border border-slate-800 rounded-md flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
              <input
                type="checkbox"
                checked={createEvidenceRecord}
                onChange={(e) => setCreateEvidenceRecord(e.target.checked)}
                className="accent-sky-400"
              />
              <span>Also create an initial <strong>Unreviewed</strong> record in the Evidence Ledger</span>
            </label>
            {createEvidenceRecord && (
              <select
                aria-label="Evidence type"
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                className="bg-[#0d1522] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-100"
              >
                {EVIDENCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {EVIDENCE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setSubTab('registry')}
              className="px-4 py-2 text-xs text-slate-300 hover:text-white bg-slate-800 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || events.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-60 rounded-md"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Ingest & Preserve Report</span>
            </button>
          </div>
        </form>
      )}

      {/* Sub-view 3: Modular Ingestion Adapters */}
      {subTab === 'pipelines' && (
        <div className="border border-slate-800 rounded-md bg-[#0d1522] divide-y divide-slate-800/80 text-xs">
          <div className="px-5 py-3.5 bg-[#0b121e] text-slate-400">
            Modular backend adapter contract: every future connector normalizes into the shared immutable <span className="font-mono text-slate-200">reports</span> schema with SHA-256 hashing and source attribution.
          </div>
          {adapters.map((adapter) => (
            <div
              key={adapter.channel}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-100">{adapter.label}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-500">{adapter.channel}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{adapter.description}</p>
                <div className="text-[11px] text-slate-500">
                  Formats: {adapter.acceptedFormats.join(', ')}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div
                  className={`text-xs font-medium ${
                    adapter.status === 'active' ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  {adapter.status === 'active' ? 'Active' : `Planned (${adapter.stageTarget})`}
                </div>
                {adapter.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => setSubTab('submit')}
                    className="mt-1.5 text-[11px] text-sky-400 hover:text-sky-300 font-medium"
                  >
                    Open manual form →
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
