import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  Search,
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
import { EmptyState, SectionHeader, SegmentedTabs } from './ui/WorkspacePrimitives.tsx';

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
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [adapters, setAdapters] = useState<ArchitectureResponse['ingestionAdapters']>([]);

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
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.rawContent.toLowerCase().includes(q) ||
        r.source.name.toLowerCase().includes(q) ||
        r.location.name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeReport = reports.find((r) => r.id === selectedReportId) ?? null;

  const statusTabOptions = [
    { value: 'all' as const, label: 'All', count: reports.length },
    ...REPORT_STATUSES.map((s) => ({
      value: s,
      label: REPORT_STATUS_LABELS[s],
      count: reports.filter((r) => r.status === s).length,
    })),
  ];

  return (
    <div className="p-5 lg:p-7 space-y-5 max-w-[1600px] mx-auto">
      <SectionHeader
        title="Report & Information Ingestion"
        subtitle="Every ingested report preserves its original author text verbatim with a SHA-256 integrity hash and source attribution."
        action={
          <SegmentedTabs
            value={subTab}
            onChange={setSubTab}
            options={[
              { value: 'registry', label: 'Submitted Reports', count: reports.length },
              { value: 'submit', label: 'Submit Manual Report' },
              { value: 'pipelines', label: 'Ingestion Adapters' },
            ]}
          />
        }
      />

      {formSuccess && (
        <div className="px-4 py-2.5 bg-[#65C58A]/10 border border-[#65C58A]/30 rounded-lg flex items-center justify-between gap-3 text-xs text-[#F2F4F6]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#65C58A] shrink-0" />
            <span>{formSuccess}</span>
          </span>
          <button
            type="button"
            onClick={() => setFormSuccess(null)}
            className="text-[#A6B0BA] hover:text-[#F2F4F6] transition-colors"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-view 1: Submitted Reports Registry + Sticky Inspector */}
      {subTab === 'registry' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#75818D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, ID, source, text..."
                className="rl-input w-full pl-8 pr-3 py-1.5 text-xs"
              />
            </div>

            <select
              aria-label="Filter reports by event"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="rl-input px-3 py-1.5 text-xs"
            >
              <option value="all">All events</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.code} — {ev.name}
                </option>
              ))}
            </select>

            <SegmentedTabs
              compact
              value={statusFilter}
              onChange={setStatusFilter}
              options={statusTabOptions}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div
              className={`${
                activeReport ? 'xl:col-span-7' : 'xl:col-span-12'
              } rl-surface rounded-xl overflow-x-auto`}
            >
              {filteredReports.length === 0 ? (
                <EmptyState
                  title="No ingested reports match the current filter"
                  description="Adjust filters above or submit a new field report with source attribution."
                  action={
                    <button
                      type="button"
                      onClick={() => setSubTab('submit')}
                      className="px-3.5 py-2 text-xs font-medium bg-[#F2F4F6] hover:bg-white text-[#0D1117] rounded-lg transition-colors"
                    >
                      Submit first report
                    </button>
                  }
                />
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[11px] text-[#75818D] bg-[#141A21]">
                      <th className="py-2.5 px-4 font-medium">ID</th>
                      <th className="py-2.5 px-4 font-medium">Report title</th>
                      <th className="py-2.5 px-4 font-medium">Source</th>
                      {!activeReport && <th className="py-2.5 px-4 font-medium text-right">Evidence</th>}
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredReports.map((rpt) => {
                      const isSel = activeReport?.id === rpt.id;
                      return (
                        <tr
                          key={rpt.id}
                          onClick={() => onSelectReport(rpt.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#222C36]/80' : 'hover:bg-[#1B232C]/70'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono text-[11px] text-[#75818D] whitespace-nowrap">
                            {rpt.id}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-medium text-[#F2F4F6] truncate">{rpt.title}</div>
                            <div className="text-[11px] text-[#75818D] flex items-center gap-1.5 mt-0.5 truncate">
                              <span className="font-mono text-[#A6B0BA]">{rpt.eventCode}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{rpt.location.name}</span>
                              {rpt.isSample && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <SampleMarker />
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#A6B0BA] max-w-[180px] truncate">
                            {rpt.source.name}
                          </td>
                          {!activeReport && (
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#A6B0BA]">
                              {rpt.evidenceCount ?? 0}
                            </td>
                          )}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <ReportStatusLabel status={rpt.status} />
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-[#75818D] text-right whitespace-nowrap">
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
              <aside className="xl:col-span-5 xl:sticky xl:top-5 rl-surface rounded-xl p-5 space-y-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#75818D] font-mono">
                      <span>{activeReport.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans text-[#A6B0BA]">
                        {INGESTION_CHANNEL_LABELS[activeReport.ingestionChannel]}
                      </span>
                      {activeReport.isSample && (
                        <>
                          <span aria-hidden="true">·</span>
                          <SampleMarker />
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-sm font-medium text-[#F2F4F6] mt-1 leading-snug">
                      {activeReport.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectReport(null)}
                    aria-label="Close report inspector"
                    className="p-1.5 text-[#75818D] hover:text-[#F2F4F6] rounded-lg hover:bg-white/[0.06] transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Immutable original content panel */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#75818D]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#A6B0BA]">
                      <Lock className="w-3 h-3 text-[#78A9E8]" />
                      Original report content (immutable)
                    </span>
                    <span className="font-mono text-[#75818D] tabular-nums" title={activeReport.contentHash}>
                      SHA-256 {truncateHash(activeReport.contentHash)}
                    </span>
                  </div>
                  <pre className="whitespace-pre-wrap break-words font-sans text-xs text-[#F2F4F6]/90 bg-[#0D1117] border border-white/[0.07] rounded-lg p-3.5 leading-relaxed max-h-60 overflow-y-auto">
                    {activeReport.rawContent}
                  </pre>
                </div>

                {/* Structured provenance metadata */}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pt-3 border-t border-white/[0.07] text-[11px]">
                  <div>
                    <dt className="text-[#75818D]">Source</dt>
                    <dd className="text-[#F2F4F6] font-medium mt-0.5">{activeReport.source.name}</dd>
                    <dd className="text-[#A6B0BA]">
                      {SOURCE_TYPE_LABELS[activeReport.source.sourceType]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#75818D]">Reliability tier</dt>
                    <dd className="text-[#F2F4F6] mt-0.5">
                      {RELIABILITY_TIER_LABELS[activeReport.source.reliabilityTier]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#75818D]">Observed timestamp</dt>
                    <dd className="font-mono tabular-nums text-[#F2F4F6] mt-0.5">
                      {formatTimestamp(activeReport.observationAt, timezone)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#75818D]">Ingested timestamp</dt>
                    <dd className="font-mono tabular-nums text-[#F2F4F6] mt-0.5">
                      {formatTimestamp(activeReport.ingestedAt, timezone)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#75818D]">Location</dt>
                    <dd className="text-[#F2F4F6] mt-0.5">
                      {activeReport.location.name}, {activeReport.location.country}
                    </dd>
                    <dd className="font-mono tabular-nums text-[#75818D]">
                      {formatCoords(activeReport.location.latitude, activeReport.location.longitude)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#75818D]">Associated event</dt>
                    <dd className="mt-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenEvent(activeReport.eventId)}
                        className="text-[#78A9E8] hover:underline font-mono"
                      >
                        {activeReport.eventCode}
                      </button>
                    </dd>
                    {activeReport.externalRef && (
                      <dd className="text-[#75818D] font-mono truncate">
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
                    className="inline-flex items-center gap-1.5 text-[11px] text-[#78A9E8] hover:underline"
                  >
                    <span>Open source reference URL</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                {/* Workflow status + Promote to Evidence */}
                <div className="pt-3.5 border-t border-white/[0.07] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="rpt-status-select" className="text-[11px] text-[#A6B0BA]">
                      Workflow status
                    </label>
                    <select
                      id="rpt-status-select"
                      disabled={updatingStatus}
                      value={activeReport.status}
                      onChange={(e) =>
                        void handleStatusChange(activeReport.id, e.target.value as ReportStatus)
                      }
                      className="rl-input px-2.5 py-1.5 text-xs"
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
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white rounded-lg transition-colors"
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
          className="max-w-3xl rl-surface rounded-xl p-6 space-y-5 text-xs"
        >
          <div>
            <h2 className="font-display text-sm font-medium text-[#F2F4F6]">Submit Manual Report</h2>
            <p className="text-xs text-[#75818D] mt-0.5">
              Once ingested, the original report text is hashed (SHA-256) and locked against modification.
            </p>
          </div>

          {formError && (
            <div className="p-3 bg-[#FF555B]/10 border border-[#FF555B]/30 rounded-lg text-[#FF555B]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="rpt-event" className="block text-[#A6B0BA] font-medium mb-1.5">
                Associated disaster event *
              </label>
              <div className="flex gap-2">
                <select
                  id="rpt-event"
                  required
                  value={effectiveEventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="rl-input flex-1 px-3 py-2 text-xs"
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
                  className="px-3 py-2 bg-[#1B232C] hover:bg-[#222C36] border border-white/[0.08] text-[#F2F4F6] rounded-lg text-[11px] whitespace-nowrap transition-colors"
                >
                  Use event location
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="rpt-title" className="block text-[#A6B0BA] font-medium mb-1.5">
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
                className="rl-input w-full px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label htmlFor="rpt-obs" className="block text-[#A6B0BA] font-medium mb-1.5">
                Observation / event timestamp (UTC) *
              </label>
              <input
                id="rpt-obs"
                type="datetime-local"
                required
                value={observationAt}
                onChange={(e) => setObservationAt(e.target.value)}
                className="rl-input w-full px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label htmlFor="rpt-pub" className="block text-[#A6B0BA] font-medium mb-1.5">
                Publication timestamp (UTC, optional)
              </label>
              <input
                id="rpt-pub"
                type="datetime-local"
                value={publishedAt}
                onChange={(e) => setPublishedAt(e.target.value)}
                className="rl-input w-full px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          {/* Source provenance */}
          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[#F2F4F6]">Source Provenance *</span>
              <SegmentedTabs
                compact
                value={sourceMode}
                onChange={(next) => {
                  if (next === 'existing' && sources.length === 0) return;
                  setSourceMode(next);
                }}
                options={[
                  { value: 'existing', label: 'Existing source' },
                  { value: 'new', label: 'New source' },
                ]}
              />
            </div>

            {sourceMode === 'existing' ? (
              <select
                aria-label="Select existing source"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="rl-input w-full px-3 py-2 text-xs"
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
                  className="rl-input px-3 py-2 text-xs"
                />
                <select
                  aria-label="Source type"
                  value={newSrcType}
                  onChange={(e) => setNewSrcType(e.target.value as SourceType)}
                  className="rl-input px-3 py-2 text-xs"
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
                  className="rl-input px-3 py-2 text-xs"
                />
                <select
                  aria-label="Reliability tier"
                  value={newSrcTier}
                  onChange={(e) => setNewSrcTier(e.target.value as ReliabilityTier)}
                  className="rl-input px-3 py-2 text-xs"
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
                  className="rl-input sm:col-span-2 px-3 py-2 text-xs"
                />
              </div>
            )}

            <input
              type="text"
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              placeholder="External bulletin / dispatch ID (optional, e.g. MET-BUL-2026-19)"
              className="rl-input w-full px-3 py-2 text-xs font-mono"
            />
          </div>

          {/* Location */}
          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <span className="font-medium text-[#F2F4F6] block">Observation Location *</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="Locality / site name *"
                className="rl-input px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={locRegion}
                onChange={(e) => setLocRegion(e.target.value)}
                placeholder="Region / district"
                className="rl-input px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={locCountry}
                onChange={(e) => setLocCountry(e.target.value)}
                placeholder="Country *"
                className="rl-input px-3 py-2 text-xs"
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
                <label htmlFor="rpt-lat" className="block text-[11px] text-[#75818D] mb-1">
                  Latitude *
                </label>
                <input
                  id="rpt-lat"
                  type="number"
                  step="0.0001"
                  required
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="rl-input w-full px-3 py-1.5 text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="rpt-lng" className="block text-[11px] text-[#75818D] mb-1">
                  Longitude *
                </label>
                <input
                  id="rpt-lng"
                  type="number"
                  step="0.0001"
                  required
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="rl-input w-full px-3 py-1.5 text-xs font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Original immutable content */}
          <div className="pt-4 border-t border-white/[0.07] space-y-2">
            <label htmlFor="rpt-content" className="block font-medium text-[#F2F4F6]">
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
              className="rl-input w-full px-3 py-2.5 text-xs leading-relaxed"
            />
          </div>

          {/* Optional immediate Evidence creation */}
          <div className="p-3.5 bg-[#0D1117] border border-white/[0.07] rounded-lg flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 cursor-pointer text-[#F2F4F6]">
              <input
                type="checkbox"
                checked={createEvidenceRecord}
                onChange={(e) => setCreateEvidenceRecord(e.target.checked)}
                className="accent-[#78A9E8]"
              />
              <span>
                Also create an initial <strong className="font-medium text-[#F2A65A]">Unreviewed</strong> record in the Evidence Ledger
              </span>
            </label>
            {createEvidenceRecord && (
              <select
                aria-label="Evidence type"
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                className="rl-input px-2.5 py-1 text-xs"
              >
                {EVIDENCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {EVIDENCE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="pt-4 border-t border-white/[0.07] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSubTab('registry')}
              className="px-4 py-2 text-xs text-[#A6B0BA] hover:text-[#F2F4F6] bg-[#1B232C] hover:bg-[#222C36] border border-white/[0.08] rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || events.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white disabled:opacity-50 rounded-lg transition-colors"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Ingest & Preserve Report</span>
            </button>
          </div>
        </form>
      )}

      {/* Sub-view 3: Modular Ingestion Adapters */}
      {subTab === 'pipelines' && (
        <div className="rl-surface rounded-xl divide-y divide-white/[0.06] text-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-[#0D1117]/60 text-[#A6B0BA]">
            Modular backend adapter contract: every future connector normalizes into the shared immutable{' '}
            <span className="font-mono text-[#F2F4F6]">reports</span> schema with SHA-256 hashing and source attribution.
          </div>
          {adapters.map((adapter) => (
            <div
              key={adapter.channel}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#1B232C]/40 transition-colors"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[#F2F4F6]">{adapter.label}</span>
                  <span className="text-[#75818D]" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-[#75818D]">{adapter.channel}</span>
                </div>
                <p className="text-[#A6B0BA] leading-relaxed">{adapter.description}</p>
                <div className="text-[11px] text-[#75818D]">
                  Formats: {adapter.acceptedFormats.join(', ')}
                </div>
              </div>
              <div className="shrink-0 sm:text-right">
                <div
                  className={`text-xs font-medium ${
                    adapter.status === 'active' ? 'text-[#65C58A]' : 'text-[#75818D]'
                  }`}
                >
                  {adapter.status === 'active' ? 'Active' : `Planned (${adapter.stageTarget})`}
                </div>
                {adapter.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => setSubTab('submit')}
                    className="mt-1.5 text-[11px] text-[#78A9E8] hover:underline font-medium"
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
