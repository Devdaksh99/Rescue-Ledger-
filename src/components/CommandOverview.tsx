import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  Info,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { WORKFLOW_STAGES } from '../../shared/capabilities.ts';
import {
  DISASTER_TYPE_LABELS,
  type OverviewPayload,
  type TimelineItem,
} from '../../shared/types.ts';
import { formatCoords, formatShortTime } from '../lib/format.ts';
import { GeoIntelligenceMap } from './GeoIntelligenceMap.tsx';
import { OperationalTimeline } from './OperationalTimeline.tsx';
import {
  EventStatusLabel,
  ReportStatusLabel,
  SampleMarker,
  SeverityLabel,
  VerificationLabel,
} from './StatusIndicators.tsx';

interface CommandOverviewProps {
  overview: OverviewPayload | null;
  loading: boolean;
  error: string | null;
  selectedEventId: string;
  includeSample: boolean;
  basemapMode: 'dark_tiles' | 'vector_only';
  timezone: string;
  onToggleIncludeSample: (next: boolean) => void;
  onRefresh: () => void;
  onOpenEvent: (eventId: string) => void;
  onOpenReports: (reportId?: string) => void;
  onStartReportSubmit: (eventId?: string) => void;
  onOpenEvidence: (evidenceId?: string) => void;
  onOpenAudit: () => void;
  onOpenArchitecture: () => void;
  onCreateEvent: () => void;
  onCreateGap: () => void;
  onResolveGap: (gapId: string, nextStatus: 'open' | 'in_review' | 'resolved') => Promise<void>;
}

type RailTab = 'events' | 'verification' | 'gaps' | 'activity';

export function CommandOverview({
  overview,
  loading,
  error,
  selectedEventId,
  includeSample,
  basemapMode,
  timezone,
  onToggleIncludeSample,
  onRefresh,
  onOpenEvent,
  onOpenReports,
  onStartReportSubmit,
  onOpenEvidence,
  onOpenAudit,
  onOpenArchitecture,
  onCreateEvent,
  onCreateGap,
  onResolveGap,
}: CommandOverviewProps) {
  const [railTab, setRailTab] = useState<RailTab>('events');
  const [tableTab, setTableTab] = useState<'evidence' | 'reports'>('evidence');
  const [mapFocusEventId, setMapFocusEventId] = useState<string | null>(null);

  const handleTimelineSelect = (item: TimelineItem) => {
    if (item.kind === 'event') onOpenEvent(item.entityId);
    else if (item.kind === 'report') onOpenReports(item.entityId);
    else if (item.kind === 'evidence') onOpenEvidence(item.entityId);
    else if (item.eventId) onOpenEvent(item.eventId);
  };

  if (loading && !overview) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-12 bg-[#0d1522] border border-slate-800 rounded-md animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border border-slate-800 rounded-md overflow-hidden">
          <div className="lg:col-span-8 h-[520px] bg-[#0d1522] animate-pulse" />
          <div className="lg:col-span-4 h-[520px] bg-[#0b121e] border-l border-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="p-6">
        <div className="p-6 bg-[#0d1522] border border-rose-900/70 rounded-md max-w-xl">
          <h2 className="text-sm font-semibold text-rose-300">Unable to load Command Overview</h2>
          <p className="text-xs text-slate-300 mt-1.5">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  if (!overview) return null;

  const { summary } = overview;
  const effectiveFocus = selectedEventId || mapFocusEventId;
  const scopedEvent = selectedEventId
    ? overview.events.find((e) => e.id === selectedEventId) ?? null
    : null;

  return (
    <div className="flex flex-col min-w-0">
      {/* Top quiet operational context & sample-data transparency strip */}
      <div className="px-4 lg:px-6 py-2.5 bg-[#0a101b] border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <h1 className="font-display text-sm font-semibold text-slate-100 whitespace-nowrap">
            {scopedEvent ? `${scopedEvent.code} — ${scopedEvent.name}` : 'Command Overview'}
          </h1>
          {scopedEvent ? (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <EventStatusLabel status={scopedEvent.status} />
              <span className="text-slate-600" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenEvent(scopedEvent.id)}
                className="text-sky-400 hover:text-sky-300 font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Open event workspace</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </>
          ) : (
            <span className="text-slate-400 text-[12px] inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-amber-300/80 shrink-0" aria-hidden="true" />
              <span>
                {includeSample && summary.sampleRecordCount > 0
                  ? 'Includes clearly labeled sample demonstration scenarios. Unverified records are never treated as confirmed fact.'
                  : 'Showing operator-created records only. Unverified records are never treated as confirmed fact.'}
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-0.5 bg-[#080d16] p-0.5 rounded-md border border-slate-800">
            <button
              type="button"
              onClick={() => onToggleIncludeSample(true)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                includeSample ? 'bg-[#162236] text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All records
            </button>
            <button
              type="button"
              onClick={() => onToggleIncludeSample(false)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                !includeSample ? 'bg-[#162236] text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              User only
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            title="Refresh operational view"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800 transition-colors"
            aria-label="Refresh operational data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Real-count hairline metric strip (no floating pill boxes, pure tabular numerals) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80 border-b border-slate-800/90 bg-[#0d1522]">
        {[
          {
            label: 'Active / watch events',
            value: summary.activeEvents,
            sub: `${summary.totalEvents} total`,
            color: summary.activeEvents > 0 ? 'text-slate-100' : 'text-slate-400',
            onClick: () => setRailTab('events'),
          },
          {
            label: 'Ingested reports',
            value: summary.totalReports,
            sub: 'immutable raw text',
            color: 'text-slate-100',
            onClick: () => onOpenReports(),
          },
          {
            label: 'Verified evidence',
            value: summary.verifiedEvidence,
            sub: `of ${summary.totalEvidence} records`,
            color: 'text-emerald-400',
            onClick: () => onOpenEvidence(),
          },
          {
            label: 'Pending / unreviewed',
            value: summary.pendingEvidence + summary.unreviewedEvidence,
            sub: 'awaiting review',
            color:
              summary.pendingEvidence + summary.unreviewedEvidence > 0
                ? 'text-amber-400'
                : 'text-slate-400',
            onClick: () => setRailTab('verification'),
          },
          {
            label: 'Disputed claims',
            value: summary.disputedEvidence,
            sub: 'do not cite unconfirmed',
            color: summary.disputedEvidence > 0 ? 'text-rose-400' : 'text-slate-400',
            onClick: () => setRailTab('verification'),
          },
          {
            label: 'Open info gaps',
            value: summary.openInformationGaps,
            sub: 'critical unknowns',
            color: summary.openInformationGaps > 0 ? 'text-sky-300' : 'text-slate-400',
            onClick: () => setRailTab('gaps'),
          },
        ].map((metric) => (
          <button
            key={metric.label}
            type="button"
            onClick={metric.onClick}
            className="text-left px-4 lg:px-5 py-3 hover:bg-[#111b2c] transition-colors"
          >
            <div className="text-[11px] text-slate-400 truncate">{metric.label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`font-mono text-xl font-semibold tabular-nums ${metric.color}`}>
                {metric.value}
              </span>
              <span className="text-[11px] text-slate-500 truncate">{metric.sub}</span>
            </div>
          </button>
        ))}
      </div>

      {/* Primary Geospatial Split-Viewport (Dominant Anchor + Contextual Intelligence Rail) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch border-b border-slate-800/90">
        {/* Dominant Focal Anchor: Map + Docked Interactive Timeline */}
        <div className="lg:col-span-8 flex flex-col min-w-0 lg:border-r border-slate-800/90">
          <GeoIntelligenceMap
            events={overview.events}
            reports={overview.recentReports}
            evidence={overview.recentEvidence}
            infrastructure={overview.infrastructure}
            focusedEventId={effectiveFocus}
            basemapMode={basemapMode}
            timezone={timezone}
            heightClass="h-[390px] xl:h-[450px]"
            onOpenEvent={onOpenEvent}
            onSelectEvidence={(id) => onOpenEvidence(id)}
            onSelectReport={(id) => onOpenReports(id)}
          />
          <OperationalTimeline
            items={overview.timeline}
            timezone={timezone}
            onSelectItem={handleTimelineSelect}
          />
        </div>

        {/* Right Contextual Intelligence Rail */}
        <aside className="lg:col-span-4 bg-[#0b121e] flex flex-col min-w-0 border-t lg:border-t-0 border-slate-800/90">
          <div className="px-3 py-2.5 border-b border-slate-800/90 flex items-center gap-1 bg-[#0d1522]">
            {(
              [
                ['events', 'Events', overview.events.length],
                ['verification', 'Verify', overview.pendingQueue.length],
                ['gaps', 'Gaps', overview.informationGaps.filter((g) => g.status !== 'resolved').length],
                ['activity', 'Activity', overview.recentAudit.length],
              ] as const
            ).map(([tab, label, count]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRailTab(tab)}
                className={`flex-1 px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                  railTab === tab
                    ? 'bg-[#162236] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{label}</span>
                <span className="font-mono text-[10px] tabular-nums text-slate-400">{count}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto max-h-[520px] xl:max-h-[580px] divide-y divide-slate-800/75">
            {railTab === 'events' && (
              <>
                {overview.events.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 space-y-3">
                    <p>No disaster events match the current dataset filter.</p>
                    <button
                      type="button"
                      onClick={onCreateEvent}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-400 text-slate-950 font-semibold rounded-md"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create first event</span>
                    </button>
                  </div>
                ) : (
                  overview.events.map((ev) => (
                    <div
                      key={ev.id}
                      className={`px-4 py-3.5 transition-colors hover:bg-[#111b2c]/80 ${
                        effectiveFocus === ev.id ? 'bg-[#111b2c]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2 text-slate-400 font-mono">
                          <span>{ev.code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">{DISASTER_TYPE_LABELS[ev.disasterType]}</span>
                          {ev.isSample && (
                            <>
                              <span aria-hidden="true">·</span>
                              <SampleMarker />
                            </>
                          )}
                        </div>
                        <EventStatusLabel status={ev.status} />
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenEvent(ev.id)}
                        className="mt-1 text-left text-[13px] font-semibold text-slate-100 hover:text-sky-300 transition-colors leading-snug block"
                      >
                        {ev.name}
                      </button>

                      <div className="mt-1 text-[11px] text-slate-400 flex items-center justify-between gap-2">
                        <span className="truncate">
                          {ev.location.name}, {ev.location.country}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 shrink-0">
                          {formatCoords(ev.location.latitude, ev.location.longitude)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-[11px]">
                        <div className="flex items-center gap-2.5 text-slate-400 font-mono tabular-nums">
                          <span>{ev.stats?.reportCount ?? 0} rpt</span>
                          <span className="text-emerald-400">{ev.stats?.verifiedCount ?? 0} ver</span>
                          {(ev.stats?.pendingCount ?? 0) > 0 && (
                            <span className="text-amber-400">{ev.stats?.pendingCount} pend</span>
                          )}
                          {(ev.stats?.disputedCount ?? 0) > 0 && (
                            <span className="text-rose-400">{ev.stats?.disputedCount} disp</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setMapFocusEventId((prev) => (prev === ev.id ? null : ev.id))
                            }
                            className="text-slate-400 hover:text-slate-100 transition-colors"
                          >
                            {mapFocusEventId === ev.id ? 'Reset map' : 'Locate'}
                          </button>
                          <span className="text-slate-700" aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onOpenEvent(ev.id)}
                            className="text-sky-400 hover:text-sky-300 font-medium"
                          >
                            Workspace
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {railTab === 'verification' && (
              <>
                <div className="px-4 py-2.5 bg-[#0a101b] text-[11px] text-slate-400">
                  Prioritized unverified, pending, and disputed evidence requiring human review.
                </div>
                {overview.pendingQueue.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Verification queue is clear for the current scope.
                  </div>
                ) : (
                  overview.pendingQueue.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onOpenEvidence(rec.id)}
                      className="w-full text-left px-4 py-3.5 hover:bg-[#111b2c] transition-colors block"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <VerificationLabel status={rec.verificationStatus} compact />
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          {formatShortTime(rec.observedAt, timezone)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-100 mt-1.5 leading-snug">
                        {rec.title}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 truncate">
                        <span className="font-mono">{rec.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{rec.source.name}</span>
                        {rec.isSample && (
                          <>
                            <span aria-hidden="true">·</span>
                            <SampleMarker />
                          </>
                        )}
                      </div>
                      {rec.statusRationale && (
                        <p className="text-[11px] text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                          {rec.statusRationale}
                        </p>
                      )}
                    </button>
                  ))
                )}
              </>
            )}

            {railTab === 'gaps' && (
              <>
                <div className="px-4 py-2.5 bg-[#0a101b] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    Critical unknowns & intelligence gaps
                  </span>
                  <button
                    type="button"
                    onClick={onCreateGap}
                    disabled={overview.events.length === 0}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Log gap</span>
                  </button>
                </div>
                {overview.informationGaps.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 space-y-2">
                    <p>No information gaps logged for this scope.</p>
                  </div>
                ) : (
                  overview.informationGaps.map((gap) => (
                    <div key={gap.id} className="px-4 py-3.5 hover:bg-[#111b2c]/60 transition-colors">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <SeverityLabel severity={gap.priority} />
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="font-mono text-slate-400">{gap.eventCode}</span>
                          {gap.isSample && (
                            <>
                              <span className="text-slate-600" aria-hidden="true">·</span>
                              <SampleMarker />
                            </>
                          )}
                        </div>
                        <span
                          className={`capitalize ${
                            gap.status === 'resolved'
                              ? 'text-emerald-400'
                              : gap.status === 'in_review'
                                ? 'text-amber-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {gap.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-100 mt-1.5 leading-snug">
                        {gap.title}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {gap.summary}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span>Owner: {gap.ownerName}</span>
                        {gap.status !== 'resolved' ? (
                          <button
                            type="button"
                            onClick={() => void onResolveGap(gap.id, 'resolved')}
                            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Mark resolved</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onResolveGap(gap.id, 'open')}
                            className="text-slate-400 hover:text-slate-200"
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {railTab === 'activity' && (
              <>
                <div className="px-4 py-2.5 bg-[#0a101b] flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">Recent audit records</span>
                  <button
                    type="button"
                    onClick={onOpenAudit}
                    className="text-[11px] text-sky-400 hover:text-sky-300 font-medium"
                  >
                    Full log
                  </button>
                </div>
                {overview.recentAudit.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No activity recorded yet.
                  </div>
                ) : (
                  overview.recentAudit.map((rec) => (
                    <div key={rec.id} className="px-4 py-3 text-xs">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-mono text-slate-400">{rec.entityId}</span>
                        <span className="font-mono tabular-nums">
                          {formatShortTime(rec.createdAt, timezone)}
                        </span>
                      </div>
                      <p className="text-slate-200 mt-1 leading-relaxed text-[12px]">
                        {rec.summary}
                      </p>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {rec.actorName} · {rec.action.replace(/_/g, ' ')}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        </aside>
      </section>

      {/* Bottom Analytical Section: Compact Ledger/Reports Feed + Workflow Stage Progression */}
      <section className="px-4 lg:px-6 py-5 space-y-6">
        <div className="border border-slate-800/90 rounded-md bg-[#0d1522] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-[#080d16] p-0.5 rounded-md border border-slate-800">
                <button
                  type="button"
                  onClick={() => setTableTab('evidence')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    tableTab === 'evidence'
                      ? 'bg-[#162236] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Recent Evidence ({overview.recentEvidence.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('reports')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    tableTab === 'reports'
                      ? 'bg-[#162236] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Recent Reports ({overview.recentReports.length})
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => onStartReportSubmit(selectedEventId || undefined)}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Submit report</span>
              </button>
              <span className="text-slate-700" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => (tableTab === 'evidence' ? onOpenEvidence() : onOpenReports())}
                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap"
              >
                <span>Open full {tableTab === 'evidence' ? 'ledger' : 'registry'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {tableTab === 'evidence' ? (
              overview.recentEvidence.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No evidence records in this scope yet. Submit a report or log evidence to begin building the ledger.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-[11px] text-slate-400 bg-[#0b121e]">
                      <th className="py-2.5 px-4 font-medium">ID</th>
                      <th className="py-2.5 px-4 font-medium">Evidence summary</th>
                      <th className="py-2.5 px-4 font-medium">Source provenance</th>
                      <th className="py-2.5 px-4 font-medium">Event</th>
                      <th className="py-2.5 px-4 font-medium">Verification</th>
                      <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {overview.recentEvidence.slice(0, 8).map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => onOpenEvidence(rec.id)}
                        className="hover:bg-[#111b2c] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {rec.id}
                        </td>
                        <td className="py-2.5 px-4 max-w-md">
                          <div className="text-slate-100 font-medium truncate">
                            {rec.title}
                          </div>
                          {rec.isSample && <SampleMarker />}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300 max-w-[200px] truncate">
                          {rec.source.name}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {rec.eventCode}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <VerificationLabel status={rec.verificationStatus} compact />
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-slate-400 text-right whitespace-nowrap">
                          {formatShortTime(rec.observedAt, timezone)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : overview.recentReports.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No reports ingested yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-[11px] text-slate-400 bg-[#0b121e]">
                    <th className="py-2.5 px-4 font-medium">ID</th>
                    <th className="py-2.5 px-4 font-medium">Report title</th>
                    <th className="py-2.5 px-4 font-medium">Source</th>
                    <th className="py-2.5 px-4 font-medium">Location</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {overview.recentReports.slice(0, 8).map((rpt) => (
                    <tr
                      key={rpt.id}
                      onClick={() => onOpenReports(rpt.id)}
                      className="hover:bg-[#111b2c] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {rpt.id}
                      </td>
                      <td className="py-2.5 px-4 max-w-md">
                        <div className="text-slate-100 font-medium truncate">{rpt.title}</div>
                        {rpt.isSample && <SampleMarker />}
                      </td>
                      <td className="py-2.5 px-4 text-slate-300 max-w-[200px] truncate">
                        {rpt.source.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">
                        {rpt.location.name}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <ReportStatusLabel status={rpt.status} />
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-slate-400 text-right whitespace-nowrap">
                        {formatShortTime(rpt.observationAt, timezone)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Connected 7-stage RescueLedger intelligence workflow */}
        <div className="pt-1 flex flex-wrap items-center justify-between gap-3 text-xs border-t border-slate-800/70">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-slate-400">
            <span className="text-slate-300 font-medium mr-1">Connected workflow:</span>
            {WORKFLOW_STAGES.map((stage, i) => {
              const activeInStage1 =
                stage === 'Geographic Impact' ||
                stage === 'Evidence Intelligence' ||
                stage === 'Evaluation & Learning';
              return (
                <span key={stage} className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenArchitecture}
                    className={`hover:text-sky-300 transition-colors ${
                      activeInStage1 ? 'text-slate-200 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {stage}
                  </button>
                  {i < WORKFLOW_STAGES.length - 1 && (
                    <span className="text-slate-700" aria-hidden="true">→</span>
                  )}
                </span>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onOpenArchitecture}
            className="text-[11px] text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap"
          >
            Explore 6 systems & 25 capabilities →
          </button>
        </div>
      </section>
    </div>
  );
}
