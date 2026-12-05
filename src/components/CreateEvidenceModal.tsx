import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[1000] bg-black/72 backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Create evidence record"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-2xl max-h-[90vh] bg-[#141A21] border border-white/[0.12] rounded-xl shadow-[0_28px_70px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                  Log Evidence Record
                </h2>
                <p className="text-[11.5px] text-[#75818D] mt-0.5">
                  Inherits immutable source, event, observation timestamp, and coordinates from its origin report.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 text-[#75818D] hover:text-[#F2F4F6] rounded-lg hover:bg-white/[0.06] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 text-xs">
              {error && (
                <div className="p-3 bg-[#FF555B]/10 border border-[#FF555B]/30 rounded-lg text-[#FF555B]">
                  {error}
                </div>
              )}

              {reports.length === 0 ? (
                <div className="p-5 bg-[#0D1117] border border-white/[0.07] rounded-lg text-[#A6B0BA] leading-relaxed">
                  Submit a report first before logging an evidence record. Every ledger entry must link back to a preserved source report.
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="evd-report" className="block text-[#A6B0BA] font-medium mb-1.5">
                      Source report reference *
                    </label>
                    <select
                      id="evd-report"
                      value={reportId}
                      onChange={(e) => setReportId(e.target.value)}
                      className="rl-input w-full px-3 py-2 text-xs"
                    >
                      {reports.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.id} · {r.eventCode} — {r.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedReport && (
                    <div className="p-3.5 bg-[#0D1117] border border-white/[0.07] rounded-lg space-y-1.5 text-[11px] text-[#75818D]">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span>
                          Source:{' '}
                          <strong className="text-[#F2F4F6] font-medium">
                            {selectedReport.source.name}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatCoords(
                            selectedReport.location.latitude,
                            selectedReport.location.longitude
                          )}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          SHA-256 {truncateHash(selectedReport.contentHash)}
                        </span>
                      </div>
                      <p className="text-[#A6B0BA] line-clamp-3 leading-relaxed">
                        {selectedReport.rawContent}
                      </p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="evd-title" className="block text-[#A6B0BA] font-medium mb-1.5">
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
                      className="rl-input w-full px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="evd-type" className="block text-[#A6B0BA] font-medium mb-1.5">
                        Evidence type *
                      </label>
                      <select
                        id="evd-type"
                        value={evidenceType}
                        onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                        className="rl-input w-full px-3 py-2 text-xs"
                      >
                        {EVIDENCE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {EVIDENCE_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="evd-status" className="block text-[#A6B0BA] font-medium mb-1.5">
                        Initial verification status *
                      </label>
                      <select
                        id="evd-status"
                        value={verificationStatus}
                        onChange={(e) =>
                          setVerificationStatus(e.target.value as VerificationStatus)
                        }
                        className="rl-input w-full px-3 py-2 text-xs"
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
                    <label htmlFor="evd-content" className="block text-[#A6B0BA] font-medium mb-1.5">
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
                      className="rl-input w-full px-3 py-2 text-xs leading-relaxed"
                    />
                  </div>

                  <div>
                    <label htmlFor="evd-excerpt" className="block text-[#A6B0BA] font-medium mb-1.5">
                      Verbatim excerpt from original report
                    </label>
                    <textarea
                      id="evd-excerpt"
                      rows={2}
                      value={excerpt}
                      onChange={(e) => setExcerpt(e.target.value)}
                      placeholder="Exact quoted sentence(s) from the source report..."
                      className="rl-input w-full px-3 py-2 text-xs font-mono leading-relaxed"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="evd-rationale"
                      className="block text-[#A6B0BA] font-medium mb-1.5"
                    >
                      Verification status rationale *
                    </label>
                    <input
                      id="evd-rationale"
                      type="text"
                      required
                      value={statusRationale}
                      onChange={(e) => setStatusRationale(e.target.value)}
                      className="rl-input w-full px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
                    <div className="text-[11px] font-medium text-[#75818D]">
                      Optional initial extracted claim (manual — Stage 2 supports automated extraction)
                    </div>
                    <input
                      type="text"
                      value={claimText}
                      onChange={(e) => setClaimText(e.target.value)}
                      placeholder="e.g. River gauge reached 4.2m above warning level"
                      className="rl-input w-full px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={claimValue}
                        onChange={(e) => setClaimValue(e.target.value)}
                        placeholder="Numeric value (optional, e.g. 4.2)"
                        className="rl-input px-3 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={claimUnit}
                        onChange={(e) => setClaimUnit(e.target.value)}
                        placeholder="Unit (optional, e.g. meters)"
                        className="rl-input px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="pt-4 border-t border-white/[0.07] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#A6B0BA] hover:text-[#F2F4F6] bg-[#1B232C] hover:bg-[#222C36] border border-white/[0.08] rounded-lg transition-colors"
                >
                  Cancel
                </button>
                {reports.length > 0 && (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white disabled:opacity-50 rounded-lg transition-colors"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save to Ledger</span>
                  </button>
                )}
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
