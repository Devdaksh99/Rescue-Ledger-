import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Search, X } from 'lucide-react';
import type { SearchResultsPayload } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { EventStatusLabel, SampleMarker, VerificationLabel } from './StatusIndicators.tsx';

interface CommandSearchModalProps {
  open: boolean;
  includeSample: boolean;
  onClose: () => void;
  onOpenEvent: (eventId: string) => void;
  onOpenReport: (reportId: string) => void;
  onOpenEvidence: (evidenceId: string) => void;
}

export function CommandSearchModal({
  open,
  includeSample,
  onClose,
  onOpenEvent,
  onOpenReport,
  onOpenEvidence,
}: CommandSearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResultsPayload | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setQuery('');
      setResults(null);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const timer = setTimeout(async () => {
      try {
        const res = await api.search(trimmed, includeSample);
        if (!cancelled) setResults(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Search failed');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open, includeSample]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalMatches = results
    ? results.events.length +
      results.reports.length +
      results.evidence.length +
      results.sources.length +
      results.assessments.length +
      results.infrastructure.length
    : 0;

  return (
    <div
      className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-[2px] flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
    >
      <div
        className="w-full max-w-2xl bg-[#0d1522] border border-slate-700/90 rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events, codes, reports, evidence IDs, sources, locations..."
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          {loading && <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="text-slate-400 hover:text-slate-100 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-800/70">
          {error && (
            <div className="p-4 text-xs text-rose-400">{error}</div>
          )}

          {!query.trim() && (
            <div className="p-6 text-xs text-slate-400 space-y-2">
              <p className="text-slate-300 font-medium">Search across shared intelligence entities</p>
              <p>
                Query by disaster event code (e.g. <span className="font-mono text-slate-200">CYC-2026-014</span>),
                location (<span className="font-mono text-slate-200">Paradip</span>,{' '}
                <span className="font-mono text-slate-200">Mindanao</span>), verification status
                (<span className="font-mono text-slate-200">disputed</span>), source name, or report text.
              </p>
            </div>
          )}

          {query.trim() && results && totalMatches === 0 && !loading && (
            <div className="p-8 text-center text-xs text-slate-400">
              No records matched &ldquo;{query}&rdquo;.
            </div>
          )}

          {results && results.events.length > 0 && (
            <div className="p-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Disaster Events ({results.events.length})
              </div>
              {results.events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    onOpenEvent(ev.id);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded hover:bg-slate-800/70 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100 truncate">{ev.name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className="font-mono">{ev.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.location.name}, {ev.location.country}</span>
                      {ev.isSample && (
                        <>
                          <span aria-hidden="true">·</span>
                          <SampleMarker />
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <EventStatusLabel status={ev.status} />
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {results && results.evidence.length > 0 && (
            <div className="p-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Evidence Ledger ({results.evidence.length})
              </div>
              {results.evidence.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    onOpenEvidence(rec.id);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded hover:bg-slate-800/70 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100 truncate">{rec.title}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className="font-mono">{rec.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{rec.source.name}</span>
                    </div>
                  </div>
                  <VerificationLabel status={rec.verificationStatus} compact />
                </button>
              ))}
            </div>
          )}

          {results && results.reports.length > 0 && (
            <div className="p-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Ingested Reports ({results.reports.length})
              </div>
              {results.reports.map((rpt) => (
                <button
                  key={rpt.id}
                  type="button"
                  onClick={() => {
                    onOpenReport(rpt.id);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded hover:bg-slate-800/70 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100 truncate">{rpt.title}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span className="font-mono">{rpt.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{rpt.source.name}</span>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {results && results.assessments.length > 0 && (
            <div className="p-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Information Gaps & Assessments ({results.assessments.length})
              </div>
              {results.assessments.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onOpenEvent(a.eventId);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded hover:bg-slate-800/70 transition-colors"
                >
                  <div className="text-xs font-medium text-slate-100 truncate">{a.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {a.eventCode} · {a.status.replace('_', ' ')} · {a.ownerName}
                  </div>
                </button>
              ))}
            </div>
          )}

          {results && results.infrastructure.length > 0 && (
            <div className="p-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500">
                Infrastructure Assets ({results.infrastructure.length})
              </div>
              {results.infrastructure.map((inf) => (
                <button
                  key={inf.id}
                  type="button"
                  onClick={() => {
                    if (inf.eventId) onOpenEvent(inf.eventId);
                    onClose();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded hover:bg-slate-800/70 transition-colors"
                >
                  <div className="text-xs font-medium text-slate-100 truncate">{inf.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {inf.assetType.replace('_', ' ')} · {inf.operationalStatus} · {inf.location.name}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
