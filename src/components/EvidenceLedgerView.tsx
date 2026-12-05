import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Lock,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  EVIDENCE_TYPES,
  EVIDENCE_TYPE_LABELS,
  RELIABILITY_TIER_LABELS,
  SOURCE_TYPE_LABELS,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_LABELS,
  type DisasterEvent,
  type EvidenceRecord,
  type SourceRecord,
  type VerificationStatus,
} from '../../shared/types.ts';
import { api, ClientApiError } from '../lib/api.ts';
import {
  formatCoords,
  formatShortTime,
  formatTimestamp,
  getSafeExternalUrl,
  truncateHash,
} from '../lib/format.ts';
import { SampleMarker, VerificationLabel } from './StatusIndicators.tsx';
import { EmptyState, SectionHeader, SegmentedTabs } from './ui/WorkspacePrimitives.tsx';

interface EvidenceLedgerViewProps {
  events: DisasterEvent[];
  sources: SourceRecord[];
  evidenceList: EvidenceRecord[];
  selectedEvidenceId: string | null;
  timezone: string;
  onSelectEvidence: (id: string | null) => void;
  onCreateEvidence: () => void;
  onOpenReport: (reportId: string) => void;
  onOpenEvent: (eventId: string) => void;
  onDataChanged: () => void;
}

/**
 * WORKSPACE C — EVIDENCE WORKSPACE
 * Split master-detail verification ledger with live search, immutable report
 * provenance, related-evidence links, structured claims, and revision history.
 */
export function EvidenceLedgerView({
  events,
  sources,
  evidenceList,
  selectedEvidenceId,
  timezone,
  onSelectEvidence,
  onCreateEvidence,
  onOpenReport,
  onOpenEvent,
  onDataChanged,
}: EvidenceLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const [detail, setDetail] = useState<EvidenceRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showFullReport, setShowFullReport] = useState(false);

  // Verification status transition form
  const [nextStatus, setNextStatus] = useState<VerificationStatus>('pending_verification');
  const [rationale, setRationale] = useState('');
  const [corroboratingIds, setCorroboratingIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  // Manual claim logging
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimText, setClaimText] = useState('');
  const [claimValue, setClaimValue] = useState('');
  const [claimUnit, setClaimUnit] = useState('');
  const [claimSaving, setClaimSaving] = useState(false);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setSaveMsg(null);
    setSaveErr(null);
    try {
      const rec = await api.getEvidence(id);
      setDetail(rec);
      setNextStatus(rec.verificationStatus);
      setRationale('');
      setCorroboratingIds([]);
      setShowFullReport(false);
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedEvidenceId) {
      void loadDetail(selectedEvidenceId);
    } else {
      setDetail(null);
    }
  }, [selectedEvidenceId, loadDetail]);

  const countsByStatus = useMemo(
    () =>
      evidenceList.reduce<Record<string, number>>((acc, item) => {
        acc[item.verificationStatus] = (acc[item.verificationStatus] || 0) + 1;
        return acc;
      }, {}),
    [evidenceList]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evidenceList.filter((ev) => {
      if (statusFilter !== 'all' && ev.verificationStatus !== statusFilter) return false;
      if (eventFilter !== 'all' && ev.eventId !== eventFilter) return false;
      if (typeFilter !== 'all' && ev.evidenceType !== typeFilter) return false;
      if (q) {
        return (
          ev.id.toLowerCase().includes(q) ||
          ev.title.toLowerCase().includes(q) ||
          ev.content.toLowerCase().includes(q) ||
          ev.source.name.toLowerCase().includes(q) ||
          ev.location.name.toLowerCase().includes(q) ||
          ev.reportId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [evidenceList, statusFilter, eventFilter, typeFilter, searchQuery]);

  const relatedEvidence = useMemo(() => {
    if (!detail) return [];
    return evidenceList
      .filter((item) => item.id !== detail.id && item.eventId === detail.eventId)
      .slice(0, 4);
  }, [detail, evidenceList]);

  const handleSaveVerification = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSaveMsg(null);
    setSaveErr(null);

    if (rationale.trim().length < 3) {
      setSaveErr('Enter a verification rationale (minimum 3 characters) for audit accountability.');
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateEvidence(detail.id, {
        verificationStatus: nextStatus,
        statusRationale: rationale.trim(),
        corroboratingSourceIds: corroboratingIds,
      });
      setDetail(updated);
      setRationale('');
      setCorroboratingIds([]);
      setSaveMsg('Verification record saved and appended to history and audit log.');
      onDataChanged();
    } catch (err) {
      setSaveErr(
        err instanceof ClientApiError ? err.message : 'Unable to update verification status.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddClaim = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || claimText.trim().length < 5) return;
    setClaimSaving(true);
    try {
      await api.addClaim(detail.id, {
        claimText: claimText.trim(),
        claimCategory: detail.evidenceType,
        quantitativeValue: claimValue.trim(),
        unit: claimUnit.trim(),
      });
      setClaimText('');
      setClaimValue('');
      setClaimUnit('');
      setClaimOpen(false);
      await loadDetail(detail.id);
      onDataChanged();
    } finally {
      setClaimSaving(false);
    }
  };

  const toggleCorroborating = (srcId: string) => {
    setCorroboratingIds((prev) =>
      prev.includes(srcId) ? prev.filter((id) => id !== srcId) : [...prev, srcId]
    );
  };

  const statusTabOptions = [
    { value: 'all' as const, label: 'All', count: evidenceList.length },
    ...VERIFICATION_STATUSES.map((st) => ({
      value: st,
      label: st === 'pending_verification' ? 'Pending' : VERIFICATION_STATUS_LABELS[st],
      count: countsByStatus[st] || 0,
    })),
  ];

  const sourceSafeUrl = detail ? getSafeExternalUrl(detail.source.contactOrUrl) : null;

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-[1540px] w-full mx-auto">
      <SectionHeader
        title="Evidence Ledger"
        subtitle="Workspace C — Source-attributed ledger preserving immutable origin report content, verification rationale, structured claims, and full modification history."
        action={
          <button
            type="button"
            onClick={onCreateEvidence}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log evidence</span>
          </button>
        }
      />

      {/* Filter & search toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#75818D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter evidence by title, ID, source, location..."
              className="rl-input w-full pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter evidence by event"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="rl-input px-2.5 py-1.5 text-xs"
            >
              <option value="all">All events</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.code}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter evidence by type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rl-input px-2.5 py-1.5 text-xs"
            >
              <option value="all">All types</option>
              {EVIDENCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVIDENCE_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <SegmentedTabs
          compact
          options={statusTabOptions}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </div>

      {/* Master-Detail Split Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedEvidenceId ? 'xl:col-span-6' : 'xl:col-span-12'
          } rl-surface rounded-xl overflow-hidden`}
        >
          {filtered.length === 0 ? (
            <EmptyState
              title="No evidence records match these filters"
              description="Adjust your verification status or search filters, or log a new evidence record linked to an ingested report."
              action={
                <button
                  type="button"
                  onClick={onCreateEvidence}
                  className="px-3.5 py-2 text-xs font-medium bg-[#F2F4F6] text-[#0D1117] rounded-lg"
                >
                  Log evidence record
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[10.5px] text-[#75818D] bg-[#141A21]">
                    <th className="py-2.5 px-4 font-medium">ID</th>
                    <th className="py-2.5 px-4 font-medium">Evidence & source</th>
                    {!selectedEvidenceId && (
                      <th className="py-2.5 px-4 font-medium hidden md:table-cell">Location</th>
                    )}
                    <th className="py-2.5 px-4 font-medium">Verification</th>
                    <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filtered.map((rec) => {
                    const isSel = selectedEvidenceId === rec.id;
                    const rowDim =
                      rec.verificationStatus === 'outdated' ||
                      rec.verificationStatus === 'rejected';
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => onSelectEvidence(rec.id)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? 'bg-[#1B232C]' : 'hover:bg-white/[0.025]'
                        } ${rowDim ? 'opacity-65' : ''}`}
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-[#A6B0BA] whitespace-nowrap align-top">
                          <div className={isSel ? 'text-[#78A9E8]' : ''}>{rec.id}</div>
                          <div className="text-[10px] text-[#75818D] mt-0.5">{rec.eventCode}</div>
                        </td>
                        <td className="py-3 px-4 max-w-md align-top">
                          <div
                            className={`font-medium text-[#F2F4F6] leading-snug ${
                              rec.verificationStatus === 'outdated'
                                ? 'line-through decoration-[#5C6773]'
                                : ''
                            }`}
                          >
                            {rec.title}
                          </div>
                          <div className="text-[11px] text-[#75818D] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
                            <span className="text-[#A6B0BA]">{rec.source.name}</span>
                            <span aria-hidden="true">·</span>
                            <span>{EVIDENCE_TYPE_LABELS[rec.evidenceType]}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{rec.reportId}</span>
                            {rec.isSample && (
                              <>
                                <span aria-hidden="true">·</span>
                                <SampleMarker />
                              </>
                            )}
                          </div>
                        </td>
                        {!selectedEvidenceId && (
                          <td className="py-3 px-4 hidden md:table-cell align-top whitespace-nowrap">
                            <div className="text-[#A6B0BA]">{rec.location.name}</div>
                            <div className="text-[10.5px] font-mono tabular-nums text-[#75818D]">
                              {formatCoords(rec.location.latitude, rec.location.longitude)}
                            </div>
                          </td>
                        )}
                        <td className="py-3 px-4 whitespace-nowrap align-top">
                          <VerificationLabel status={rec.verificationStatus} compact />
                          <div className="text-[10px] font-mono tabular-nums text-[#75818D] mt-1">
                            {rec.historyCount ?? 1} rev
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-[#75818D] text-right whitespace-nowrap align-top">
                          {formatShortTime(rec.observedAt, timezone)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Contextual Evidence Detail Panel */}
        {selectedEvidenceId && (
          <aside className="xl:col-span-6 rl-surface rounded-xl p-5 space-y-5 text-xs xl:sticky xl:top-16 xl:max-h-[calc(100vh-88px)] xl:overflow-y-auto">
            {detailLoading && !detail ? (
              <div className="py-16 flex items-center justify-center text-[#75818D] gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#78A9E8]" />
                <span>Loading provenance record...</span>
              </div>
            ) : !detail ? (
              <EmptyState compact title="Evidence record could not be loaded" />
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#75818D]">
                      <span className="font-mono text-[#A6B0BA]">{detail.id}</span>
                      <span aria-hidden="true">·</span>
                      <VerificationLabel status={detail.verificationStatus} />
                      <span aria-hidden="true">·</span>
                      <span>{EVIDENCE_TYPE_LABELS[detail.evidenceType]}</span>
                      {detail.isSample && (
                        <>
                          <span aria-hidden="true">·</span>
                          <SampleMarker />
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-base font-medium text-[#F2F4F6] leading-snug">
                      {detail.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectEvidence(null)}
                    aria-label="Close evidence inspector"
                    className="p-1.5 text-[#75818D] hover:text-[#F2F4F6] rounded-lg hover:bg-white/[0.06] shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {detail.verificationStatus !== 'verified' && (
                  <div className="px-3.5 py-2.5 bg-[#0D1117] border border-[#F2A65A]/30 rounded-lg flex items-start gap-2.5 text-[11.5px] text-[#F2A65A]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      <strong className="font-medium">Not confirmed fact.</strong> Current status is{' '}
                      {VERIFICATION_STATUS_LABELS[detail.verificationStatus]}. Corroborate with
                      independent sources before citing in operational orders or public advisories.
                    </span>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[11px] text-[#75818D]">Evidence summary</div>
                  <p className="text-[12.5px] text-[#F2F4F6]/90 leading-relaxed">
                    {detail.content}
                  </p>
                  {detail.statusRationale && (
                    <div className="text-[11.5px] text-[#75818D] pt-0.5">
                      Latest rationale:{' '}
                      <span className="text-[#A6B0BA]">{detail.statusRationale}</span>
                    </div>
                  )}
                </div>

                {/* Immutable Origin Report Provenance */}
                <div className="bg-[#0D1117] border border-white/[0.08] rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#F2F4F6]">
                      <Lock className="w-3 h-3 text-[#78A9E8]" />
                      Original source report (immutable)
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenReport(detail.reportId)}
                      className="font-mono text-[#78A9E8] hover:text-[#F2F4F6] transition-colors"
                    >
                      {detail.reportId} →
                    </button>
                  </div>

                  {detail.excerptFromReport && (
                    <blockquote className="text-[11px] font-mono text-[#A6B0BA] leading-relaxed bg-[#141A21] border border-white/[0.06] rounded-lg p-3">
                      &ldquo;{detail.excerptFromReport}&rdquo;
                    </blockquote>
                  )}

                  {detail.reportRawContent && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowFullReport((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#A6B0BA] hover:text-[#F2F4F6]"
                      >
                        {showFullReport ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {showFullReport
                            ? 'Hide full original report'
                            : 'Inspect full verbatim report text'}
                        </span>
                      </button>
                      {showFullReport && (
                        <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-[11.5px] text-[#A6B0BA] bg-[#141A21] border border-white/[0.06] rounded-lg p-3 max-h-44 overflow-y-auto leading-relaxed">
                          {detail.reportRawContent}
                        </pre>
                      )}
                    </div>
                  )}

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 pt-2.5 border-t border-white/[0.07] text-[11px]">
                    <div>
                      <dt className="text-[#75818D]">Source</dt>
                      <dd className="text-[#F2F4F6] mt-0.5">{detail.source.name}</dd>
                      <dd className="text-[#75818D]">
                        {SOURCE_TYPE_LABELS[detail.source.sourceType]} ·{' '}
                        {RELIABILITY_TIER_LABELS[detail.source.reliabilityTier]}
                      </dd>
                      {sourceSafeUrl && (
                        <dd className="mt-1">
                          <a
                            href={sourceSafeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#78A9E8] hover:text-[#F2F4F6]"
                          >
                            <span>Source link</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </dd>
                      )}
                    </div>
                    <div>
                      <dt className="text-[#75818D]">Event & Integrity Hash</dt>
                      <dd className="mt-0.5">
                        <button
                          type="button"
                          onClick={() => onOpenEvent(detail.eventId)}
                          className="font-mono text-[#78A9E8] hover:text-[#F2F4F6]"
                        >
                          {detail.eventCode}
                        </button>
                      </dd>
                      <dd
                        className="font-mono text-[#75818D] text-[10.5px] mt-0.5"
                        title={detail.reportContentHash}
                      >
                        SHA-256 {truncateHash(detail.reportContentHash)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#75818D]">Observed at</dt>
                      <dd className="font-mono tabular-nums text-[#F2F4F6] mt-0.5">
                        {formatTimestamp(detail.observedAt, timezone)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#75818D]">Geographic context</dt>
                      <dd className="text-[#F2F4F6] mt-0.5">
                        {detail.location.name}, {detail.location.country}
                      </dd>
                      <dd className="font-mono tabular-nums text-[#75818D] text-[10.5px]">
                        {formatCoords(detail.location.latitude, detail.location.longitude)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Update Verification Status */}
                <form
                  onSubmit={handleSaveVerification}
                  className="pt-4 border-t border-white/[0.08] space-y-3"
                >
                  <div className="font-medium text-[#F2F4F6]">Update verification status</div>

                  {saveMsg && (
                    <div className="p-2.5 bg-[#65C58A]/10 border border-[#65C58A]/30 rounded-lg text-[11px] text-[#65C58A]">
                      {saveMsg}
                    </div>
                  )}
                  {saveErr && (
                    <div className="p-2.5 bg-[#FF555B]/10 border border-[#FF555B]/30 rounded-lg text-[11px] text-[#FF555B]">
                      {saveErr}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {VERIFICATION_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setNextStatus(st)}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                          nextStatus === st
                            ? 'bg-[#222C36] border-[#78A9E8]/70'
                            : 'bg-[#0D1117] border-white/[0.07] hover:border-white/[0.15]'
                        }`}
                      >
                        <VerificationLabel status={st} compact />
                      </button>
                    ))}
                  </div>

                  <div>
                    <label
                      htmlFor="ver-rationale"
                      className="block text-[11px] text-[#A6B0BA] mb-1"
                    >
                      Verification rationale *
                    </label>
                    <textarea
                      id="ver-rationale"
                      required
                      minLength={3}
                      rows={2}
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                      placeholder="Document why this status is assigned (corroborating telemetry, missing imagery, contradiction, superseded bulletin)..."
                      className="rl-input w-full px-3 py-2 text-xs leading-relaxed"
                    />
                  </div>

                  {sources.length > 0 && (
                    <div>
                      <div className="text-[11px] text-[#75818D] mb-1.5">
                        Corroborating sources (optional)
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                        {sources.map((src) => {
                          const checked = corroboratingIds.includes(src.id);
                          return (
                            <button
                              key={src.id}
                              type="button"
                              onClick={() => toggleCorroborating(src.id)}
                              className={`px-2 py-1 text-[11px] rounded-md border transition-colors ${
                                checked
                                  ? 'bg-[#78A9E8]/15 border-[#78A9E8]/60 text-[#F2F4F6]'
                                  : 'bg-[#0D1117] border-white/[0.07] text-[#A6B0BA] hover:text-[#F2F4F6]'
                              }`}
                            >
                              {src.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white disabled:opacity-50 rounded-lg transition-colors"
                    >
                      {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Record verification update</span>
                    </button>
                  </div>
                </form>

                {/* Structured Extracted Claims */}
                <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#F2F4F6]">
                      Extracted claims ({detail.claims?.length ?? 0})
                    </span>
                    <button
                      type="button"
                      onClick={() => setClaimOpen((v) => !v)}
                      className="text-[11px] text-[#78A9E8] hover:text-[#F2F4F6] font-medium"
                    >
                      {claimOpen ? 'Cancel' : '+ Add manual claim'}
                    </button>
                  </div>

                  {claimOpen && (
                    <form
                      onSubmit={handleAddClaim}
                      className="p-3 bg-[#0D1117] border border-white/[0.08] rounded-lg space-y-2"
                    >
                      <input
                        type="text"
                        required
                        minLength={5}
                        value={claimText}
                        onChange={(e) => setClaimText(e.target.value)}
                        placeholder="Atomic factual claim stated in the source..."
                        className="rl-input w-full px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={claimValue}
                          onChange={(e) => setClaimValue(e.target.value)}
                          placeholder="Value (opt.)"
                          className="rl-input w-28 px-2.5 py-1 text-xs font-mono"
                        />
                        <input
                          type="text"
                          value={claimUnit}
                          onChange={(e) => setClaimUnit(e.target.value)}
                          placeholder="Unit (opt.)"
                          className="rl-input flex-1 px-2.5 py-1 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={claimSaving}
                          className="px-3 py-1 bg-[#F2F4F6] text-[#0D1117] font-medium rounded-md text-[11px]"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  )}

                  {detail.claims && detail.claims.length > 0 ? (
                    <ul className="divide-y divide-white/[0.06] border border-white/[0.07] rounded-lg bg-[#0D1117]">
                      {detail.claims.map((c) => (
                        <li key={c.id} className="px-3.5 py-2.5 text-[11.5px]">
                          <div className="text-[#F2F4F6]">{c.claimText}</div>
                          <div className="text-[#75818D] font-mono text-[10.5px] mt-0.5 flex flex-wrap gap-x-2">
                            <span>{c.id}</span>
                            {c.quantitativeValue && (
                              <span className="text-[#78A9E8]">
                                {c.quantitativeValue} {c.unit}
                              </span>
                            )}
                            <span>· {c.extractionMethod}</span>
                            <span>· {c.status}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-[#75818D]">
                      No structured claims logged yet. Automated cross-source claim extraction &
                      contradiction detection connect here in Stage 2.
                    </p>
                  )}
                </div>

                {/* Related Evidence on Same Event */}
                {relatedEvidence.length > 0 && (
                  <div className="pt-4 border-t border-white/[0.08] space-y-2">
                    <div className="font-medium text-[#F2F4F6]">
                      Related evidence ({detail.eventCode})
                    </div>
                    <div className="divide-y divide-white/[0.06] border border-white/[0.07] rounded-lg bg-[#0D1117]">
                      {relatedEvidence.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => onSelectEvidence(rel.id)}
                          className="w-full text-left px-3.5 py-2 hover:bg-white/[0.03] flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-[11.5px] text-[#F2F4F6] truncate">{rel.title}</div>
                            <div className="text-[10.5px] font-mono text-[#75818D]">
                              {rel.id} · {rel.source.name}
                            </div>
                          </div>
                          <VerificationLabel status={rel.verificationStatus} compact />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Append-only Verification History */}
                <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-xs text-[#F2F4F6]">
                      Verification history ({detail.verificationHistory?.length ?? 0})
                    </span>
                    <span className="text-[#75818D] font-mono tabular-nums">
                      Created {formatShortTime(detail.createdAt, timezone)}
                    </span>
                  </div>

                  <div className="divide-y divide-white/[0.06] border border-white/[0.07] rounded-lg bg-[#0D1117]">
                    {(detail.verificationHistory ?? []).map((h) => (
                      <div key={h.id} className="px-3.5 py-2.5 text-[11px] space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[#A6B0BA]">
                            {h.previousStatus ? (
                              <>
                                <span className="text-[#75818D]">
                                  {VERIFICATION_STATUS_LABELS[h.previousStatus]}
                                </span>
                                <span className="text-white/25" aria-hidden="true">→</span>
                              </>
                            ) : (
                              <span className="text-[#75818D]">Initialized as</span>
                            )}
                            <VerificationLabel status={h.newStatus} compact />
                          </div>
                          <span className="font-mono tabular-nums text-[10.5px] text-[#75818D]">
                            {formatTimestamp(h.createdAt, timezone)}
                          </span>
                        </div>
                        <p className="text-[#A6B0BA] leading-relaxed">{h.rationale}</p>
                        <div className="text-[#75818D] text-[10.5px]">
                          {h.verifierName} · {h.verifierRole}
                          {h.corroboratingSourceIds.length > 0 && (
                            <span className="font-mono text-[#A6B0BA]">
                              {' '}· Corroborated by {h.corroboratingSourceIds.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
