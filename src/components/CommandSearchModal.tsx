import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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

  const totalMatches = results
    ? results.events.length +
      results.reports.length +
      results.evidence.length +
      results.sources.length +
      results.assessments.length +
      results.infrastructure.length
    : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-[1000] bg-black/65 backdrop-blur-[3px] flex items-start justify-center pt-[10vh] px-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Global workspace search"
        >
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-2xl bg-[#141A21] border border-white/[0.12] rounded-xl shadow-[0_24px_64px_rgba(0,0,0,0.8)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
              <Search className="w-4 h-4 text-[#75818D] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search events, codes, reports, evidence IDs, sources, locations..."
                className="w-full bg-transparent text-sm text-[#F2F4F6] placeholder:text-[#616D79] focus:outline-none"
              />
              {loading && <Loader2 className="w-4 h-4 text-[#78A9E8] animate-spin shrink-0" />}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="text-[#75818D] hover:text-[#F2F4F6] p-1 rounded-md hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto divide-y divide-white/[0.06]">
              {error && <div className="p-4 text-xs text-[#FF555B]">{error}</div>}

              {!query.trim() && (
                <div className="p-6 text-xs text-[#75818D] space-y-2">
                  <p className="text-[#A6B0BA] font-medium">Search across connected entities</p>
                  <p className="leading-relaxed">
                    Query by disaster event code, locality, verification status (
                    <span className="font-mono text-[#F2F4F6]">disputed</span>,{' '}
                    <span className="font-mono text-[#F2F4F6]">verified</span>), source name, or
                    verbatim report text.
                  </p>
                </div>
              )}

              {query.trim() && results && totalMatches === 0 && !loading && (
                <div className="p-10 text-center text-xs text-[#75818D]">
                  No records matched &ldquo;{query}&rdquo;.
                </div>
              )}

              {results && results.events.length > 0 && (
                <div className="p-2">
                  <div className="px-2.5 py-1 text-[10.5px] font-medium text-[#75818D]">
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
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.05] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F2F4F6] truncate">{ev.name}</div>
                        <div className="text-[11px] text-[#75818D] flex items-center gap-2 mt-0.5">
                          <span className="font-mono">{ev.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {ev.location.name}, {ev.location.country}
                          </span>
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
                        <ArrowRight className="w-3.5 h-3.5 text-[#75818D]" />
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results && results.evidence.length > 0 && (
                <div className="p-2">
                  <div className="px-2.5 py-1 text-[10.5px] font-medium text-[#75818D]">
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
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.05] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F2F4F6] truncate">
                          {rec.title}
                        </div>
                        <div className="text-[11px] text-[#75818D] flex items-center gap-2 mt-0.5">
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
                  <div className="px-2.5 py-1 text-[10.5px] font-medium text-[#75818D]">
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
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.05] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F2F4F6] truncate">
                          {rpt.title}
                        </div>
                        <div className="text-[11px] text-[#75818D] flex items-center gap-2 mt-0.5">
                          <span className="font-mono">{rpt.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{rpt.source.name}</span>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#75818D] shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {results && results.assessments.length > 0 && (
                <div className="p-2">
                  <div className="px-2.5 py-1 text-[10.5px] font-medium text-[#75818D]">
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
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.05] transition-colors"
                    >
                      <div className="text-xs font-medium text-[#F2F4F6] truncate">{a.title}</div>
                      <div className="text-[11px] text-[#75818D] mt-0.5">
                        {a.eventCode} · {a.status.replace('_', ' ')} · {a.ownerName}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {results && results.infrastructure.length > 0 && (
                <div className="p-2">
                  <div className="px-2.5 py-1 text-[10.5px] font-medium text-[#75818D]">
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
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.05] transition-colors"
                    >
                      <div className="text-xs font-medium text-[#F2F4F6] truncate">{inf.name}</div>
                      <div className="text-[11px] text-[#75818D] mt-0.5">
                        {inf.assetType.replace('_', ' ')} · {inf.operationalStatus} ·{' '}
                        {inf.location.name}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
