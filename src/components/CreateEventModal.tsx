import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, X } from 'lucide-react';
import {
  DISASTER_TYPES,
  DISASTER_TYPE_LABELS,
  EVENT_STATUSES,
  EVENT_STATUS_LABELS,
  SEVERITY_LEVELS,
  SEVERITY_LABELS,
  type DisasterEvent,
  type DisasterType,
  type EventStatus,
  type SeverityLevel,
} from '../../shared/types.ts';
import { api, ClientApiError } from '../lib/api.ts';
import { toDatetimeLocalValue } from '../lib/format.ts';
import { CoordinatePickerMap } from './GeoIntelligenceMap.tsx';

interface CreateEventModalProps {
  open: boolean;
  basemapMode: 'dark_tiles' | 'vector_only';
  onClose: () => void;
  onCreated: (event: DisasterEvent) => void;
}

export function CreateEventModal({
  open,
  basemapMode,
  onClose,
  onCreated,
}: CreateEventModalProps) {
  const [name, setName] = useState('');
  const [disasterType, setDisasterType] = useState<DisasterType>('flood');
  const [severity, setSeverity] = useState<SeverityLevel>('high');
  const [status, setStatus] = useState<EventStatus>('monitoring');
  const [startedAt, setStartedAt] = useState(() => toDatetimeLocalValue());
  const [description, setDescription] = useState('');
  const [locName, setLocName] = useState('');
  const [region, setRegion] = useState('');
  const [country, setCountry] = useState('');
  const [latitude, setLatitude] = useState('26.1445');
  const [longitude, setLongitude] = useState('91.7362');
  const [radiusKm, setRadiusKm] = useState('45');
  const [precisionLevel, setPrecisionLevel] = useState<
    'exact' | 'district' | 'regional' | 'approximate'
  >('district');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    const radNum = radiusKm.trim() === '' ? null : Number(radiusKm);

    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      setError('Latitude must be a number between -90 and 90.');
      return;
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      setError('Longitude must be a number between -180 and 180.');
      return;
    }
    if (radNum !== null && (!Number.isFinite(radNum) || radNum < 0.5 || radNum > 3000)) {
      setError('Estimated radius must be between 0.5 and 3000 km (or leave empty).');
      return;
    }

    setSubmitting(true);
    try {
      const isoStart = new Date(`${startedAt}:00Z`).toISOString();
      const created = await api.createEvent({
        name: name.trim(),
        disasterType,
        severity,
        status,
        description: description.trim(),
        startedAt: isoStart,
        location: {
          name: locName.trim(),
          region: region.trim(),
          country: country.trim(),
          latitude: latNum,
          longitude: lngNum,
          radiusKm: radNum,
          precisionLevel,
        },
        isSample: false,
      });

      setName('');
      setDescription('');
      setLocName('');
      setRegion('');
      setCountry('');
      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setError(err.message);
      } else {
        setError('Unable to create disaster event. Please verify all inputs.');
      }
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
          aria-label="Create disaster event"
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
                  Create Disaster Event
                </h2>
                <p className="text-[11.5px] text-[#75818D] mt-0.5">
                  Assigns a unique event ID, geographic anchor, and initial audit log record.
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

            <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5 text-xs">
              {error && (
                <div className="p-3 bg-[#FF555B]/10 border border-[#FF555B]/30 rounded-lg text-[#FF555B]">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="ev-name" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Event name *
                  </label>
                  <input
                    id="ev-name"
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Brahmaputra Upper Basin Monsoon Flooding"
                    className="rl-input w-full px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label htmlFor="ev-type" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Disaster type *
                  </label>
                  <select
                    id="ev-type"
                    value={disasterType}
                    onChange={(e) => setDisasterType(e.target.value as DisasterType)}
                    className="rl-input w-full px-3 py-2 text-xs"
                  >
                    {DISASTER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {DISASTER_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ev-start" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Start time (UTC) *
                  </label>
                  <input
                    id="ev-start"
                    type="datetime-local"
                    required
                    value={startedAt}
                    onChange={(e) => setStartedAt(e.target.value)}
                    className="rl-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="ev-status" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Operational status *
                  </label>
                  <select
                    id="ev-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EventStatus)}
                    className="rl-input w-full px-3 py-2 text-xs"
                  >
                    {EVENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {EVENT_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ev-severity" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Severity level *
                  </label>
                  <select
                    id="ev-severity"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                    className="rl-input w-full px-3 py-2 text-xs"
                  >
                    {SEVERITY_LEVELS.map((s) => (
                      <option key={s} value={s}>
                        {SEVERITY_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="ev-desc" className="block text-[#A6B0BA] font-medium mb-1.5">
                    Operational description *
                  </label>
                  <textarea
                    id="ev-desc"
                    required
                    minLength={10}
                    maxLength={4000}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Summarize the hazard scope, initial observation basis, and known uncertainties..."
                    className="rl-input w-full px-3 py-2 text-xs leading-relaxed"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.07] space-y-4">
                <div className="text-xs font-medium text-[#F2F4F6]">Geographic Location</div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="ev-loc-name" className="block text-[#A6B0BA] font-medium mb-1">
                      Primary locality *
                    </label>
                    <input
                      id="ev-loc-name"
                      type="text"
                      required
                      value={locName}
                      onChange={(e) => setLocName(e.target.value)}
                      placeholder="e.g. Guwahati Sector"
                      className="rl-input w-full px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-region" className="block text-[#A6B0BA] font-medium mb-1">
                      Region / State
                    </label>
                    <input
                      id="ev-region"
                      type="text"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="e.g. Assam"
                      className="rl-input w-full px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-country" className="block text-[#A6B0BA] font-medium mb-1">
                      Country *
                    </label>
                    <input
                      id="ev-country"
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="e.g. India"
                      className="rl-input w-full px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <CoordinatePickerMap
                  latitude={Number(latitude)}
                  longitude={Number(longitude)}
                  basemapMode={basemapMode}
                  onChange={(lat, lng) => {
                    setLatitude(String(lat));
                    setLongitude(String(lng));
                  }}
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="ev-lat" className="block text-[11px] text-[#75818D] mb-1">
                      Latitude *
                    </label>
                    <input
                      id="ev-lat"
                      type="number"
                      step="0.0001"
                      required
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      className="rl-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-lng" className="block text-[11px] text-[#75818D] mb-1">
                      Longitude *
                    </label>
                    <input
                      id="ev-lng"
                      type="number"
                      step="0.0001"
                      required
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      className="rl-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-rad" className="block text-[11px] text-[#75818D] mb-1">
                      Radius (km)
                    </label>
                    <input
                      id="ev-rad"
                      type="number"
                      step="1"
                      min="0.5"
                      max="3000"
                      value={radiusKm}
                      onChange={(e) => setRadiusKm(e.target.value)}
                      placeholder="Optional"
                      className="rl-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="ev-prec" className="block text-[11px] text-[#75818D] mb-1">
                      Precision
                    </label>
                    <select
                      id="ev-prec"
                      value={precisionLevel}
                      onChange={(e) =>
                        setPrecisionLevel(
                          e.target.value as 'exact' | 'district' | 'regional' | 'approximate'
                        )
                      }
                      className="rl-input w-full px-2.5 py-1.5 text-xs"
                    >
                      <option value="exact">Exact</option>
                      <option value="district">District</option>
                      <option value="regional">Regional</option>
                      <option value="approximate">Approximate</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.07] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#A6B0BA] hover:text-[#F2F4F6] bg-[#1B232C] hover:bg-[#222C36] border border-white/[0.08] rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0D1117] bg-[#F2F4F6] hover:bg-white disabled:opacity-50 rounded-lg transition-colors"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Event</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
