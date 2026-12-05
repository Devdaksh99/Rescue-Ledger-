import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import type { AuditRecord, DisasterEvent } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatTimestamp } from '../lib/format.ts';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  SectionHeader,
  SegmentedTabs,
} from './ui/WorkspacePrimitives.tsx';

interface AuditLogViewProps {
  events: DisasterEvent[];
  timezone: string;
  onOpenEvent: (eventId: string) => void;
  onOpenEvidence: (evidenceId: string) => void;
  onOpenReport: (reportId: string) => void;
}

const ENTITY_FILTERS = [
  'all',
  'event',
  'report',
  'evidence',
  'claim',
  'assessment',
  'source',
  'alert',
  'profile',
] as const;

type EntityFilter = (typeof ENTITY_FILTERS)[number];

export function AuditLogView({
  events,
  timezone,
  onOpenEvent,
  onOpenEvidence,
  onOpenReport,
}: AuditLogViewProps) {
  const [entityType, setEntityType] = useState<EntityFilter>('all');
  const [eventId, setEventId] = useState<string>('');
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listAudit({
        entityType: entityType === 'all' ? undefined : entityType,
        eventId: eventId || undefined,
        limit: 150,
      });
      setRecords(res.records);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit log');
    } finally {
      setLoading(false);
    }
  }, [entityType, eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const jumpToEntity = (rec: AuditRecord) => {
    if (rec.entityType === 'event') onOpenEvent(rec.entityId);
    else if (rec.entityType === 'report') onOpenReport(rec.entityId);
    else if (rec.entityType === 'evidence') onOpenEvidence(rec.entityId);
    else if (rec.eventId) onOpenEvent(rec.eventId);
  };

  return (
    <div className="p-5 lg:p-7 space-y-5 max-w-[1600px] mx-auto">
      <SectionHeader
        title="Audit & Accountability Log"
        subtitle="Append-only server record of event creation, status changes, immutable report ingestions, and verification updates."
        action={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B232C] hover:bg-[#222C36] border border-white/[0.08] text-[#F2F4F6] rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#78A9E8]' : 'text-[#A6B0BA]'}`} />
            <span>Refresh</span>
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <SegmentedTabs
          compact
          value={entityType}
          onChange={setEntityType}
          options={ENTITY_FILTERS.map((et) => ({
            value: et,
            label: et.charAt(0).toUpperCase() + et.slice(1),
          }))}
        />

        <select
          aria-label="Filter audit records by event"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          className="rl-input px-3 py-1.5 text-xs"
        >
          <option value="">All events</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.code} — {ev.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <ErrorState
          title="Unable to load audit trail"
          message={error}
          onRetry={() => void load()}
        />
      )}

      {!error && loading && records.length === 0 ? (
        <LoadingState rows={6} />
      ) : !error ? (
        <div className="rl-surface rounded-xl overflow-hidden">
          {records.length === 0 ? (
            <EmptyState
              title="No audit records match the active filters"
              description="Try clearing the entity type or event scope filter above."
            />
          ) : (
            <div className="divide-y divide-white/[0.06] text-xs">
              {records.map((rec) => {
                const isOpen = expandedId === rec.id;
                const hasDiff = Boolean(rec.beforeJson || rec.afterJson);
                const canJump =
                  rec.entityType === 'event' ||
                  rec.entityType === 'report' ||
                  rec.entityType === 'evidence' ||
                  Boolean(rec.eventId);

                return (
                  <div
                    key={rec.id}
                    className="px-4 py-3 hover:bg-[#1B232C]/55 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        {hasDiff ? (
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : rec.id)}
                            className="mt-0.5 text-[#75818D] hover:text-[#F2F4F6] shrink-0 transition-colors"
                            aria-label={isOpen ? 'Collapse state snapshot' : 'Expand state snapshot'}
                          >
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="w-3.5 shrink-0" />
                        )}

                        <div className="min-w-0">
                          <div className="text-[#F2F4F6] leading-relaxed">{rec.summary}</div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#75818D] mt-0.5">
                            <span className="font-mono text-[#A6B0BA]">{rec.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{rec.entityType}</span>
                            <span aria-hidden="true">·</span>
                            {canJump ? (
                              <button
                                type="button"
                                onClick={() => jumpToEntity(rec)}
                                className="font-mono text-[#78A9E8] hover:underline"
                              >
                                {rec.entityId}
                              </button>
                            ) : (
                              <span className="font-mono">{rec.entityId}</span>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>
                              {rec.actorName} ({rec.actorRole})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{rec.action}</span>
                          </div>
                        </div>
                      </div>

                      <span className="font-mono tabular-nums text-[11px] text-[#75818D] whitespace-nowrap pl-5 sm:pl-0">
                        {formatTimestamp(rec.createdAt, timezone)}
                      </span>
                    </div>

                    {isOpen && hasDiff && (
                      <div className="mt-3 ml-5 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                        <div className="bg-[#0D1117] border border-white/[0.07] rounded-lg p-3">
                          <div className="text-[#75818D] mb-1.5">Before snapshot</div>
                          <pre className="font-mono text-[#A6B0BA] whitespace-pre-wrap break-all leading-relaxed">
                            {rec.beforeJson ? rec.beforeJson : 'null'}
                          </pre>
                        </div>
                        <div className="bg-[#0D1117] border border-white/[0.07] rounded-lg p-3">
                          <div className="text-[#75818D] mb-1.5">After snapshot</div>
                          <pre className="font-mono text-[#78A9E8]/90 whitespace-pre-wrap break-all leading-relaxed">
                            {rec.afterJson ? rec.afterJson : 'null'}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
