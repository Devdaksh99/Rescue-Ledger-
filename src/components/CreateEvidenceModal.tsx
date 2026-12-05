import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import {
  EVIDENCE_TYPES,
  EVIDENCE_TYPE_LABELS,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_LABELS,
  type EvidenceRecord,
  type EvidenceType,
  type ReportRecord,
  type VerificationStatus,
} from '../../shared/types.ts';
import { api, ClientApiError } from '../lib/api.ts';
import { formatCoords, truncateHash } from '../lib/format.ts';

interface CreateEvidenceModalProps {
  open: boolean;
  reports: ReportRecord[];
  initialReportId?: string | null;
  onClose: () => void;
  onCreated: (record: EvidenceRecord) => void;
}

export function CreateEvidenceModal({
  open,
  reports,
  initialReportId,
  onClose,
  onCreated,
}: CreateEvidenceModalProps) {
  const [reportId, setReportId] = useState(initialReportId || reports[0]?.id || '');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('observation');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('unreviewed');
  const [statusRationale, setStatusRationale] = useState(
    'Initial ledger registration from source report; verification required before operational citation.'
  );
  const [claimText, setClaimText] = useState('');
  const [claimValue, setClaimValue] = useState('');
  const [claimUnit, setClaimUnit] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const chosenId = initialReportId || reports[0]?.id || '';
    setReportId(chosenId);
    const r = reports.find((item) => item.id === chosenId);
    if (r && initialReportId) {
      setTitle(r.title);
      setExcerpt(r.rawContent.slice(0, 320));
      setContent(r.rawContent.slice(0, 600));
    } else {
      setTitle('');
      setExcerpt('');
      setContent('');
    }
    setVerificationStatus('unreviewed');
    setClaimText('');
    setClaimValue('');
    setClaimUnit('');
    setError(null);
  }, [open, initialReportId, reports]);

  if (!open) return null;

  const selectedReport = reports.find((r) => r.id === reportId) ?? null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedReport) {
      setError('Select an ingested source report to preserve provenance.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        eventId: selectedReport.eventId,
        reportId: selectedReport.id,
        title: title.trim(),
        content: content.trim(),
        excerptFromReport: excerpt.trim(),
        evidenceType,
        verificationStatus,
        statusRationale: statusRationale.trim(),
      };
      if (claimText.trim().length >= 5) {
        payload.initialClaim = {
          claimText: claimText.trim(),
          claimCategory: evidenceType,
          quantitativeValue: claimValue.trim(),
          unit: claimUnit.trim(),
        };
      }
      const created = await api.createEvidence(payload);
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : 'Unable to create evidence record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create evidence record"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-[#0d1522] border border-slate-700/90 rounded-lg shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Log Evidence Record</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Inherits immutable source, event, observation timestamp, and coordinates from its origin report.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-rose-950/50 border border-rose-800/70 rounded-md text-rose-200">
              {error}
            </div>
          )}

          {reports.length === 0 ? (
            <div className="p-5 bg-[#080d16] border border-slate-800 rounded-md text-slate-300">
              Submit a report first before logging an evidence record. Every ledger entry must link back to a preserved source report.
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="evd-report" className="block text-slate-300 font-medium mb-1.5">
                  Source report reference *
                </label>
                <select
                  id="evd-report"
                  value={reportId}
                  onChange={(e) => setReportId(e.target.value)}
                  className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs text-slate-100"
                >
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id} · {r.eventCode} — {r.title}
                    </option>
                  ))}
                </select>
              </div>

              {selectedReport && (
                <div className="p-3 bg-[#080d16] border border-slate-800/90 rounded-md space-y-1 text-[11px] text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>Source: <strong className="text-slate-200 font-medium">{selectedReport.source.name}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatCoords(selectedReport.location.latitude, selectedReport.location.longitude)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">SHA-256 {truncateHash(selectedReport.contentHash)}</span>
                  </div>
                  <p className="text-slate-300 line-clamp-3 pt-1 leading-relaxed">
                    {selectedReport.rawContent}
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="evd-title" className="block text-slate-300 font-medium mb-1.5">
                  Evidence summary title *
                </label>
                <input
                  id="evd-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Concise factual statement of what is reported (avoid asserting unverified facts)"
                  className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="evd-type" className="block text-slate-300 font-medium mb-1.5">
                    Evidence type *
                  </label>
                  <select
                    id="evd-type"
                    value={evidenceType}
                    onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                    className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs text-slate-100"
                  >
                    {EVIDENCE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {EVIDENCE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="evd-status" className="block text-slate-300 font-medium mb-1.5">
                    Initial verification status *
                  </label>
                  <select
                    id="evd-status"
                    value={verificationStatus}
                    onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
                    className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs text-slate-100"
                  >
                    {VERIFICATION_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {VERIFICATION_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="evd-content" className="block text-slate-300 font-medium mb-1.5">
                  Structured evidence content *
                </label>
                <textarea
                  id="evd-content"
                  required
                  minLength={10}
                  rows={3}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Describe the reported evidence objectively, noting source scope and uncertainties..."
                  className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs text-slate-100 leading-relaxed"
                />
              </div>

              <div>
                <label htmlFor="evd-excerpt" className="block text-slate-300 font-medium mb-1.5">
                  Verbatim excerpt from original report
                </label>
                <textarea
                  id="evd-excerpt"
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Exact quoted sentence(s) from the source report..."
                  className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs font-mono text-slate-200 leading-relaxed"
                />
              </div>

              <div>
                <label htmlFor="evd-rationale" className="block text-slate-300 font-medium mb-1.5">
                  Verification status rationale *
                </label>
                <input
                  id="evd-rationale"
                  type="text"
                  required
                  value={statusRationale}
                  onChange={(e) => setStatusRationale(e.target.value)}
                  className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs text-slate-100"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 space-y-2.5">
                <div className="text-[11px] font-medium text-slate-400">
                  Optional initial extracted claim (manual — Stage 2 supports automated extraction)
                </div>
                <input
                  type="text"
                  value={claimText}
                  onChange={(e) => setClaimText(e.target.value)}
                  placeholder="e.g. River gauge reached 4.2m above warning level"
                  className="w-full bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-2 text-xs text-slate-100"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={claimValue}
                    onChange={(e) => setClaimValue(e.target.value)}
                    placeholder="Numeric value (optional, e.g. 4.2)"
                    className="bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-1.5 text-xs font-mono text-slate-100"
                  />
                  <input
                    type="text"
                    value={claimUnit}
                    onChange={(e) => setClaimUnit(e.target.value)}
                    placeholder="Unit (optional, e.g. meters)"
                    className="bg-[#080d16] border border-slate-700/90 rounded-md px-3 py-1.5 text-xs text-slate-100"
                  />
                </div>
              </div>
            </>
          )}

          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-md"
            >
              Cancel
            </button>
            {reports.length > 0 && (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-60 rounded-md"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save to Ledger</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
