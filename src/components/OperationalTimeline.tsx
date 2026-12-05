import { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { TimelineItem } from '../../shared/types.ts';
import { formatShortTime } from '../lib/format.ts';
import { SampleMarker } from './StatusIndicators.tsx';

interface OperationalTimelineProps {
  items: TimelineItem[];
  timezone?: string;
  onSelectItem?: (item: TimelineItem) => void;
}

const KIND_LABELS: Record<TimelineItem['kind'] | 'all', string> = {
  all: 'All',
  event: 'Events',
  report: 'Reports',
  evidence: 'Evidence',
  verification: 'Verified',
  gap: 'Gaps',
  alert: 'Alerts',
};

function kindColor(item: TimelineItem): string {
  if (item.kind === 'evidence') {
    if (item.status === 'verified') return 'bg-emerald-400';
    if (item.status === 'disputed') return 'bg-rose-400';
    if (item.status === 'pending_verification') return 'bg-amber-400';
    if (item.status === 'outdated') return 'bg-slate-600';
    return 'bg-slate-400';
  }
  if (item.kind === 'event') return 'bg-rose-500';
  if (item.kind === 'report') return 'bg-sky-400';
  if (item.kind === 'gap') return 'bg-amber-400';
  if (item.kind === 'alert') return 'bg-rose-400';
  return 'bg-slate-400';
}

export function OperationalTimeline({
  items,
  timezone = 'UTC',
  onSelectItem,
}: OperationalTimelineProps) {
  const [filter, setFilter] = useState<'all' | 'event' | 'report' | 'evidence' | 'gap' | 'alert'>('all');
  const [activeId, setActiveId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const list = filter === 'all' ? items : items.filter((i) => i.kind === filter);
    return [...list].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  }, [items, filter]);

  const activeItem = useMemo(() => {
    if (!filtered.length) return null;
    if (activeId) {
      const found = filtered.find((i) => i.id === activeId);
      if (found) return found;
    }
    return filtered[filtered.length - 1];
  }, [filtered, activeId]);

  const { minTs, span } = useMemo(() => {
    if (!filtered.length) return { minTs: 0, span: 1 };
    const times = filtered.map((i) => Date.parse(i.timestamp));
    const min = Math.min(...times);
    const max = Math.max(...times);
    return { minTs: min, span: Math.max(max - min, 1000 * 60 * 30) };
  }, [filtered]);

  return (
    <div className="bg-[#0d1522] border-t border-slate-800/90 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-slate-200 tracking-wide">
            Operational Timeline
          </h3>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {filtered.length} entries
          </span>
        </div>

        <div className="flex items-center gap-0.5 bg-[#080d16] p-0.5 rounded-md border border-slate-800/80 overflow-x-auto">
          {(['all', 'event', 'report', 'evidence', 'gap', 'alert'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                filter === k
                  ? 'bg-[#162236] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-4 text-xs text-slate-500 text-center">
          No chronological entries match this filter.
        </div>
      ) : (
        <>
          {/* Proportional horizontal scrubber track */}
          <div className="relative h-10 flex items-center px-2">
            <div className="absolute left-2 right-2 h-px bg-slate-700/80" />
            {filtered.map((item, idx) => {
              const t = Date.parse(item.timestamp);
              const rawPct = ((t - minTs) / span) * 100;
              // Keep first/last dots inside bounds
              const pct = filtered.length === 1 ? 50 : Math.max(1.5, Math.min(98.5, rawPct));
              const isSelected = activeItem?.id === item.id;
              const verticalOffset = (idx % 3) * 6 - 6;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveId(item.id)}
                  title={`${formatShortTime(item.timestamp, timezone)} — ${item.title}`}
                  style={{
                    left: `${pct}%`,
                    transform: `translate(-50%, ${verticalOffset}px)`,
                  }}
                  className={`absolute w-3 h-3 rounded-full border border-[#080d16] transition-transform cursor-pointer ${kindColor(item)} ${
                    isSelected ? 'ring-2 ring-sky-400 scale-125 z-20' : 'opacity-85 hover:opacity-100 hover:scale-110 z-10'
                  }`}
                  aria-label={`${item.kind}: ${item.title}`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 mb-2 px-1">
            <span>{formatShortTime(filtered[0].timestamp, timezone)}</span>
            <span>{formatShortTime(filtered[filtered.length - 1].timestamp, timezone)}</span>
          </div>

          {activeItem && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/70 text-xs">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-mono tabular-nums text-slate-300">
                    {formatShortTime(activeItem.timestamp, timezone)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{activeItem.kind}</span>
                  {activeItem.status && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{activeItem.status.replace('_', ' ')}</span>
                    </>
                  )}
                  {activeItem.isSample && (
                    <>
                      <span aria-hidden="true">·</span>
                      <SampleMarker />
                    </>
                  )}
                </div>
                <div className="text-slate-100 font-medium truncate mt-0.5">
                  {activeItem.title}
                </div>
              </div>

              {onSelectItem && (
                <button
                  type="button"
                  onClick={() => onSelectItem(activeItem)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-sky-300 hover:text-sky-200 bg-sky-500/10 hover:bg-sky-500/20 rounded transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Open</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
