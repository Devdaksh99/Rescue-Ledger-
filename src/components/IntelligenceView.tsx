import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Info,
  Layers,
  RefreshCw,
} from 'lucide-react';
import {
  DISASTER_TYPE_LABELS,
  RELIABILITY_TIER_LABELS,
  type DisasterEvent,
  type EventWorkspacePayload,
  type EvidenceRecord,
  type ReportRecord,
  type SourceRecord,
} from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatShortTime, formatTimestamp } from '../lib/format.ts';
import { ForecastHorizonChart, ObservationCadenceChart } from './ForecastChart.tsx';
import { EventStatusLabel, SampleMarker, SeverityLabel } from './StatusIndicators.tsx';
import {
  EmptyState,
  ErrorState,
  IntelligenceMetric,
  LoadingState,
  SectionHeader,
} from './ui/WorkspacePrimitives.tsx';

interface IntelligenceViewProps {
  events: DisasterEvent[];
  reports: ReportRecord[];
  evidence: EvidenceRecord[];
  sources: SourceRecord[];
  selectedEventId: string;
  timezone: string;
  aiProviderConfigured: boolean;
  onSelectEventScope: (eventId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenArchitecture: () => void;
}

const ENGINE_SLOTS = [
  {
    name: 'Tropical Cyclone & Surge Ensemble',
    inputs: 'Track guidance, central pressure, coastal tide gauges',
    stage: 'Stage 2',
  },
  {
    name: 'Hydrological Basin Discharge',
    inputs: 'Upstream gauge levels, rainfall radar, catchment saturation',
    stage: 'Stage 2',
  },
  {
    name: 'Seismic & Tsunami Arrival',
    inputs: 'Moment-tensor solutions, aftershock decay, DART buoys',
    stage: 'Stage 2',
  },
  {
    name: 'Wildfire Spread & Thermal Anomaly',
    inputs: 'Orbital hotspot passes, fuel moisture, wind vectors',
    stage: 'Stage 3',
  },
] as const;

/**
 * WORKSPACE B — INTELLIGENCE WORKSPACE
 * Clean analytical view separating observed database records from model forecast
 * records and honestly signaling when predictive models are not yet connected.
 */
export function IntelligenceView({
  events,
  reports,
  evidence,
  sources,
  selectedEventId,
  timezone,
  aiProviderConfigured,
  onSelectEventScope,
  onOpenEvent,
  onOpenArchitecture,
}: IntelligenceViewProps) {
  const [focusedId, setFocusedId] = useState<string>(selectedEventId || events[0]?.id || '');
  const [workspace, setWorkspace] = useState<EventWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedEventId) {
      setFocusedId(selectedEventId);
    } else if (!focusedId && events[0]?.id) {
      setFocusedId(events[0].id);
    }
  }, [selectedEventId, events, focusedId]);

  const loadWorkspace = useCallback(async (id: string) => {
    if (!id) {
      setWorkspace(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const ws = await api.getEventWorkspace(id);
      setWorkspace(ws);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load event intelligence');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (focusedId) {
      void loadWorkspace(focusedId);
    } else {
      setWorkspace(null);
    }
  }, [focusedId, loadWorkspace]);

  const scopedReports = workspace ? workspace.reports : reports;
  const scopedEvidence = workspace ? workspace.evidence : evidence;
  const forecasts = workspace?.forecasts ?? [];
  const evaluations = workspace?.modelEvaluations ?? [];

  const tierCounts = sources.reduce<Record<string, number>>((acc, s) => {
    acc[s.reliabilityTier] = (acc[s.reliabilityTier] || 0) + 1;
    return acc;
  }, {});

  const verifiedCount = scopedEvidence.filter((e) => e.verificationStatus === 'verified').length;
  const uncertainCount = scopedEvidence.filter(
    (e) =>
      e.verificationStatus === 'pending_verification' ||
      e.verificationStatus === 'unreviewed' ||
      e.verificationStatus === 'disputed'
  ).length;

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-[1440px] w-full mx-auto">
      <SectionHeader
        title="Hazard & Forecast Intelligence"
        subtitle="Workspace B — Separates historical observed records from stored forecast issuances and tracks predictive model readiness across System A."
        action={
          <div className="flex items-center gap-2">
            <select
              aria-label="Select event for intelligence view"
              value={focusedId}
              onChange={(e) => {
                setFocusedId(e.target.value);
                onSelectEventScope(e.target.value);
              }}
              className="rl-input px-3 py-1.5 text-xs min-w-[210px] max-w-[300px]"
            >
              {events.length === 0 ? (
                <option value="">No events available</option>
              ) : (
                events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.code} — {ev.name}
                  </option>
                ))
              )}
            </select>
            {focusedId && (
              <button
                type="button"
                onClick={() => void loadWorkspace(focusedId)}
                aria-label="Refresh intelligence"
                className="p-2 bg-[#141A21] hover:bg-[#1B232C] border border-white/[0.08] rounded-lg text-[#A6B0BA] hover:text-[#F2F4F6] transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#78A9E8]' : ''}`} />
              </button>
            )}
          </div>
        }
      />

      {/* Transparent data integrity notice */}
      <div className="px-4 py-3 rounded-xl bg-[#141A21] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-[11.5px] text-[#A6B0BA]">
        <div className="flex items-start sm:items-center gap-2.5">
          <Info className="w-4 h-4 text-[#78A9E8] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Live predictive models (<span className="text-[#F2F4F6]">Hazard Intelligence Engine</span>) are not yet connected in Stage 1. Visualizations below display stored database records only — no accuracy scores or probabilities are synthesized.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenArchitecture}
          className="text-[#78A9E8] hover:text-[#F2F4F6] font-medium whitespace-nowrap inline-flex items-center gap-1"
        >
          <span>System A roadmap</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {error && <ErrorState message={error} onRetry={() => void loadWorkspace(focusedId)} />}

      {loading && !workspace ? (
        <LoadingState rows={4} />
      ) : events.length === 0 ? (
        <div className="rl-surface rounded-xl">
          <EmptyState
            title="No disaster events available"
            description="Create a disaster event or enable demonstration records to inspect forecast horizons and observed cadence."
          />
        </div>
      ) : (
        <>
          {/* Selected event hazard summary bar */}
          {workspace && (
            <div className="rl-surface rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-[#78A9E8]">{workspace.event.code}</span>
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <span className="font-medium text-[#F2F4F6]">{workspace.event.name}</span>
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <span className="text-[#A6B0BA]">
                    {DISASTER_TYPE_LABELS[workspace.event.disasterType]}
                  </span>
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <EventStatusLabel status={workspace.event.status} />
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <SeverityLabel severity={workspace.event.severity} />
                  {workspace.event.isSample && (
                    <>
                      <span className="text-white/20" aria-hidden="true">·</span>
                      <SampleMarker />
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenEvent(workspace.event.id)}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#78A9E8] hover:text-[#F2F4F6]"
                >
                  <span>Open event workspace</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]">
                <div className="px-5 py-4">
                  <IntelligenceMetric
                    label="Observed reports"
                    value={scopedReports.length}
                    sub="immutable raw"
                    tone="info"
                  />
                </div>
                <div className="px-5 py-4">
                  <IntelligenceMetric
                    label="Verified evidence"
                    value={verifiedCount}
                    sub={`of ${scopedEvidence.length} records`}
                    tone="verified"
                  />
                </div>
                <div className="px-5 py-4">
                  <IntelligenceMetric
                    label="Uncertain / disputed"
                    value={uncertainCount}
                    sub="requires review"
                    tone={uncertainCount > 0 ? 'warning' : 'muted'}
                  />
                </div>
                <div className="px-5 py-4">
                  <IntelligenceMetric
                    label="Stored forecasts"
                    value={forecasts.length}
                    sub={forecasts.length > 0 ? 'model records' : 'not connected'}
                    tone={forecasts.length > 0 ? 'default' : 'muted'}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Primary analytical grid: Observed Cadence vs Forecast Horizon */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <section className="xl:col-span-7 rl-surface rounded-xl p-5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                    Observed Ingestion & Verification Cadence
                  </h2>
                  <p className="text-[11px] text-[#75818D] mt-0.5">
                    Historical observations grouped by observation date (UTC).
                  </p>
                </div>
                <span className="text-[10.5px] font-mono text-[#65C58A]">Observed data</span>
              </div>

              <ObservationCadenceChart
                reports={scopedReports}
                evidence={scopedEvidence}
                timezone={timezone}
              />
            </section>

            <section className="xl:col-span-5 rl-surface rounded-xl p-5 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                    Forecast Validity Horizons
                  </h2>
                  <p className="text-[11px] text-[#75818D] mt-0.5">
                    Time spans and spread notes from stored forecast records.
                  </p>
                </div>
                <span className="text-[10.5px] font-mono text-[#78A9E8]">Model output</span>
              </div>

              {forecasts.length > 0 ? (
                <div className="flex-1 flex flex-col justify-center">
                  <ForecastHorizonChart forecasts={forecasts} timezone={timezone} />
                </div>
              ) : (
                <div className="flex-1 rounded-lg border border-dashed border-white/[0.1] bg-[#0D1117]/50 flex items-center justify-center">
                  <EmptyState
                    compact
                    title="No forecast model connected"
                    description="No forecast records are linked to this event. Automated RescuePredict ensemble time series and uncertainty bands arrive in Stage 2."
                  />
                </div>
              )}
            </section>
          </div>

          {/* Forecast Issuances & Data Quality / Source Provenance */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <section className="xl:col-span-7 rl-surface rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                  Stored Forecast Issuances ({forecasts.length})
                </h2>
                <span className="text-[11px] text-[#75818D]">Model provenance</span>
              </div>

              {forecasts.length === 0 ? (
                <EmptyState
                  compact
                  title="No model comparison data available"
                  description="Inter-model comparison and disagreement intelligence (Capabilities 2 & 4) will populate here once forecasts are ingested."
                />
              ) : (
                <div className="divide-y divide-white/[0.06] text-xs">
                  {forecasts.map((f) => (
                    <div key={f.id} className="p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[#78A9E8]">{f.id}</span>
                          <span className="text-white/20" aria-hidden="true">·</span>
                          <span className="text-[#F2F4F6] font-medium">{f.modelName}</span>
                          {f.isSample && (
                            <>
                              <span className="text-white/20" aria-hidden="true">·</span>
                              <SampleMarker />
                            </>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-[#75818D]">
                          Issued {formatShortTime(f.issuedAt, timezone)}
                        </span>
                      </div>
                      <div className="text-[12.5px] font-medium text-[#F2F4F6]">
                        {f.hazardMetric}
                      </div>
                      <p className="text-[#A6B0BA] leading-relaxed">{f.summary}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#75818D] pt-1">
                        <span>Source: {f.sourceName || f.sourceId}</span>
                        <span aria-hidden="true">·</span>
                        <span>Area: {f.locationName || f.locationId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#F2A65A]/90">
                          Uncertainty: {f.confidenceBand || 'Not supplied'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="xl:col-span-5 space-y-5">
              {/* Source reliability distribution (Data Quality Indicator) */}
              <div className="rl-surface rounded-xl p-5 space-y-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                    Source Reliability Composition
                  </h2>
                  <span className="font-mono text-[11px] tabular-nums text-[#75818D]">
                    {sources.length} sources
                  </span>
                </div>

                {sources.length === 0 ? (
                  <p className="text-[11.5px] text-[#75818D]">No sources registered yet.</p>
                ) : (
                  <div className="space-y-3">
                    {(
                      [
                        ['tier_1_primary', '#65C58A'],
                        ['tier_2_corroborated', '#78A9E8'],
                        ['tier_3_unverified', '#F2A65A'],
                        ['unknown', '#75818D'],
                      ] as const
                    ).map(([tier, hex]) => {
                      const count = tierCounts[tier] || 0;
                      const pct = sources.length ? (count / sources.length) * 100 : 0;
                      return (
                        <div key={tier} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#A6B0BA]">{RELIABILITY_TIER_LABELS[tier]}</span>
                            <span className="font-mono tabular-nums text-[#F2F4F6]">{count}</span>
                          </div>
                          <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              style={{ width: `${pct}%`, backgroundColor: hex }}
                              className="h-full rounded-full transition-[width] duration-200"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Model evaluations */}
              <div className="rl-surface rounded-xl overflow-hidden text-xs">
                <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                  <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                    Model Evaluations ({evaluations.length})
                  </h2>
                  <span className="text-[11px] text-[#75818D]">Capability 17</span>
                </div>
                {evaluations.length === 0 ? (
                  <div className="p-5 text-[11.5px] text-[#75818D]">
                    No post-event replay or calibration metrics recorded for this event.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {evaluations.map((ev) => (
                      <div key={ev.id} className="p-4 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-[#F2F4F6]">{ev.modelName}</span>
                          <span className="font-mono text-[#75818D]">
                            {formatTimestamp(ev.evaluatedAt, timezone).slice(0, 12)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#78A9E8]">{ev.evaluationMetric}</div>
                        <p className="text-[11.5px] text-[#A6B0BA] leading-relaxed">{ev.notes}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Hazard Intelligence Engine Architecture Slots */}
          <section className="rl-surface rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#78A9E8]" />
                <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                  Hazard Intelligence Engine — Model Slots
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#75818D]">
                <Activity className="w-3.5 h-3.5" />
                <span>
                  Server AI key: {aiProviderConfigured ? 'Configured (standby)' : 'Not configured'}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-white/[0.06] text-xs">
              {ENGINE_SLOTS.map((slot) => (
                <div key={slot.name} className="p-4 space-y-1.5">
                  <div className="text-[12px] font-medium text-[#F2F4F6]">{slot.name}</div>
                  <p className="text-[11px] text-[#75818D] leading-relaxed">
                    Inputs: {slot.inputs}
                  </p>
                  <div className="pt-1 text-[10.5px] font-mono text-[#75818D]">
                    Not connected · Planned {slot.stage}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
