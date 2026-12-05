import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import type { AuditRecord, DisasterEvent } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatTimestamp } from '../lib/format.ts';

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

export function AuditLogView({
  events,
  timezone,
  onOpenEvent,
  onOpenEvidence,
  onOpenReport,
}: AuditLogViewProps) {
  const [entityType, setEntityType] = useState<string>('all');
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
    <div className="p-4 lg:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-100">
            Audit & Accountability Log
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Append-only server record of event creation, status changes, immutable report ingestions, and verification updates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#0d1522] hover:bg-[#162236] border border-slate-800 text-slate-200 rounded-md"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-400' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-0.5 bg-[#0d1522] p-0.5 rounded-md border border-slate-800 overflow-x-auto">
          {ENTITY_FILTERS.map((et) => (
            <button
              key={et}
              type="button"
              onClick={() => setEntityType(et)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded capitalize transition-colors whitespace-nowrap ${
                entityType === et
                  ? 'bg-[#162236] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {et}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter audit records by event"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          className="bg-[#0d1522] border border-slate-800 rounded-md px-3 py-1.5 text-xs text-slate-200"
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
        <div className="p-4 bg-rose-950/40 border border-rose-800/70 rounded-md text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="border border-slate-800/90 rounded-md bg-[#0d1522] overflow-hidden">
        {loading && records.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading audit trail...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No audit records match the active filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/75 text-xs">
            {records.map((rec) => {
              const isOpen = expandedId === rec.id;
              const hasDiff = Boolean(rec.beforeJson || rec.afterJson);
              const canJump =
                rec.entityType === 'event' ||
                rec.entityType === 'report' ||
                rec.entityType === 'evidence' ||
                Boolean(rec.eventId);

              return (
                <div key={rec.id} className="px-4 py-3 hover:bg-[#111b2c]/60 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {hasDiff ? (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : rec.id)}
                          className="mt-0.5 text-slate-500 hover:text-slate-200 shrink-0"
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
                        <div className="text-slate-100 leading-relaxed">{rec.summary}</div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono text-slate-400">{rec.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{rec.entityType}</span>
                          <span aria-hidden="true">·</span>
                          {canJump ? (
                            <button
                              type="button"
                              onClick={() => jumpToEntity(rec)}
                              className="font-mono text-sky-400 hover:text-sky-300"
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

                    <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap pl-5 sm:pl-0">
                      {formatTimestamp(rec.createdAt, timezone)}
                    </span>
                  </div>

                  {isOpen && hasDiff && (
                    <div className="mt-3 ml-5 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                      <div className="bg-[#080d16] border border-slate-800 rounded p-2.5">
                        <div className="text-slate-500 mb-1">Before snapshot</div>
                        <pre className="font-mono text-slate-300 whitespace-pre-wrap break-all">
                          {rec.beforeJson ? rec.beforeJson : 'null'}
                        </pre>
                      </div>
                      <div className="bg-[#080d16] border border-slate-800 rounded p-2.5">
                        <div className="text-slate-500 mb-1">After snapshot</div>
                        <pre className="font-mono text-sky-200/90 whitespace-pre-wrap break-all">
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
    </div>
  );
}
