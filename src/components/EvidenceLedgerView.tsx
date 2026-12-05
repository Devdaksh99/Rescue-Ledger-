import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Plus,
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
  truncateHash,
} from '../lib/format.ts';
import { SampleMarker, VerificationLabel } from './StatusIndicators.tsx';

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
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const [detail, setDetail] = useState<EvidenceRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showFullReport, setShowFullReport] = useState(false);

  // Verification transition form
  const [nextStatus, setNextStatus] = useState<VerificationStatus>('pending_verification');
  const [rationale, setRationale] = useState('');
  const [corroboratingIds, setCorroboratingIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  // Add manual claim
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

  const countsByStatus = evidenceList.reduce<Record<string, number>>((acc, item) => {
    acc[item.verificationStatus] = (acc[item.verificationStatus] || 0) + 1;
    return acc;
  }, {});

  const filtered = evidenceList.filter((ev) => {
    if (statusFilter !== 'all' && ev.verificationStatus !== statusFilter) return false;
    if (eventFilter !== 'all' && ev.eventId !== eventFilter) return false;
    if (typeFilter !== 'all' && ev.evidenceType !== typeFilter) return false;
    return true;
  });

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
      setSaveErr(err instanceof ClientApiError ? err.message : 'Unable to update verification status.');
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

  return (
    <div className="p-4 lg:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-100">Evidence Ledger</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Source-linked evidence records with immutable report provenance, explicit verification statuses, and full change history.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateEvidence}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-md transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Log Evidence</span>
        </button>
      </div>

      {/* Verification status filter tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-0.5 bg-[#0d1522] p-0.5 rounded-md border border-slate-800 overflow-x-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
              statusFilter === 'all'
                ? 'bg-[#162236] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All <span className="font-mono tabular-nums text-slate-500 ml-1">{evidenceList.length}</span>
          </button>
          {VERIFICATION_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-[#162236] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {st === 'pending_verification' ? 'Pending' : VERIFICATION_STATUS_LABELS[st]}
              <span className="font-mono tabular-nums text-slate-500 ml-1">
                {countsByStatus[st] || 0}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter evidence by event"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="bg-[#0d1522] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200"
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
            className="bg-[#0d1522] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200"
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

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedEvidenceId ? 'xl:col-span-6' : 'xl:col-span-12'
          } border border-slate-800/90 rounded-md bg-[#0d1522] overflow-x-auto`}
        >
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400 space-y-3">
              <p>No evidence records match the selected verification filters.</p>
              <button
                type="button"
                onClick={onCreateEvidence}
                className="px-3.5 py-2 bg-sky-400 text-slate-950 font-semibold rounded-md"
              >
                Log evidence record
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400 bg-[#0b121e]">
                  <th className="py-2.5 px-4 font-medium">ID</th>
                  <th className="py-2.5 px-4 font-medium">Evidence & source</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Observed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/75">
                {filtered.map((rec) => {
                  const isSel = selectedEvidenceId === rec.id;
                  const rowDim = rec.verificationStatus === 'outdated' || rec.verificationStatus === 'rejected';
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => onSelectEvidence(rec.id)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-[#162236]' : 'hover:bg-[#111b2c]'
                      } ${rowDim ? 'opacity-70' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap align-top">
                        <div>{rec.id}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{rec.eventCode}</div>
                      </td>
                      <td className="py-3 px-4 max-w-md align-top">
                        <div
                          className={`font-medium text-slate-100 leading-snug ${
                            rec.verificationStatus === 'outdated' ? 'line-through decoration-slate-600' : ''
                          }`}
                        >
                          {rec.title}
                        </div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
                          <span>{rec.source.name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{EVIDENCE_TYPE_LABELS[rec.evidenceType]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-500">{rec.reportId}</span>
                          {rec.isSample && (
                            <>
                              <span aria-hidden="true">·</span>
                              <SampleMarker />
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap align-top">
                        <VerificationLabel status={rec.verificationStatus} compact />
                        <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-1">
                          {rec.historyCount ?? 1} rev
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-slate-400 text-right whitespace-nowrap align-top">
                        {formatShortTime(rec.observedAt, timezone)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Full Provenance & Verification Inspector */}
        {selectedEvidenceId && (
          <aside className="xl:col-span-6 border border-slate-800 rounded-md bg-[#0d1522] p-5 space-y-5 text-xs">
            {detailLoading && !detail ? (
              <div className="py-12 flex items-center justify-center text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                <span>Loading provenance record...</span>
              </div>
            ) : !detail ? (
              <div className="py-8 text-center text-slate-400">
                Evidence record could not be loaded.
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span className="font-mono text-slate-200">{detail.id}</span>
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
                    <h2 className="text-base font-semibold text-slate-100 leading-snug">
                      {detail.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectEvidence(null)}
                    aria-label="Close evidence inspector"
                    className="p-1 text-slate-400 hover:text-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Explicit guardrail notice for non-verified evidence */}
                {detail.verificationStatus !== 'verified' && (
                  <div className="px-3.5 py-2.5 bg-[#080d16] border border-amber-800/60 rounded-md flex items-start gap-2.5 text-[11px] text-amber-200/90">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Not confirmed fact.</strong> Current status is{' '}
                      <span className="underline underline-offset-2">
                        {VERIFICATION_STATUS_LABELS[detail.verificationStatus]}
                      </span>
                      . Verify with independent sources before citing in operational orders or public advisories.
                    </span>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-slate-400">Evidence summary</div>
                  <p className="text-slate-200 leading-relaxed">{detail.content}</p>
                  {detail.statusRationale && (
                    <div className="text-[11px] text-slate-400 pt-1">
                      Latest rationale: <span className="text-slate-200">{detail.statusRationale}</span>
                    </div>
                  )}
                </div>

                {/* Original report provenance */}
                <div className="bg-[#080d16] border border-slate-800 rounded-md p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                      <Lock className="w-3 h-3 text-sky-400" />
                      Original report provenance
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenReport(detail.reportId)}
                      className="font-mono text-sky-400 hover:text-sky-300"
                    >
                      {detail.reportId} →
                    </button>
                  </div>

                  {detail.excerptFromReport && (
                    <blockquote className="text-[11px] font-mono text-slate-300 leading-relaxed bg-[#0d1522] border border-slate-800/80 rounded p-2.5">
                      &ldquo;{detail.excerptFromReport}&rdquo;
                    </blockquote>
                  )}

                  {detail.reportRawContent && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowFullReport((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
                      >
                        {showFullReport ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>{showFullReport ? 'Hide full original report' : 'Inspect full immutable report text'}</span>
                      </button>
                      {showFullReport && (
                        <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-[11px] text-slate-300 bg-[#0d1522] border border-slate-800 rounded p-2.5 max-h-44 overflow-y-auto leading-relaxed">
                          {detail.reportRawContent}
                        </pre>
                      )}
                    </div>
                  )}

                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-slate-800/80 text-[11px]">
                    <div>
                      <dt className="text-slate-500">Source</dt>
                      <dd className="text-slate-200">{detail.source.name}</dd>
                      <dd className="text-slate-400">
                        {SOURCE_TYPE_LABELS[detail.source.sourceType]} · {RELIABILITY_TIER_LABELS[detail.source.reliabilityTier]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Event & Integrity Hash</dt>
                      <dd>
                        <button
                          type="button"
                          onClick={() => onOpenEvent(detail.eventId)}
                          className="font-mono text-sky-400 hover:text-sky-300"
                        >
                          {detail.eventCode}
                        </button>
                      </dd>
                      <dd className="font-mono text-slate-500" title={detail.reportContentHash}>
                        SHA-256 {truncateHash(detail.reportContentHash)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Observed at</dt>
                      <dd className="font-mono tabular-nums text-slate-200">
                        {formatTimestamp(detail.observedAt, timezone)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Geographic context</dt>
                      <dd className="text-slate-200">
                        {detail.location.name}, {detail.location.country}
                      </dd>
                      <dd className="font-mono tabular-nums text-slate-400">
                        {formatCoords(detail.location.latitude, detail.location.longitude)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Update Verification Status Form */}
                <form
                  onSubmit={handleSaveVerification}
                  className="pt-4 border-t border-slate-800 space-y-3"
                >
                  <div className="font-semibold text-slate-200">Update Verification Status</div>

                  {saveMsg && (
                    <div className="p-2.5 bg-emerald-950/40 border border-emerald-800/70 rounded text-[11px] text-emerald-200">
                      {saveMsg}
                    </div>
                  )}
                  {saveErr && (
                    <div className="p-2.5 bg-rose-950/40 border border-rose-800/70 rounded text-[11px] text-rose-200">
                      {saveErr}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {VERIFICATION_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setNextStatus(st)}
                        className={`px-2.5 py-2 rounded-md border text-left transition-colors ${
                          nextStatus === st
                            ? 'bg-[#162236] border-sky-400/80'
                            : 'bg-[#080d16] border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <VerificationLabel status={st} compact />
                      </button>
                    ))}
                  </div>

                  <div>
                    <label htmlFor="ver-rationale" className="block text-[11px] text-slate-400 mb-1">
                      Verification rationale / reviewer note *
                    </label>
                    <textarea
                      id="ver-rationale"
                      required
                      minLength={3}
                      rows={2}
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                      placeholder="Document why this status is assigned (corroborating telemetry, missing imagery, contradiction, superseded bulletin)..."
                      className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100 leading-relaxed"
                    />
                  </div>

                  {sources.length > 0 && (
                    <div>
                      <div className="text-[11px] text-slate-400 mb-1.5">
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
                              className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                                checked
                                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                                  : 'bg-[#080d16] border-slate-800 text-slate-400 hover:text-slate-200'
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
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-60 rounded-md transition-colors"
                    >
                      {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Record Verification Update</span>
                    </button>
                  </div>
                </form>

                {/* Structured Extracted Claims (Manual now; Stage 2 AI-ready) */}
                <div className="pt-4 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">
                      Extracted Claims ({detail.claims?.length ?? 0})
                    </span>
                    <button
                      type="button"
                      onClick={() => setClaimOpen((v) => !v)}
                      className="text-[11px] text-sky-400 hover:text-sky-300 font-medium"
                    >
                      {claimOpen ? 'Cancel' : '+ Add manual claim'}
                    </button>
                  </div>

                  {claimOpen && (
                    <form
                      onSubmit={handleAddClaim}
                      className="p-3 bg-[#080d16] border border-slate-800 rounded-md space-y-2"
                    >
                      <input
                        type="text"
                        required
                        minLength={5}
                        value={claimText}
                        onChange={(e) => setClaimText(e.target.value)}
                        placeholder="Atomic factual claim stated in the source..."
                        className="w-full bg-[#0d1522] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={claimValue}
                          onChange={(e) => setClaimValue(e.target.value)}
                          placeholder="Value (opt.)"
                          className="w-28 bg-[#0d1522] border border-slate-700 rounded px-2.5 py-1 text-xs font-mono text-slate-100"
                        />
                        <input
                          type="text"
                          value={claimUnit}
                          onChange={(e) => setClaimUnit(e.target.value)}
                          placeholder="Unit (opt.)"
                          className="flex-1 bg-[#0d1522] border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-100"
                        />
                        <button
                          type="submit"
                          disabled={claimSaving}
                          className="px-3 py-1 bg-sky-400 text-slate-950 font-semibold rounded text-[11px]"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  )}

                  {detail.claims && detail.claims.length > 0 ? (
                    <ul className="divide-y divide-slate-800/70 border border-slate-800/80 rounded-md bg-[#080d16]">
                      {detail.claims.map((c) => (
                        <li key={c.id} className="px-3 py-2 text-[11px]">
                          <div className="text-slate-200">{c.claimText}</div>
                          <div className="text-slate-500 font-mono mt-0.5 flex flex-wrap gap-x-2">
                            <span>{c.id}</span>
                            {c.quantitativeValue && (
                              <span className="text-sky-300">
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
                    <p className="text-[11px] text-slate-500">
                      No structured claims logged yet. Automated cross-source claim extraction & contradiction detection connect here in Stage 2.
                    </p>
                  )}
                </div>

                {/* Append-only Verification & Modification History */}
                <div className="pt-4 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-xs text-slate-200">
                      Creation & Modification History ({detail.verificationHistory?.length ?? 0})
                    </span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      Created {formatShortTime(detail.createdAt, timezone)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-800/70 border border-slate-800/80 rounded-md bg-[#080d16]">
                    {(detail.verificationHistory ?? []).map((h) => (
                      <div key={h.id} className="px-3 py-2.5 text-[11px] space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-slate-300">
                            {h.previousStatus ? (
                              <>
                                <span className="text-slate-500">
                                  {VERIFICATION_STATUS_LABELS[h.previousStatus]}
                                </span>
                                <span className="text-slate-600" aria-hidden="true">→</span>
                              </>
                            ) : (
                              <span className="text-slate-500">Initialized as</span>
                            )}
                            <VerificationLabel status={h.newStatus} compact />
                          </div>
                          <span className="font-mono tabular-nums text-slate-500">
                            {formatTimestamp(h.createdAt, timezone)}
                          </span>
                        </div>
                        <p className="text-slate-300 leading-relaxed">{h.rationale}</p>
                        <div className="text-slate-500">
                          {h.verifierName} · {h.verifierRole}
                          {h.corroboratingSourceIds.length > 0 && (
                            <span className="font-mono text-slate-400">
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
