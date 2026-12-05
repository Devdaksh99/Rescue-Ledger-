import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FilePlus2,
  Layers,
  Maximize2,
  PanelLeft,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  DISASTER_TYPE_LABELS,
  SOURCE_TYPE_LABELS,
  type OverviewPayload,
  type TimelineItem,
} from '../../shared/types.ts';
import { formatCoords, formatShortTime, formatTimestamp } from '../lib/format.ts';
import {
  GeoIntelligenceMap,
  type MapLayerState,
  type SelectedMapFeature,
} from './GeoIntelligenceMap.tsx';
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
  FloatingPanel,
  SegmentedTabs,
  VerificationMicroBar,
} from './ui/WorkspacePrimitives.tsx';

export type CommandRailTab = 'events' | 'verification' | 'gaps' | 'recent';

interface CommandOverviewProps {
  overview: OverviewPayload | null;
  loading: boolean;
  error: string | null;
  selectedEventId: string;
  includeSample: boolean;
  basemapMode: 'dark_tiles' | 'vector_only';
  timezone: string;
  initialRailTab?: CommandRailTab;
  onToggleIncludeSample: (next: boolean) => void;
  onRefresh: () => void;
  onOpenEvent: (eventId: string) => void;
  onOpenIntelligence: (eventId?: string) => void;
  onOpenReports: (reportId?: string) => void;
  onStartReportSubmit: (eventId?: string) => void;
  onOpenEvidence: (evidenceId?: string) => void;
  onOpenAudit: () => void;
  onCreateEvent: () => void;
  onCreateGap: () => void;
  onResolveGap: (gapId: string, nextStatus: 'open' | 'in_review' | 'resolved') => Promise<void>;
}

export function CommandOverview({
  overview,
  loading,
  error,
  selectedEventId,
  includeSample,
  basemapMode,
  timezone,
  initialRailTab = 'events',
  onToggleIncludeSample,
  onRefresh,
  onOpenEvent,
  onOpenIntelligence,
  onOpenReports,
  onStartReportSubmit,
  onOpenEvidence,
  onOpenAudit,
  onCreateEvent,
  onCreateGap,
  onResolveGap,
}: CommandOverviewProps) {
  const [railTab, setRailTab] = useState<CommandRailTab>(initialRailTab);
  const [railOpen, setRailOpen] = useState(true);
  const [layersOpen, setLayersOpen] = useState(false);
  const [layers, setLayers] = useState<MapLayerState>({
    events: true,
    radii: true,
    evidence: true,
    reports: true,
    infrastructure: true,
  });
  const [fitTrigger, setFitTrigger] = useState(0);
  const [mapFocusEventId, setMapFocusEventId] = useState<string | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<SelectedMapFeature | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    setRailTab(initialRailTab);
    setRailOpen(true);
  }, [initialRailTab]);

  // Dismiss floating right detail panel on Escape
  useEffect(() => {
    if (!selectedFeature) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedFeature(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedFeature]);

  // Clear stale detail selection when event scope or dataset changes
  useEffect(() => {
    if (!selectedEventId || !overview) return;
    const ev = overview.events.find((e) => e.id === selectedEventId);
    if (ev) {
      setSelectedFeature({ kind: 'event', item: ev });
    }
  }, [selectedEventId, overview]);

  const handleTimelineSelect = (item: TimelineItem) => {
    if (!overview) return;
    if (item.kind === 'event') {
      const ev = overview.events.find((e) => e.id === item.entityId);
      if (ev) {
        setMapFocusEventId(ev.id);
        setSelectedFeature({ kind: 'event', item: ev });
        return;
      }
      onOpenEvent(item.entityId);
    } else if (item.kind === 'evidence') {
      const rec = overview.recentEvidence.find((e) => e.id === item.entityId);
      if (rec) {
        setSelectedFeature({ kind: 'evidence', item: rec });
        return;
      }
      onOpenEvidence(item.entityId);
    } else if (item.kind === 'report') {
      const rpt = overview.recentReports.find((r) => r.id === item.entityId);
      if (rpt) {
        setSelectedFeature({ kind: 'report', item: rpt });
        return;
      }
      onOpenReports(item.entityId);
    } else if (item.eventId) {
      onOpenEvent(item.eventId);
    }
  };

  if (loading && !overview) {
    return (
      <div className="h-[calc(100vh-48px)] bg-[#0B0F14] p-4 flex flex-col justify-between">
        <div className="h-14 w-full max-w-2xl rounded-xl bg-[#141A21]/80 border border-white/[0.06] animate-pulse" />
        <div className="h-24 w-full rounded-xl bg-[#141A21]/80 border border-white/[0.06] animate-pulse" />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="p-6">
        <ErrorState
          title="Unable to load Command Workspace"
          message={error}
          onRetry={onRefresh}
        />
      </div>
    );
  }

  if (!overview) return null;

  const { summary } = overview;
  const effectiveFocus = selectedEventId || mapFocusEventId;
  const pendingTotal = summary.pendingEvidence + summary.unreviewedEvidence;

  const toggleLayer = (key: keyof MapLayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const railContent = (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-3 py-2.5 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
        <SegmentedTabs
          compact
          value={railTab}
          onChange={setRailTab}
          className="flex-1"
          options={[
            { value: 'events', label: 'Events', count: overview.events.length },
            { value: 'verification', label: 'Verify', count: overview.pendingQueue.length },
            { value: 'gaps', label: 'Gaps', count: summary.openInformationGaps },
            { value: 'recent', label: 'Recent' },
          ]}
        />
        <button
          type="button"
          onClick={() => setRailOpen(false)}
          aria-label="Hide contextual panel"
          className="hidden lg:inline-flex p-1 text-[#75818D] hover:text-[#F2F4F6] rounded-md hover:bg-white/[0.06] shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06] min-h-0">
        {railTab === 'events' && (
          <>
            {overview.events.length === 0 ? (
              <EmptyState
                compact
                title="No disaster events in view"
                description={
                  !includeSample
                    ? 'No user-created events yet. Create an event or include demonstration scenarios.'
                    : 'Create an event to anchor reports, evidence, and geographic overlays.'
                }
                action={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onCreateEvent}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium bg-[#F2F4F6] text-[#0D1117] rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New event</span>
                    </button>
                    {!includeSample && (
                      <button
                        type="button"
                        onClick={() => onToggleIncludeSample(true)}
                        className="px-3 py-1.5 text-[11.5px] text-[#A6B0BA] bg-[#1B232C] border border-white/[0.08] rounded-lg"
                      >
                        Show demo data
                      </button>
                    )}
                  </div>
                }
              />
            ) : (
              overview.events.map((ev) => {
                const isSelected =
                  (selectedFeature?.kind === 'event' && selectedFeature.item.id === ev.id) ||
                  effectiveFocus === ev.id;
                const st = ev.stats;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setMapFocusEventId(ev.id);
                      setSelectedFeature({ kind: 'event', item: ev });
                    }}
                    className={`w-full text-left px-3.5 py-3 transition-colors block ${
                      isSelected ? 'bg-[#1B232C]/90' : 'hover:bg-white/[0.035]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="font-mono text-[#75818D] truncate">
                        {ev.code} · {DISASTER_TYPE_LABELS[ev.disasterType]}
                      </span>
                      <EventStatusLabel status={ev.status} />
                    </div>

                    <div className="mt-1 text-[12.5px] font-medium text-[#F2F4F6] leading-snug line-clamp-2">
                      {ev.name}
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#75818D]">
                      <span className="truncate">
                        {ev.location.name}, {ev.location.country}
                      </span>
                      {ev.isSample && <SampleMarker />}
                    </div>

                    <div className="mt-2.5 space-y-1.5">
                      <VerificationMicroBar
                        verified={st?.verifiedCount ?? 0}
                        pending={st?.pendingCount ?? 0}
                        disputed={st?.disputedCount ?? 0}
                        total={st?.evidenceCount ?? 0}
                      />
                      <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[#75818D]">
                        <span>{st?.reportCount ?? 0} reports</span>
                        <span className="flex items-center gap-2">
                          <span className="text-[#65C58A]">{st?.verifiedCount ?? 0} ver</span>
                          {(st?.pendingCount ?? 0) > 0 && (
                            <span className="text-[#F2A65A]">{st?.pendingCount} pend</span>
                          )}
                          {(st?.disputedCount ?? 0) > 0 && (
                            <span className="text-[#FF555B]">{st?.disputedCount} disp</span>
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </>
        )}

        {railTab === 'verification' && (
          <>
            <div className="px-3.5 py-2 text-[10.5px] text-[#75818D] bg-[#0D1117]/40 flex items-center justify-between">
              <span>Unverified records are not confirmed fact</span>
              <button
                type="button"
                onClick={() => onOpenEvidence()}
                className="text-[#78A9E8] hover:text-[#F2F4F6] font-medium whitespace-nowrap ml-2"
              >
                Ledger →
              </button>
            </div>
            {overview.pendingQueue.length === 0 ? (
              <EmptyState
                compact
                title="Verification queue clear"
                description="All evidence records in the current scope have been reviewed."
              />
            ) : (
              overview.pendingQueue.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedFeature({ kind: 'evidence', item: rec })}
                  className={`w-full text-left px-3.5 py-3 transition-colors block ${
                    selectedFeature?.kind === 'evidence' && selectedFeature.item.id === rec.id
                      ? 'bg-[#1B232C]/90'
                      : 'hover:bg-white/[0.035]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <VerificationLabel status={rec.verificationStatus} compact />
                    <span className="text-[10.5px] font-mono tabular-nums text-[#75818D]">
                      {formatShortTime(rec.observedAt, timezone)}
                    </span>
                  </div>
                  <div className="text-[12px] font-medium text-[#F2F4F6] mt-1.5 leading-snug line-clamp-2">
                    {rec.title}
                  </div>
                  <div className="text-[10.5px] text-[#75818D] mt-1 flex items-center gap-1.5 truncate">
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
                </button>
              ))
            )}
          </>
        )}

        {railTab === 'gaps' && (
          <>
            <div className="px-3.5 py-2 bg-[#0D1117]/40 flex items-center justify-between gap-2 text-[10.5px] text-[#75818D]">
              <span>Critical unknowns</span>
              <button
                type="button"
                onClick={onCreateGap}
                disabled={overview.events.length === 0}
                className="inline-flex items-center gap-1 text-[#78A9E8] hover:text-[#F2F4F6] font-medium disabled:opacity-40"
              >
                <Plus className="w-3 h-3" />
                <span>Log gap</span>
              </button>
            </div>
            {overview.informationGaps.length === 0 ? (
              <EmptyState
                compact
                title="No information gaps logged"
                description="Record critical unknowns required before making operational decisions."
              />
            ) : (
              overview.informationGaps.map((gap) => (
                <div key={gap.id} className="px-3.5 py-3 hover:bg-white/[0.025] transition-colors">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <div className="flex items-center gap-1.5">
                      <SeverityLabel severity={gap.priority} />
                      <span className="text-white/20" aria-hidden="true">·</span>
                      <span className="font-mono text-[#75818D]">{gap.eventCode}</span>
                      {gap.isSample && (
                        <>
                          <span className="text-white/20" aria-hidden="true">·</span>
                          <SampleMarker />
                        </>
                      )}
                    </div>
                    <span
                      className={`capitalize text-[10.5px] ${
                        gap.status === 'resolved'
                          ? 'text-[#65C58A]'
                          : gap.status === 'in_review'
                            ? 'text-[#F2A65A]'
                            : 'text-[#A6B0BA]'
                      }`}
                    >
                      {gap.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-[12px] font-medium text-[#F2F4F6] mt-1 leading-snug">
                    {gap.title}
                  </div>
                  <p className="text-[11px] text-[#A6B0BA] mt-1 leading-relaxed line-clamp-2">
                    {gap.summary}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[10.5px] text-[#75818D]">
                    <span className="truncate">{gap.ownerName}</span>
                    {gap.status !== 'resolved' ? (
                      <button
                        type="button"
                        onClick={() => void onResolveGap(gap.id, 'resolved')}
                        className="inline-flex items-center gap-1 text-[#65C58A] hover:text-[#F2F4F6] font-medium shrink-0 ml-2"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Resolve</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onResolveGap(gap.id, 'open')}
                        className="text-[#A6B0BA] hover:text-[#F2F4F6] shrink-0 ml-2"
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

        {railTab === 'recent' && (
          <>
            <div className="px-3.5 py-2 bg-[#0D1117]/40 flex items-center justify-between text-[10.5px] text-[#75818D]">
              <span>Recent changes</span>
              <button
                type="button"
                onClick={onOpenAudit}
                className="text-[#78A9E8] hover:text-[#F2F4F6] font-medium"
              >
                Audit log →
              </button>
            </div>
            {overview.recentAudit.length === 0 ? (
              <EmptyState compact title="No recent activity" />
            ) : (
              overview.recentAudit.slice(0, 14).map((rec) => (
                <div key={rec.id} className="px-3.5 py-2.5 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#75818D]">
                    <span className="font-mono text-[#A6B0BA]">{rec.entityId}</span>
                    <span className="font-mono tabular-nums">
                      {formatShortTime(rec.createdAt, timezone)}
                    </span>
                  </div>
                  <p className="text-[#F2F4F6]/90 mt-1 leading-relaxed text-[11.5px] line-clamp-2">
                    {rec.summary}
                  </p>
                  <div className="text-[10.5px] text-[#75818D] mt-0.5 truncate">
                    {rec.actorName}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );

  const selectedDetailCard = selectedFeature && (
    <div className="p-4 text-xs space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-[#75818D]">
          <span className="text-[#A6B0BA]">
            {selectedFeature.kind === 'event' ? selectedFeature.item.code : selectedFeature.item.id}
          </span>
          <span aria-hidden="true">·</span>
          <span className="capitalize font-sans">{selectedFeature.kind}</span>
          {selectedFeature.item.isSample && (
            <>
              <span aria-hidden="true">·</span>
              <SampleMarker />
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSelectedFeature(null)}
          aria-label="Close detail drawer"
          className="p-1 text-[#75818D] hover:text-[#F2F4F6] rounded-md hover:bg-white/[0.06]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {selectedFeature.kind === 'event' && (
        <>
          <div>
            <h2 className="font-display text-[15px] font-medium text-[#F2F4F6] leading-snug">
              {selectedFeature.item.name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[11.5px] text-[#A6B0BA]">
              <EventStatusLabel status={selectedFeature.item.status} />
              <span className="text-white/20" aria-hidden="true">·</span>
              <SeverityLabel severity={selectedFeature.item.severity} />
              <span className="text-white/20" aria-hidden="true">·</span>
              <span>{DISASTER_TYPE_LABELS[selectedFeature.item.disasterType]}</span>
            </div>
          </div>

          <p className="text-[12px] text-[#A6B0BA] leading-relaxed">
            {selectedFeature.item.description}
          </p>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 pt-3 border-t border-white/[0.08] text-[11px]">
            <div>
              <dt className="text-[#75818D]">Location</dt>
              <dd className="text-[#F2F4F6] mt-0.5">
                {selectedFeature.item.location.name}, {selectedFeature.item.location.country}
              </dd>
            </div>
            <div>
              <dt className="text-[#75818D]">Coordinates</dt>
              <dd className="font-mono tabular-nums text-[#F2F4F6] mt-0.5">
                {formatCoords(
                  selectedFeature.item.location.latitude,
                  selectedFeature.item.location.longitude
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[#75818D]">Started</dt>
              <dd className="font-mono tabular-nums text-[#A6B0BA] mt-0.5">
                {formatShortTime(selectedFeature.item.startedAt, timezone)}
              </dd>
            </div>
            <div>
              <dt className="text-[#75818D]">Estimated radius</dt>
              <dd className="font-mono tabular-nums text-[#A6B0BA] mt-0.5">
                {selectedFeature.item.location.radiusKm
                  ? `${selectedFeature.item.location.radiusKm} km`
                  : 'Not specified'}
              </dd>
            </div>
          </dl>

          {selectedFeature.item.stats && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div>
                  <div className="font-display text-lg font-light tabular-nums text-[#F2F4F6]">
                    {selectedFeature.item.stats.reportCount}
                  </div>
                  <div className="text-[10px] text-[#75818D]">Reports</div>
                </div>
                <div>
                  <div className="font-display text-lg font-light tabular-nums text-[#65C58A]">
                    {selectedFeature.item.stats.verifiedCount}
                  </div>
                  <div className="text-[10px] text-[#75818D]">Verified</div>
                </div>
                <div>
                  <div className="font-display text-lg font-light tabular-nums text-[#F2A65A]">
                    {selectedFeature.item.stats.pendingCount}
                  </div>
                  <div className="text-[10px] text-[#75818D]">Pending</div>
                </div>
                <div>
                  <div className="font-display text-lg font-light tabular-nums text-[#FF555B]">
                    {selectedFeature.item.stats.disputedCount}
                  </div>
                  <div className="text-[10px] text-[#75818D]">Disputed</div>
                </div>
              </div>
              <VerificationMicroBar
                verified={selectedFeature.item.stats.verifiedCount}
                pending={selectedFeature.item.stats.pendingCount}
                disputed={selectedFeature.item.stats.disputedCount}
                total={selectedFeature.item.stats.evidenceCount}
              />
            </div>
          )}

          <div className="pt-2 space-y-1.5">
            <button
              type="button"
              onClick={() => onOpenEvent(selectedFeature.item.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#F2F4F6] hover:bg-white text-[#0D1117] font-medium rounded-lg transition-colors text-[12px]"
            >
              <span>Open event workspace</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onStartReportSubmit(selectedFeature.item.id)}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg text-[11px] font-medium transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#78A9E8]" />
                <span>Add report</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenIntelligence(selectedFeature.item.id)}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg text-[11px] font-medium transition-colors"
              >
                <Activity className="w-3.5 h-3.5 text-[#78A9E8]" />
                <span>Intelligence</span>
              </button>
            </div>
          </div>
        </>
      )}

      {selectedFeature.kind === 'evidence' && (
        <>
          <div>
            <VerificationLabel status={selectedFeature.item.verificationStatus} />
            <h2 className="font-display text-[14.5px] font-medium text-[#F2F4F6] mt-1.5 leading-snug">
              {selectedFeature.item.title}
            </h2>
          </div>

          {selectedFeature.item.verificationStatus !== 'verified' && (
            <div className="p-2.5 rounded-lg bg-[#0D1117]/80 border border-[#F2A65A]/30 text-[11px] text-[#F2A65A] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>Not confirmed fact. Review provenance before citing.</span>
            </div>
          )}

          <p className="text-[12px] text-[#A6B0BA] leading-relaxed">
            {selectedFeature.item.content}
          </p>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 pt-3 border-t border-white/[0.08] text-[11px]">
            <div>
              <dt className="text-[#75818D]">Source</dt>
              <dd className="text-[#F2F4F6] mt-0.5 truncate">{selectedFeature.item.source.name}</dd>
              <dd className="text-[#75818D] text-[10.5px]">
                {SOURCE_TYPE_LABELS[selectedFeature.item.source.sourceType]}
              </dd>
            </div>
            <div>
              <dt className="text-[#75818D]">Observed</dt>
              <dd className="font-mono tabular-nums text-[#F2F4F6] mt-0.5">
                {formatShortTime(selectedFeature.item.observedAt, timezone)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[#75818D]">Origin report</dt>
              <dd className="font-mono text-[#78A9E8] mt-0.5">
                {selectedFeature.item.reportId} · {selectedFeature.item.eventCode}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => onOpenEvidence(selectedFeature.item.id)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#F2F4F6] hover:bg-white text-[#0D1117] font-medium rounded-lg transition-colors text-[12px]"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Inspect & verify in ledger</span>
          </button>
        </>
      )}

      {selectedFeature.kind === 'report' && (
        <>
          <div>
            <ReportStatusLabel status={selectedFeature.item.status} />
            <h2 className="font-display text-[14.5px] font-medium text-[#F2F4F6] mt-1.5 leading-snug">
              {selectedFeature.item.title}
            </h2>
          </div>

          <p className="text-[11.5px] text-[#A6B0BA] leading-relaxed bg-[#0D1117]/75 border border-white/[0.06] rounded-lg p-3 line-clamp-5">
            {selectedFeature.item.rawContent}
          </p>

          <dl className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.08] text-[11px]">
            <div>
              <dt className="text-[#75818D]">Source</dt>
              <dd className="text-[#F2F4F6] mt-0.5 truncate">{selectedFeature.item.source.name}</dd>
            </div>
            <div>
              <dt className="text-[#75818D]">Observed</dt>
              <dd className="font-mono tabular-nums text-[#F2F4F6] mt-0.5">
                {formatTimestamp(selectedFeature.item.observationAt, timezone).slice(0, 17)}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => onOpenReports(selectedFeature.item.id)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] font-medium rounded-lg transition-colors text-[12px]"
          >
            <span>Open immutable report</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </>
      )}

      {selectedFeature.kind === 'infrastructure' && (
        <>
          <div>
            <InfraStatusLabel status={selectedFeature.item.operationalStatus} />
            <h2 className="font-display text-[14.5px] font-medium text-[#F2F4F6] mt-1.5 leading-snug">
              {selectedFeature.item.name}
            </h2>
            <div className="text-[11px] text-[#75818D] capitalize mt-0.5">
              {selectedFeature.item.assetType.replace('_', ' ')} · {selectedFeature.item.location.name}
            </div>
          </div>

          {selectedFeature.item.dependencyNotes && (
            <p className="text-[12px] text-[#A6B0BA] leading-relaxed">
              {selectedFeature.item.dependencyNotes}
            </p>
          )}
          {selectedFeature.item.capacityNote && (
            <div className="text-[11px] text-[#75818D] pt-2 border-t border-white/[0.08]">
              {selectedFeature.item.capacityNote}
            </div>
          )}
          {selectedFeature.item.eventId && (
            <button
              type="button"
              onClick={() => onOpenEvent(selectedFeature.item.eventId!)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] font-medium rounded-lg transition-colors text-[12px]"
            >
              <span>Open linked event</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </>
      )}
    </div>
  );

  const metricsStripItems = [
    {
      label: 'Active',
      value: summary.activeEvents,
      tone: summary.activeEvents > 0 ? 'text-[#F2F4F6]' : 'text-[#75818D]',
      onClick: () => {
        setRailTab('events');
        setRailOpen(true);
      },
    },
    {
      label: 'Verified',
      value: summary.verifiedEvidence,
      tone: 'text-[#65C58A]',
      onClick: () => onOpenEvidence(),
    },
    {
      label: 'Pending',
      value: pendingTotal,
      tone: pendingTotal > 0 ? 'text-[#F2A65A]' : 'text-[#75818D]',
      onClick: () => {
        setRailTab('verification');
        setRailOpen(true);
      },
    },
    {
      label: 'Disputed',
      value: summary.disputedEvidence,
      tone: summary.disputedEvidence > 0 ? 'text-[#FF555B]' : 'text-[#75818D]',
      onClick: () => {
        setRailTab('verification');
        setRailOpen(true);
      },
    },
    {
      label: 'Unknowns',
      value: summary.openInformationGaps,
      tone: summary.openInformationGaps > 0 ? 'text-[#78A9E8]' : 'text-[#75818D]',
      onClick: () => {
        setRailTab('gaps');
        setRailOpen(true);
      },
    },
    {
      label: 'Reports',
      value: summary.totalReports,
      tone: 'text-[#A6B0BA]',
      onClick: () => onOpenReports(),
    },
  ];

  return (
    <div className="flex flex-col flex-1 min-w-0">
      {/* ── DESKTOP IMMERSIVE MAP-CENTRED WORKSPACE A ── */}
      <div className="relative w-full h-[54vh] min-h-[360px] lg:h-[calc(100vh-48px)] lg:min-h-[600px] bg-[#0B0F14] overflow-hidden">
        <GeoIntelligenceMap
          events={overview.events}
          reports={overview.recentReports}
          evidence={overview.recentEvidence}
          infrastructure={overview.infrastructure}
          focusedEventId={effectiveFocus}
          basemapMode={basemapMode}
          timezone={timezone}
          heightClass="h-full"
          immersiveMode
          externalLayers={layers}
          fitTrigger={fitTrigger}
          onFeatureSelect={setSelectedFeature}
          onCursorMove={setCursorCoords}
          onOpenEvent={onOpenEvent}
          onSelectEvidence={(id) => onOpenEvidence(id)}
          onSelectReport={(id) => onOpenReports(id)}
        />

        {/* Floating Top-Left Operational Metrics Bar (Desktop) */}
        <div className="hidden lg:flex items-center gap-2 absolute top-4 left-4 z-[420] max-w-[calc(100%-260px)]">
          {!railOpen && (
            <button
              type="button"
              onClick={() => setRailOpen(true)}
              aria-label="Open contextual rail"
              className="rl-glass h-[52px] px-3 rounded-xl inline-flex items-center gap-2 text-xs font-medium text-[#F2F4F6] hover:bg-[#1B232C] transition-colors shrink-0"
            >
              <PanelLeft className="w-4 h-4 text-[#78A9E8]" />
              <span>Deck</span>
            </button>
          )}

          <FloatingPanel className="px-1.5 py-1 flex items-center divide-x divide-white/[0.07]">
            {metricsStripItems.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={m.onClick}
                className="px-3.5 py-1 text-left hover:bg-white/[0.04] transition-colors first:rounded-l-lg last:rounded-r-lg whitespace-nowrap"
              >
                <div className="text-[10px] text-[#75818D]">{m.label}</div>
                <div
                  className={`font-display text-[18px] font-light tabular-nums leading-tight mt-0.5 ${m.tone}`}
                >
                  {m.value}
                </div>
              </button>
            ))}
          </FloatingPanel>
        </div>

        {/* Floating Top-Right Map Layer & View Controls */}
        <div className="absolute top-3 right-3 lg:top-4 lg:right-4 z-[430] flex items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setLayersOpen((v) => !v)}
              className="rl-glass inline-flex items-center gap-1.5 px-3 py-2 text-[11.5px] font-medium text-[#F2F4F6] hover:bg-[#1B232C] rounded-lg transition-colors whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-[#78A9E8]" />
              <span>Layers</span>
            </button>

            <AnimatePresence>
              {layersOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  className="rl-glass-strong absolute right-0 mt-1.5 w-56 rounded-xl p-3 text-xs space-y-1"
                >
                  <div className="text-[10.5px] font-medium text-[#75818D] pb-1.5 px-1 border-b border-white/[0.08]">
                    Map layers
                  </div>
                  {(
                    [
                      ['events', `Events (${overview.events.length})`],
                      ['radii', 'Impact radii'],
                      ['evidence', `Evidence (${overview.recentEvidence.length})`],
                      ['reports', `Reports (${overview.recentReports.length})`],
                      ['infrastructure', `Infrastructure (${overview.infrastructure.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 py-1.5 px-1.5 rounded-md hover:bg-white/[0.05] cursor-pointer text-[#F2F4F6] text-[11.5px]"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={layers[key]}
                        onChange={() => toggleLayer(key)}
                        className="accent-[#78A9E8] rounded"
                      />
                    </label>
                  ))}
                  <div className="pt-2 mt-1 border-t border-white/[0.08] flex items-center justify-between px-1 text-[10.5px] text-[#75818D]">
                    <span>Dataset</span>
                    <button
                      type="button"
                      onClick={() => onToggleIncludeSample(!includeSample)}
                      className="text-[#78A9E8] hover:text-[#F2F4F6] font-medium"
                    >
                      {includeSample ? 'All (incl. demo)' : 'User only'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => {
              setMapFocusEventId(null);
              setFitTrigger((n) => n + 1);
            }}
            title="Fit all events in view"
            aria-label="Fit all events in view"
            className="rl-glass inline-flex items-center gap-1.5 px-2.5 py-2 text-[11.5px] font-medium text-[#A6B0BA] hover:text-[#F2F4F6] hover:bg-[#1B232C] rounded-lg transition-colors whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fit</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            title="Refresh operational data"
            aria-label="Refresh operational data"
            className="rl-glass p-2 text-[#A6B0BA] hover:text-[#F2F4F6] hover:bg-[#1B232C] rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#78A9E8]' : ''}`} />
          </button>
        </div>

        {/* Floating Left Contextual Intelligence Deck (Desktop) */}
        <AnimatePresence>
          {railOpen && (
            <motion.aside
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="hidden lg:flex flex-col absolute top-[76px] left-4 bottom-4 w-[312px] z-[420]"
            >
              <FloatingPanel className="flex flex-col h-full overflow-hidden">
                {railContent}
              </FloatingPanel>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Floating Right Selected-Feature Detail Drawer (Desktop) */}
        <AnimatePresence>
          {selectedFeature && (
            <motion.aside
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="hidden lg:block absolute top-[62px] right-4 z-[425] w-[320px] max-h-[calc(100%-210px)] overflow-y-auto"
            >
              <FloatingPanel strong>{selectedDetailCard}</FloatingPanel>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Floating Bottom Operational Timeline + Legend (Desktop) */}
        <div
          className={`hidden lg:flex flex-col gap-2 absolute bottom-4 right-4 z-[415] transition-[left] duration-150 ${
            railOpen ? 'left-[340px]' : 'left-4'
          }`}
        >
          <div className="flex items-center justify-between gap-3 px-1 pointer-events-none">
            <div className="rl-glass inline-flex items-center gap-3.5 px-3 py-1 rounded-lg text-[10.5px] text-[#A6B0BA]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full border border-[#FF555B] bg-[#FF555B]/30" />
                Active event
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#65C58A]" />
                Verified
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#F2A65A]" />
                Pending
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#FF555B]" />
                Disputed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full border border-[#78A9E8] bg-[#141A21]" />
                Infra
              </span>
              {includeSample && summary.sampleRecordCount > 0 && (
                <span className="pl-2.5 border-l border-white/[0.1] text-[#F2A65A]/85 font-mono">
                  Demo records labeled
                </span>
              )}
            </div>

            {cursorCoords && (
              <div className="rl-glass px-2.5 py-1 rounded-lg font-mono tabular-nums text-[10.5px] text-[#A6B0BA]">
                {formatCoords(cursorCoords.lat, cursorCoords.lng)}
              </div>
            )}
          </div>

          <OperationalTimeline
            items={overview.timeline}
            timezone={timezone}
            floating
            onSelectItem={handleTimelineSelect}
          />
        </div>

        {/* Empty map message when user filters out all events */}
        {overview.events.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-[410]">
            <div className="rl-glass-strong pointer-events-auto rounded-xl px-6 py-5 text-center max-w-sm">
              <div className="text-sm font-medium text-[#F2F4F6]">No mapped events</div>
              <p className="text-xs text-[#A6B0BA] mt-1">
                {includeSample
                  ? 'Create a disaster event to begin mapping reports and evidence.'
                  : 'Switch dataset filter to include demonstration scenarios or create your first event.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── MOBILE / TABLET ADAPTIVE FLOW (< lg) ── */}
      <div className="lg:hidden flex flex-col divide-y divide-white/[0.08] bg-[#0D1117]">
        {/* Compact responsive metric bar */}
        <div className="grid grid-cols-3 sm:grid-cols-6 divide-x divide-y sm:divide-y-0 divide-white/[0.07] bg-[#141A21]">
          {metricsStripItems.map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={m.onClick}
              className="px-3 py-2.5 text-left hover:bg-white/[0.03]"
            >
              <div className="text-[10px] text-[#75818D]">{m.label}</div>
              <div
                className={`font-display text-lg font-light tabular-nums mt-0.5 ${m.tone}`}
              >
                {m.value}
              </div>
            </button>
          ))}
        </div>

        {/* Mobile selected feature detail panel */}
        {selectedFeature && (
          <div className="bg-[#141A21] border-b border-white/[0.08]">{selectedDetailCard}</div>
        )}

        {/* Mobile contextual deck */}
        <div className="bg-[#141A21] max-h-[420px] flex flex-col overflow-hidden">
          {railContent}
        </div>

        {/* Mobile timeline */}
        <OperationalTimeline
          items={overview.timeline}
          timezone={timezone}
          onSelectItem={handleTimelineSelect}
        />
      </div>
    </div>
  );
}
