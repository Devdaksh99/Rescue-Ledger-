import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, X } from 'lucide-react';
import {
  PRIORITY_LEVELS,
  type AssessmentRecord,
  type DisasterEvent,
  type PriorityLevel,
} from '../../shared/types.ts';
import { api, ClientApiError } from '../lib/api.ts';

interface CreateGapModalProps {
  open: boolean;
  events: DisasterEvent[];
  defaultEventId?: string;
  onClose: () => void;
  onCreated: (assessment: AssessmentRecord) => void;
}

export function CreateGapModal({
  open,
  events,
  defaultEventId,
  onClose,
  onCreated,
}: CreateGapModalProps) {
  const [eventId, setEventId] = useState(defaultEventId || events[0]?.id || '');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [ownerName, setOwnerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (defaultEventId) setEventId(defaultEventId);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, defaultEventId, onClose]);

  const activeEventId = eventId || defaultEventId || events[0]?.id || '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const created = await api.createAssessment({
        eventId: activeEventId,
        assessmentType: 'information_gap',
        title: title.trim(),
        summary: summary.trim(),
        priority,
        ownerName: ownerName.trim() || 'Unassigned',
      });
      setTitle('');
      setSummary('');
      setOwnerName('');
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : 'Unable to save information gap.');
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
          aria-label="Log critical information gap"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-lg bg-[#141A21] border border-white/[0.12] rounded-xl shadow-[0_28px_70px_rgba(0,0,0,0.8)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
                  Log Critical Information Gap
                </h2>
                <p className="text-[11.5px] text-[#75818D] mt-0.5">
                  Track missing facts required before making operational decisions.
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

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              {error && (
                <div className="p-3 bg-[#FF555B]/10 border border-[#FF555B]/30 rounded-lg text-[#FF555B]">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="gap-event" className="block text-[#A6B0BA] font-medium mb-1.5">
                  Disaster event *
                </label>
                <select
                  id="gap-event"
                  value={activeEventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="rl-input w-full px-3 py-2 text-xs"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.code} — {ev.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="gap-title" className="block text-[#A6B0BA] font-medium mb-1.5">
                  Missing information / question *
                </label>
                <input
                  id="gap-title"
                  type="text"
                  required
                  minLength={4}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Confirm whether East District bridge supports heavy relief trucks"
                  className="rl-input w-full px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label htmlFor="gap-summary" className="block text-[#A6B0BA] font-medium mb-1.5">
                  Operational relevance *
                </label>
                <textarea
                  id="gap-summary"
                  required
                  minLength={10}
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Explain why this unknown affects routing, evacuation, or verification confidence..."
                  className="rl-input w-full px-3 py-2 text-xs leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gap-priority" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Priority
                  </label>
                  <select
                    id="gap-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="rl-input w-full px-3 py-2 text-xs capitalize"
                  >
                    {PRIORITY_LEVELS.map((p) => (
                      <option key={p} value={p} className="capitalize">
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="gap-owner" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Assigned desk / owner
                  </label>
                  <input
                    id="gap-owner"
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Logistics Cell"
                    className="rl-input w-full px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="pt-3.5 border-t border-white/[0.07] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-[#A6B0BA] hover:text-[#F2F4F6] bg-[#1B232C] hover:bg-[#222C36] border border-white/[0.08] rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !activeEventId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white disabled:opacity-50 rounded-lg transition-colors"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Gap</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
