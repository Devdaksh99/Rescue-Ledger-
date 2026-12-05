import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react';
import type { TimelineItem } from '../../shared/types.ts';
import { formatShortTime } from '../lib/format.ts';
import { SampleMarker } from './StatusIndicators.tsx';
import { SegmentedTabs } from './ui/WorkspacePrimitives.tsx';

interface OperationalTimelineProps {
  items: TimelineItem[];
  timezone?: string;
  floating?: boolean;
  defaultCollapsed?: boolean;
  onSelectItem?: (item: TimelineItem) => void;
}

const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'event', label: 'Events' },
  { value: 'report', label: 'Reports' },
  { value: 'evidence', label: 'Evidence' },
  { value: 'gap', label: 'Gaps' },
  { value: 'alert', label: 'Alerts' },
] as const;

function kindDotColor(item: TimelineItem): string {
  if (item.kind === 'evidence') {
    if (item.status === 'verified') return 'bg-[#65C58A]';
    if (item.status === 'disputed') return 'bg-[#FF555B]';
    if (item.status === 'pending_verification') return 'bg-[#F2A65A]';
    if (item.status === 'outdated') return 'bg-[#5C6773]';
    return 'bg-[#A6B0BA]';
  }
  if (item.kind === 'event') return 'bg-[#FF555B]';
  if (item.kind === 'report') return 'bg-[#78A9E8]';
  if (item.kind === 'gap') return 'bg-[#F2A65A]';
  if (item.kind === 'alert') return 'bg-[#FF555B]';
  return 'bg-[#A6B0BA]';
}

export function OperationalTimeline({
  items,
  timezone = 'UTC',
  floating = false,
  defaultCollapsed = false,
  onSelectItem,
}: OperationalTimelineProps) {
  const [filter, setFilter] = useState<'all' | 'event' | 'report' | 'evidence' | 'gap' | 'alert'>(
    'all'
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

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

  const wrapperClass = floating
    ? 'rl-glass rounded-xl px-4 py-2.5'
    : 'bg-[#141A21] border-t border-white/[0.08] px-4 lg:px-5 py-3';

  return (
    <div className={wrapperClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => floating && setCollapsed((c) => !c)}
            className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#F2F4F6] ${
              floating ? 'hover:text-white cursor-pointer' : 'cursor-default'
            }`}
          >
            <span>Timeline</span>
            <span className="font-mono text-[10.5px] tabular-nums text-[#75818D]">
              {filtered.length}
            </span>
            {floating &&
              (collapsed ? (
                <ChevronUp className="w-3.5 h-3.5 text-[#75818D]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[#75818D]" />
              ))}
          </button>

          {collapsed && activeItem && (
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#A6B0BA] truncate min-w-0 pl-2 border-l border-white/[0.1]">
              <span className="font-mono tabular-nums text-[#75818D] shrink-0">
                {formatShortTime(activeItem.timestamp, timezone)}
              </span>
              <span className="truncate">{activeItem.title}</span>
            </div>
          )}
        </div>

        {!collapsed && (
          <SegmentedTabs
            compact
            options={FILTER_OPTIONS}
            value={filter}
            onChange={(v) => setFilter(v)}
          />
        )}
      </div>

      {!collapsed && (
        <div className="mt-2">
          {filtered.length === 0 ? (
            <div className="py-3 text-[11.5px] text-[#75818D] text-center">
              No chronological entries match this filter.
            </div>
          ) : (
            <>
              <div className="relative h-8 flex items-center px-2">
                <div className="absolute left-2 right-2 h-px bg-white/[0.12]" />
                {filtered.map((item, idx) => {
                  const t = Date.parse(item.timestamp);
                  const rawPct = ((t - minTs) / span) * 100;
                  const pct = filtered.length === 1 ? 50 : Math.max(1.5, Math.min(98.5, rawPct));
                  const isSelected = activeItem?.id === item.id;
                  const verticalOffset = (idx % 3) * 5 - 5;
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
                      className={`absolute w-2.5 h-2.5 rounded-full border border-[#0D1117] transition-transform cursor-pointer ${kindDotColor(
                        item
                      )} ${
                        isSelected
                          ? 'ring-2 ring-[#78A9E8] scale-125 z-20'
                          : 'opacity-85 hover:opacity-100 hover:scale-125 z-10'
                      }`}
                      aria-label={`${item.kind}: ${item.title}`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#75818D] px-1">
                <span>{formatShortTime(filtered[0].timestamp, timezone)}</span>
                <span>{formatShortTime(filtered[filtered.length - 1].timestamp, timezone)}</span>
              </div>

              {activeItem && (
                <div className="flex items-center justify-between gap-3 pt-2 mt-1.5 border-t border-white/[0.07] text-xs">
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${kindDotColor(activeItem)}`}
                      aria-hidden="true"
                    />
                    <span className="font-mono tabular-nums text-[11px] text-[#75818D] shrink-0">
                      {formatShortTime(activeItem.timestamp, timezone)}
                    </span>
                    <span className="text-[11px] text-[#A6B0BA] capitalize shrink-0 hidden sm:inline">
                      {activeItem.kind}
                    </span>
                    <span className="text-[#F2F4F6] text-[12px] font-medium truncate">
                      {activeItem.title}
                    </span>
                    {activeItem.isSample && (
                      <span className="hidden md:inline shrink-0">
                        <SampleMarker />
                      </span>
                    )}
                  </div>

                  {onSelectItem && (
                    <button
                      type="button"
                      onClick={() => onSelectItem(activeItem)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#78A9E8] hover:text-[#F2F4F6] hover:bg-white/[0.06] rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Inspect</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
