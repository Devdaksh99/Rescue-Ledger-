import { useState, type FormEvent } from 'react';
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

  if (!open) return null;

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
    <div
      className="fixed inset-0 z-[1000] bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Log critical information gap"
    >
      <div
        className="w-full max-w-lg bg-[#0d1522] border border-slate-700/90 rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Log Critical Information Gap</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Track missing facts required before making operational decisions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 bg-rose-950/50 border border-rose-800/70 rounded text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="gap-event" className="block text-slate-300 font-medium mb-1">
              Disaster event *
            </label>
            <select
              id="gap-event"
              value={activeEventId}
              onChange={(e) => setEventId(e.target.value)}
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.code} — {ev.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="gap-title" className="block text-slate-300 font-medium mb-1">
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
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="gap-summary" className="block text-slate-300 font-medium mb-1">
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
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="gap-priority" className="block text-slate-300 font-medium mb-1">
                Priority
              </label>
              <select
                id="gap-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100 capitalize"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p} className="capitalize">
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gap-owner" className="block text-slate-300 font-medium mb-1">
                Assigned desk / owner
              </label>
              <input
                id="gap-owner"
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Logistics Cell"
                className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs text-slate-300 hover:text-white bg-slate-800 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !activeEventId}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-60 rounded-md"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Gap</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
