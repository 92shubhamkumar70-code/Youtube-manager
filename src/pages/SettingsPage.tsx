import {
  AlertCircle,
  Check,
  Download,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Avatar } from '../components/ui/Avatar';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import type { AuthActionResult } from '../context/AuthContext';
import type { UiMutationResult } from '../services/cloudWorkspaceActions';
import {
  exportWorkspaceJson,
  FUTURE_BACKEND_SCHEMA,
  validateImportedWorkspaceJson,
  type ImportSummary,
} from '../services/workspaceRepository';
import type { CreatorProfile, DataViewState, WorkspaceState } from '../types/domain';

interface SettingsPageProps {
  profile: CreatorProfile;
  workspace: WorkspaceState;
  viewState: DataViewState;
  userEmail?: string | null;
  onSignOut?: () => Promise<AuthActionResult>;
  onChangeViewState: (state: DataViewState) => void;
  onUpdateProfile: (profile: CreatorProfile) => Promise<UiMutationResult>;
  onImportWorkspace: (state: WorkspaceState) => void;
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
  workspace,
  viewState,
  userEmail,
  onSignOut,
  onChangeViewState,
  onUpdateProfile,
  onImportWorkspace,
  onResetAllDemoData,
}: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [niche, setNiche] = useState(profile.niche);
  const [weeklyTarget, setWeeklyTarget] = useState(profile.weeklyTarget);
  const [audienceGoal, setAudienceGoal] = useState(profile.audienceGoal);
  const [profileSaveStatus, setProfileSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [profileSaveMessage, setProfileSaveMessage] = useState<string | null>(null);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  // Backup export/import state
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    state: WorkspaceState;
    summary: ImportSummary;
    exportedAt: string | null;
  } | null>(null);

  const savedTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setNiche(profile.niche);
    setWeeklyTarget(profile.weeklyTarget);
    setAudienceGoal(profile.audienceGoal);
  }, [profile]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const submitProfileSave = async () => {
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setProfileSaveStatus('error');
      setProfileSaveMessage(null);
      setProfileSaveError('Creator display name cannot be empty.');
      return;
    }

    setProfileSaveStatus('saving');
    setProfileSaveMessage(null);
    setProfileSaveError(null);

    const nextProfile: CreatorProfile = {
      ...profile,
      displayName: trimmedName,
      handle: handle.trim(),
      niche: niche.trim(),
      weeklyTarget: weeklyTarget.trim(),
      audienceGoal: audienceGoal.trim(),
    };

    const result = await onUpdateProfile(nextProfile);
    if (!result.ok) {
      if (result.stale) return;
      setProfileSaveStatus('error');
      setProfileSaveError(
        `(${result.error.category}) ${result.error.message}`,
      );
      return;
    }

    setProfileSaveStatus('saved');
    setProfileSaveMessage(result.message);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setProfileSaveStatus((curr) => (curr === 'saved' ? 'idle' : curr));
      savedTimerRef.current = null;
    }, 3200);
  };

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    void submitProfileSave();
  };

  const handleExportJson = () => {
    const json = exportWorkspaceJson(workspace);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `youtube-ai-growth-partner-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setImportError(null);
    setImportSuccess('Backup JSON downloaded.');
  };

  const handleImportFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input so selecting the same filename again still triggers onChange
    event.target.value = '';
    if (!file) return;

    setImportSuccess(null);
    setImportError(null);
    setPendingImport(null);

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = validateImportedWorkspaceJson(content);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      setPendingImport({
        fileName: file.name,
        state: result.state,
        summary: result.summary,
        exportedAt: result.exportedAt,
      });
    };
    reader.onerror = () => {
      setImportError('Could not read the selected file. Your current workspace was not changed.');
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    onImportWorkspace(pendingImport.state);
    setPendingImport(null);
    setImportError(null);
    setImportSuccess('Workspace backup imported and saved locally.');
  };

  const handleSignOutClick = async () => {
    if (!onSignOut) return;
    setSignOutError(null);
    setSigningOut(true);
    try {
      const result = await onSignOut();
      if (!result.ok) {
        setSignOutError(result.error ?? 'Unable to sign out right now. Please try again.');
      }
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="space-y-8">
      <p className="text-sm text-[#A3ADBD]">
        Manage your signed-in account, local creator preferences, workspace JSON backups, view states, and the Phase 2 architecture plan.
      </p>

      {/* Authenticated Account */}
      {(userEmail || onSignOut) && (
        <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6 space-y-4">
          <SectionHeader
            title="Account & session"
            description="Authenticated with Supabase Auth. Local workspace data stays in this browser during Phase 2.1."
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-xs text-[#768195]">Signed in as</div>
              <div className="mt-0.5 truncate font-mono text-sm text-[#F1F3F6]">
                {userEmail ?? 'Unknown email'}
              </div>
            </div>
            {onSignOut && (
              <button
                type="button"
                onClick={handleSignOutClick}
                disabled={signingOut}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg border border-[#2F3645] bg-[#171B22] px-4 py-2 text-xs sm:text-sm font-medium text-[#F1F3F6] transition-colors hover:bg-[#1C212A] disabled:opacity-60 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            )}
          </div>
          {signOutError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#3F2020] bg-[#1A1113] px-4 py-3 text-xs text-[#F87171]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">{signOutError}</p>
            </div>
          )}
        </section>
      )}

      {/* Profile Preferences */}
      <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
        <SectionHeader
          title="Creator workspace profile"
          description="Saves to your Supabase creator profile only when you click Save preferences. Existing local browser backups remain untouched."
        />

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div className="flex items-center gap-4 pb-2">
            <Avatar
              src={profile.avatarUrl}
              name={profile.displayName}
              sizeClass="h-14 w-14 text-base"
              borderClass="border-[#2F3645]"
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
              disabled={profileSaveStatus === 'saving'}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F1F3F6] px-5 py-2 text-sm font-medium text-[#0B0D10] hover:bg-white disabled:opacity-60 cursor-pointer"
            >
              {profileSaveStatus === 'saving' && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {profileSaveStatus === 'saving' ? 'Saving…' : 'Save preferences'}
            </button>
            {profileSaveStatus === 'saved' && (
              <span role="status" className="inline-flex items-center gap-1.5 text-xs text-[#34D399]">
                <Check className="h-4 w-4" aria-hidden="true" />
                {profileSaveMessage ?? 'Saved to Supabase'}
              </span>
            )}
          </div>

          {profileSaveStatus === 'error' && profileSaveError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-lg border border-[#3F2020] bg-[#1A1113] px-4 py-3 text-xs text-[#F87171] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed">
                  Profile save failed — previous saved state preserved. {profileSaveError}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void submitProfileSave()}
                className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#2F3645] bg-[#171B22] px-3 py-1.5 text-xs font-medium text-[#F1F3F6] hover:bg-[#1C212A] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Local Data Backup (JSON Export / Import) */}
      <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6 space-y-5">
        <SectionHeader
          title="Local backup & restore"
          description="Export your local workspace as a JSON file or restore from a validated backup before switching devices or clearing browser storage."
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F1F3F6] px-4 py-2 text-xs sm:text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export JSON backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2F3645] bg-[#171B22] px-4 py-2 text-xs sm:text-sm font-medium text-[#F1F3F6] transition-colors hover:bg-[#1C212A] cursor-pointer"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Import JSON backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFileChange}
            className="hidden"
            aria-label="Import workspace JSON backup file"
          />
        </div>

        {importError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-[#3F2020] bg-[#1A1113] px-4 py-3 text-xs text-[#F87171]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{importError}</p>
          </div>
        )}

        {importSuccess && (
          <div
            role="status"
            className="flex items-center gap-2 text-xs text-[#34D399]"
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{importSuccess}</span>
          </div>
        )}

        {pendingImport && (
          <div className="rounded-lg border border-[#2F3645] bg-[#0F1217] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F3F6]">
                Confirm workspace replacement
              </h3>
              <p className="mt-1 text-xs text-[#A3ADBD] leading-relaxed">
                Validated <span className="font-mono text-[#F1F3F6]">{pendingImport.fileName}</span>
                {pendingImport.exportedAt
                  ? ` (exported ${pendingImport.exportedAt.slice(0, 10)})`
                  : ''}
                . Replacing your current workspace will load{' '}
                <span className="font-mono text-[#F1F3F6]">
                  {pendingImport.summary.projectsCount}
                </span>{' '}
                drafts,{' '}
                <span className="font-mono text-[#F1F3F6]">
                  {pendingImport.summary.researchBriefsCount}
                </span>{' '}
                briefs,{' '}
                <span className="font-mono text-[#F1F3F6]">
                  {pendingImport.summary.milestonesCount}
                </span>{' '}
                milestones, and{' '}
                <span className="font-mono text-[#F1F3F6]">
                  {pendingImport.summary.learningNotesCount}
                </span>{' '}
                notes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmImport}
                className="min-h-[40px] rounded-lg bg-[#E5483A] px-4 py-2 text-xs font-medium text-white hover:bg-[#D43D2F] cursor-pointer"
              >
                Replace current workspace
              </button>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[40px] rounded-lg border border-[#2F3645] px-4 py-2 text-xs text-[#A3ADBD] hover:bg-[#171B22] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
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
