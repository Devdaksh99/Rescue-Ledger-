import { useMemo, useState } from 'react';
import type { EvidenceRecord, ForecastRecord, ReportRecord } from '../../shared/types.ts';
import { formatShortTime } from '../lib/format.ts';

interface ObservationBucket {
  key: string;
  label: string;
  reports: number;
  verified: number;
  pending: number;
  disputed: number;
  outdated: number;
}

/**
 * Clean minimalist dark-graphite SVG chart plotting ONLY real database
 * observation timestamps (ingested reports and evidence records grouped by day).
 * Never plots synthetic curves or fabricated metrics.
 */
export function ObservationCadenceChart({
  reports,
  evidence,
  timezone = 'UTC',
}: {
  reports: ReportRecord[];
  evidence: EvidenceRecord[];
  timezone?: string;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const buckets = useMemo<ObservationBucket[]>(() => {
    const map = new Map<string, ObservationBucket>();
    const fmt = (iso: string) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return null;
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone === 'Local' ? undefined : timezone,
        month: 'short',
        day: '2-digit',
      }).format(d);
      return { key, label };
    };

    const touch = (iso: string) => {
      const info = fmt(iso);
      if (!info) return null;
      if (!map.has(info.key)) {
        map.set(info.key, {
          key: info.key,
          label: info.label,
          reports: 0,
          verified: 0,
          pending: 0,
          disputed: 0,
          outdated: 0,
        });
      }
      return map.get(info.key)!;
    };

    for (const r of reports) {
      const b = touch(r.observationAt);
      if (b) b.reports += 1;
    }
    for (const ev of evidence) {
      const b = touch(ev.observedAt);
      if (!b) continue;
      if (ev.verificationStatus === 'verified') b.verified += 1;
      else if (
        ev.verificationStatus === 'pending_verification' ||
        ev.verificationStatus === 'unreviewed'
      ) {
        b.pending += 1;
      } else if (
        ev.verificationStatus === 'disputed' ||
        ev.verificationStatus === 'rejected'
      ) {
        b.disputed += 1;
      } else {
        b.outdated += 1;
      }
    }

    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [reports, evidence, timezone]);

  if (buckets.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-[#75818D]">
        No observed report or evidence timestamps recorded in this scope yet.
      </div>
    );
  }

  const maxCount = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.reports, b.verified + b.pending + b.disputed + b.outdated))
  );
  const width = 620;
  const height = 196;
  const padLeft = 34;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotW = plotW / buckets.length;
  const barW = Math.min(26, Math.max(10, slotW * 0.28));

  const yTicks = Array.from(new Set([0, Math.ceil(maxCount / 2), maxCount]));
  const hovered = buckets.find((b) => b.key === hoveredKey) ?? buckets[buckets.length - 1];

  return (
    <div className="space-y-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[380px] h-48 block"
          role="img"
          aria-label="Observed report and evidence record counts by date"
        >
          {/* Hairline horizontal gridlines */}
          {yTicks.map((tick) => {
            const y = padTop + plotH - (tick / maxCount) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#75818D"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {buckets.map((b, idx) => {
            const cx = padLeft + slotW * idx + slotW / 2;
            const rptH = (b.reports / maxCount) * plotH;
            const rptY = padTop + plotH - rptH;

            // Stacked evidence verification bar
            let cursorY = padTop + plotH;
            const segments = [
              { count: b.verified, color: '#65C58A' },
              { count: b.pending, color: '#F2A65A' },
              { count: b.disputed, color: '#FF555B' },
              { count: b.outdated, color: '#5C6773' },
            ];

            const isActive = hovered?.key === b.key;

            return (
              <g
                key={b.key}
                onMouseEnter={() => setHoveredKey(b.key)}
                onMouseLeave={() => setHoveredKey(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padLeft + slotW * idx + 2}
                  y={padTop - 4}
                  width={Math.max(4, slotW - 4)}
                  height={plotH + 8}
                  rx="4"
                  fill={isActive ? 'rgba(255,255,255,0.03)' : 'transparent'}
                />

                {/* Reports bar (observed ingestion) */}
                {b.reports > 0 && (
                  <rect
                    x={cx - barW - 2}
                    y={rptY}
                    width={barW}
                    height={rptH}
                    rx="2"
                    fill="#78A9E8"
                    fillOpacity={isActive ? 0.95 : 0.72}
                  />
                )}

                {/* Evidence stacked bar */}
                {segments.map((seg, sIdx) => {
                  if (seg.count <= 0) return null;
                  const segH = (seg.count / maxCount) * plotH;
                  cursorY -= segH;
                  return (
                    <rect
                      key={sIdx}
                      x={cx + 2}
                      y={cursorY}
                      width={barW}
                      height={segH}
                      rx="1.5"
                      fill={seg.color}
                      fillOpacity={isActive ? 1 : 0.85}
                    />
                  );
                })}

                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fill={isActive ? '#F2F4F6' : '#75818D'}
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Clean legend + interactive readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-[11px]">
        <div className="flex flex-wrap items-center gap-3.5 text-[#A6B0BA]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2 rounded-[1px] bg-[#78A9E8]" />
            Reports (observed)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2 rounded-[1px] bg-[#65C58A]" />
            Verified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2 rounded-[1px] bg-[#F2A65A]" />
            Pending / unreviewed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2 rounded-[1px] bg-[#FF555B]" />
            Disputed
          </span>
        </div>

        {hovered && (
          <div className="font-mono tabular-nums text-[10.5px] text-[#A6B0BA]">
            <span className="text-[#F2F4F6]">{hovered.label}:</span> {hovered.reports} rpt ·{' '}
            <span className="text-[#65C58A]">{hovered.verified} ver</span> ·{' '}
            <span className="text-[#F2A65A]">{hovered.pending} pend</span> ·{' '}
            <span className="text-[#FF555B]">{hovered.disputed} disp</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Clean forecast validity-horizon timeline visually distinguished with dashed
 * strokes so model forecasts are never confused with solid historical observations.
 */
export function ForecastHorizonChart({
  forecasts,
  timezone = 'UTC',
}: {
  forecasts: ForecastRecord[];
  timezone?: string;
}) {
  const bounds = useMemo(() => {
    if (forecasts.length === 0) return null;
    const allTs: number[] = [];
    for (const f of forecasts) {
      allTs.push(Date.parse(f.issuedAt), Date.parse(f.validFrom), Date.parse(f.validTo));
    }
    const valid = allTs.filter((t) => Number.isFinite(t));
    if (!valid.length) return null;
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    return { min, max, span: Math.max(max - min, 1000 * 60 * 60 * 6) };
  }, [forecasts]);

  if (!bounds || forecasts.length === 0) {
    return null;
  }

  const pct = (iso: string) => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return 0;
    return Math.max(0, Math.min(100, ((t - bounds.min) / bounds.span) * 100));
  };

  return (
    <div className="space-y-3">
      <div className="space-y-3">
        {forecasts.map((f) => {
          const left = pct(f.validFrom);
          const right = pct(f.validTo);
          const width = Math.max(4, right - left);
          const issuedPct = pct(f.issuedAt);

          return (
            <div key={f.id} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[#F2F4F6] font-medium">
                  {f.modelName}{' '}
                  <span className="text-[#75818D] font-normal">· {f.hazardMetric}</span>
                </span>
                <span className="font-mono tabular-nums text-[10.5px] text-[#75818D]">
                  {formatShortTime(f.validFrom, timezone)} → {formatShortTime(f.validTo, timezone)}
                </span>
              </div>
              <div className="relative h-6 rounded-md bg-[#0D1117] border border-white/[0.06] overflow-hidden">
                {/* Issued marker */}
                <div
                  style={{ left: `${issuedPct}%` }}
                  title={`Issued: ${formatShortTime(f.issuedAt, timezone)}`}
                  className="absolute top-1 bottom-1 w-px bg-[#A6B0BA]/70 z-10"
                />
                {/* Dashed forecast validity band */}
                <div
                  style={{ left: `${left}%`, width: `${width}%` }}
                  className="absolute top-1 bottom-1 rounded bg-[#78A9E8]/15 border border-dashed border-[#78A9E8]/70 flex items-center px-2 overflow-hidden"
                >
                  <span className="text-[10px] font-mono text-[#78A9E8] truncate">
                    {f.confidenceBand || 'Forecast window'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#75818D] pt-1 border-t border-white/[0.06]">
        <span>{formatShortTime(new Date(bounds.min).toISOString(), timezone)}</span>
        <span className="font-sans">Dashed bars denote model forecast horizons (not observations)</span>
        <span>{formatShortTime(new Date(bounds.max).toISOString(), timezone)}</span>
      </div>
    </div>
  );
}
