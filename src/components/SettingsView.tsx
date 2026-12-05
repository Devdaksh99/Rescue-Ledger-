import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, RotateCcw, Shield } from 'lucide-react';
import type { OperatorProfile } from '../../shared/types.ts';
import { api, ClientApiError } from '../lib/api.ts';

interface SettingsViewProps {
  profile: OperatorProfile | null;
  serverConfig?: {
    aiProviderConfigured: boolean;
    storageEngine: string;
    stage: string;
  };
  onProfileUpdated: (profile: OperatorProfile) => void;
  onSampleDataReset: () => void;
}

const TIMEZONES = [
  'UTC',
  'Local',
  'Asia/Kolkata',
  'Asia/Manila',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Geneva',
  'America/New_York',
  'America/Los_Angeles',
];

export function SettingsView({
  profile,
  serverConfig,
  onProfileUpdated,
  onSampleDataReset,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName ?? 'Duty Intelligence Officer');
  const [roleTitle, setRoleTitle] = useState(profile?.roleTitle ?? 'Operations & Verification Lead');
  const [organization, setOrganization] = useState(profile?.organization ?? '');
  const [timezone, setTimezone] = useState(profile?.timezone ?? 'UTC');
  const [showSampleData, setShowSampleData] = useState(profile?.showSampleData ?? true);
  const [mapBasemap, setMapBasemap] = useState<'dark_tiles' | 'vector_only'>(
    profile?.mapBasemap ?? 'dark_tiles'
  );

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setRoleTitle(profile.roleTitle);
    setOrganization(profile.organization);
    setTimezone(profile.timezone);
    setShowSampleData(profile.showSampleData);
    setMapBasemap(profile.mapBasemap);
  }, [profile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await api.updateProfile({
        displayName: displayName.trim(),
        roleTitle: roleTitle.trim(),
        organization: organization.trim(),
        timezone,
        showSampleData,
        mapBasemap,
      });
      onProfileUpdated(updated);
      setSavedMsg('Operator profile & preferences saved and audited.');
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setResetMsg(null);
    try {
      await api.resetSampleData();
      setConfirmReset(false);
      setResetMsg('Sample demonstration records restored. User-created records remain intact.');
      onSampleDataReset();
    } catch {
      setError('Failed to restore sample dataset.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="p-4 lg:p-6 max-w-3xl space-y-6 text-xs">
      <div>
        <h1 className="font-display text-lg font-semibold text-slate-100">
          Operator Profile & Workspace Settings
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Attribution details stored here are attached to every event update, report ingestion, verification record, and audit entry.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="border border-slate-800 rounded-md bg-[#0d1522] p-6 space-y-5"
      >
        {savedMsg && (
          <div className="p-3 bg-emerald-950/40 border border-emerald-800/70 rounded text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}
        {error && (
          <div className="p-3 bg-rose-950/40 border border-rose-800/70 rounded text-rose-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-slate-300 font-medium mb-1">
              Operator display name *
            </label>
            <input
              id="prof-name"
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="prof-role" className="block text-slate-300 font-medium mb-1">
              Role / desk title *
            </label>
            <input
              id="prof-role"
              type="text"
              required
              minLength={2}
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prof-org" className="block text-slate-300 font-medium mb-1">
              Organization / command center *
            </label>
            <input
              id="prof-org"
              type="text"
              required
              minLength={2}
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="prof-tz" className="block text-slate-300 font-medium mb-1">
              Display timezone
            </label>
            <select
              id="prof-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz === 'Local' ? 'Browser local time' : tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prof-map" className="block text-slate-300 font-medium mb-1">
              Geospatial basemap layer
            </label>
            <select
              id="prof-map"
              value={mapBasemap}
              onChange={(e) => setMapBasemap(e.target.value as 'dark_tiles' | 'vector_only')}
              className="w-full bg-[#080d16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100"
            >
              <option value="dark_tiles">Dark basemap tiles + offline vector coastlines</option>
              <option value="vector_only">Offline tactical vector coastlines only</option>
            </select>
          </div>
        </div>

        <label className="flex items-start gap-2.5 pt-2 cursor-pointer text-slate-200">
          <input
            type="checkbox"
            checked={showSampleData}
            onChange={(e) => setShowSampleData(e.target.checked)}
            className="accent-sky-400 mt-0.5"
          />
          <span>
            <span className="font-medium block">Include sample demonstration scenarios by default</span>
            <span className="text-[11px] text-slate-400">
              All sample records remain explicitly labeled &ldquo;Sample&rdquo; across maps, lists, and detail panes.
            </span>
          </span>
        </label>

        <div className="pt-4 border-t border-slate-800 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 disabled:opacity-60 rounded-md"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save preferences</span>
          </button>
        </div>
      </form>

      {/* Non-secret server security & sample data controls */}
      <section className="border border-slate-800 rounded-md bg-[#0d1522] p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Shield className="w-4 h-4 text-sky-400" />
          <span>Backend Environment & Data Controls</span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[11px] pt-1">
          <div>
            <dt className="text-slate-500">Build stage</dt>
            <dd className="text-slate-200 mt-0.5">{serverConfig?.stage || 'Stage 1 — Platform Foundation'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Persistence layer</dt>
            <dd className="text-slate-200 mt-0.5">{serverConfig?.storageEngine || 'SQLite (WAL, local persistent file)'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Server-side AI key</dt>
            <dd className="text-slate-200 mt-0.5">
              {serverConfig?.aiProviderConfigured
                ? 'Configured on server (reserved for Stage 2+)'
                : 'Not configured (not required in Stage 1)'}
            </dd>
          </div>
        </dl>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          API keys and backend credentials are read exclusively on the Express server via environment variables and are never exposed to the browser bundle.
        </p>

        {resetMsg && (
          <div className="p-3 bg-emerald-950/40 border border-emerald-800/70 rounded text-emerald-200">
            {resetMsg}
          </div>
        )}

        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-slate-200 font-medium">Restore sample demonstration records</div>
            <div className="text-[11px] text-slate-400">
              Resets seeded sample scenarios to their initial state without deleting any user-created events, reports, or evidence.
            </div>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore sample data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 text-xs text-slate-300 bg-slate-800 rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleResetDemo()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md"
              >
                {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm restore</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
