import { Check, RotateCcw } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { FUTURE_BACKEND_SCHEMA } from '../services/workspaceRepository';
import type { CreatorProfile, DataViewState } from '../types/domain';

interface SettingsPageProps {
  profile: CreatorProfile;
  viewState: DataViewState;
  onChangeViewState: (state: DataViewState) => void;
  onUpdateProfile: (profile: CreatorProfile) => void;
  onResetAllDemoData: () => void;
}

const INTEGRATIONS_PLAN = [
  {
    name: 'YouTube Data API v3',
    purpose: 'Channel metadata, video catalog, and upload references',
    status: 'Not connected · Phase 2',
  },
  {
    name: 'YouTube Analytics API',
    purpose: 'Real views, watch time, CTR, traffic sources, and retention curves',
    status: 'Not connected · Phase 2',
  },
  {
    name: 'Supabase PostgreSQL',
    purpose: 'Persistent relational storage replacing browser localStorage',
    status: 'Not connected · Phase 2',
  },
  {
    name: 'Secure Node.js Backend API',
    purpose: 'Token handling, scheduled sync jobs, and server-side AI requests',
    status: 'Not connected · Phase 2',
  },
  {
    name: 'AI Provider Gateway',
    purpose: 'Research briefs, hook drafts, packaging reviews, and retrospectives',
    status: 'Not connected · Phase 3',
  },
];

export function SettingsPage({
  profile,
  viewState,
  onChangeViewState,
  onUpdateProfile,
  onResetAllDemoData,
}: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [niche, setNiche] = useState(profile.niche);
  const [weeklyTarget, setWeeklyTarget] = useState(profile.weeklyTarget);
  const [audienceGoal, setAudienceGoal] = useState(profile.audienceGoal);
  const [savedBanner, setSavedBanner] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setNiche(profile.niche);
    setWeeklyTarget(profile.weeklyTarget);
    setAudienceGoal(profile.audienceGoal);
  }, [profile]);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      ...profile,
      displayName: displayName.trim() || profile.displayName,
      handle: handle.trim() || profile.handle,
      niche: niche.trim() || profile.niche,
      weeklyTarget: weeklyTarget.trim() || profile.weeklyTarget,
      audienceGoal: audienceGoal.trim() || profile.audienceGoal,
    });
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2600);
  };

  return (
    <div className="space-y-8">
      <p className="text-sm text-[#A3ADBD]">
        Manage local creator preferences, inspect loading/empty/error UI states, and review the Phase 2 backend architecture plan.
      </p>

      {/* Profile Preferences */}
      <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
        <SectionHeader
          title="Creator workspace profile"
          description="Saved locally in your browser during Phase 1 (no login or backend connected)."
        />

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div className="flex items-center gap-4 pb-2">
            <img
              src={profile.avatarUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-full border border-[#2F3645] object-cover"
            />
            <div className="text-xs text-[#768195]">
              Single-creator command center · Personal workspace
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="st-name" className="block text-xs font-medium text-[#A3ADBD]">
                Creator display name
              </label>
              <input
                id="st-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>
            <div>
              <label htmlFor="st-handle" className="block text-xs font-medium text-[#A3ADBD]">
                Channel handle placeholder
              </label>
              <input
                id="st-handle"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="st-niche" className="block text-xs font-medium text-[#A3ADBD]">
                Primary niche
              </label>
              <input
                id="st-niche"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>
            <div>
              <label htmlFor="st-cadence" className="block text-xs font-medium text-[#A3ADBD]">
                Weekly upload target
              </label>
              <input
                id="st-cadence"
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="st-goal" className="block text-xs font-medium text-[#A3ADBD]">
              Channel focus goal
            </label>
            <input
              id="st-goal"
              value={audienceGoal}
              onChange={(e) => setAudienceGoal(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              className="min-h-[42px] rounded-lg bg-[#F1F3F6] px-5 py-2 text-sm font-medium text-[#0B0D10] hover:bg-white cursor-pointer"
            >
              Save preferences
            </button>
            {savedBanner && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#34D399]">
                <Check className="h-4 w-4" aria-hidden="true" />
                Saved locally
              </span>
            )}
          </div>
        </form>
      </section>

      {/* View State Preview & Reset */}
      <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6 space-y-5">
        <SectionHeader
          title="Demo view states"
          description="Preview loading skeletons, empty states, and error recovery across all dashboard pages."
        />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <SegmentedControl
            ariaLabel="Global preview state"
            value={viewState}
            onChange={onChangeViewState}
            size="md"
            options={[
              { value: 'populated', label: 'Populated' },
              { value: 'loading', label: 'Loading' },
              { value: 'empty', label: 'Empty' },
              { value: 'error', label: 'Error' },
            ]}
          />

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <>
                <span className="text-xs text-[#A3ADBD]">Restore defaults?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetAllDemoData();
                    setDisplayName(profile.displayName);
                    setConfirmReset(false);
                  }}
                  className="min-h-[40px] rounded-lg bg-[#E5483A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#D43D2F] cursor-pointer"
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[40px] rounded-lg border border-[#2F3645] px-3 py-1.5 text-xs text-[#A3ADBD] hover:bg-[#171B22] cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2F3645] bg-[#171B22] px-4 py-2 text-xs font-medium text-[#F1F3F6] hover:bg-[#1C212A] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset demo data
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Integration Readiness (No API key inputs!) */}
      <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
        <SectionHeader
          title="Integration readiness"
          description="Transparent connection status for Phase 1. No API keys or OAuth tokens are requested yet."
        />

        <div className="mt-5 divide-y divide-[#1E232D]">
          {INTEGRATIONS_PLAN.map((item) => (
            <div
              key={item.name}
              className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="text-sm font-medium text-[#F1F3F6]">{item.name}</div>
                <div className="text-xs text-[#768195]">{item.purpose}</div>
              </div>
              <span className="font-mono text-xs text-[#A3ADBD] shrink-0">
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Future Backend Schema Blueprint */}
      <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
        <SectionHeader
          title="Planned Supabase PostgreSQL schema"
          description="Frontend types and repository adapter are structured to map cleanly to these future tables."
        />

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#232833] text-[#768195]">
                <th className="py-2.5 pr-4 font-medium">Table</th>
                <th className="px-3 py-2.5 font-medium">Purpose</th>
                <th className="pl-3 py-2.5 text-right font-medium">Planned phase</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E232D]">
              {FUTURE_BACKEND_SCHEMA.map((row) => (
                <tr key={row.table}>
                  <td className="py-3 pr-4 font-mono text-[#F1F3F6]">{row.table}</td>
                  <td className="px-3 py-3 text-[#A3ADBD]">{row.purpose}</td>
                  <td className="whitespace-nowrap pl-3 py-3 text-right font-mono text-[#768195]">
                    {row.phase}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
