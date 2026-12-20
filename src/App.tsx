import { AlertCircle, AlertTriangle, Check, Cloud, Loader2, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthScreen } from './components/auth/AuthScreen';
import { AppShell } from './components/layout/AppShell';
import { NAV_ITEMS } from './components/layout/navigationConfig';
import { useAuth, type AuthActionResult } from './context/AuthContext';
import { AgentsPage } from './pages/AgentsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CalendarPage } from './pages/CalendarPage';
import { LearningPage } from './pages/LearningPage';
import { OverviewPage } from './pages/OverviewPage';
import { PublishingPage } from './pages/PublishingPage';
import { ResearchPage } from './pages/ResearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { StrategyPage } from './pages/StrategyPage';
import { StudioPage } from './pages/StudioPage';
import {
  defaultCloudWorkspaceActions,
  type UiMutationResult,
} from './services/cloudWorkspaceActions';
import {
  createInitialRemoteSnapshot,
  executeRemoteWorkspaceLoad,
  getRemoteBannerContent,
  shouldPersistLocalWorkspace,
  type RemoteWorkspaceSnapshot,
} from './services/remoteWorkspaceLoader';
import {
  loadWorkspaceState,
  resetWorkspaceState,
  saveWorkspaceState,
} from './services/workspaceRepository';
import type {
  ContentProject,
  CreatorProfile,
  DataViewState,
  LearningNote,
  PageId,
  ResearchBrief,
  WorkspaceState,
} from './types/domain';
import {
  createDefaultProductionChecklist,
  createDefaultPublishChecklist,
} from './utils/checklists';
import { generateId } from './utils/id';

function parseHashPage(): PageId {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  const match = NAV_ITEMS.find((item) => item.id === hash);
  return match ? match.id : 'overview';
}

interface SyncNotice {
  tone: 'success' | 'error' | 'info';
  message: string;
  retry?: () => void;
}

interface AuthenticatedAppProps {
  userId: string;
  userEmail: string | null;
  onSignOut: () => Promise<AuthActionResult>;
}

function AuthenticatedApp({ userId, userEmail, onSignOut }: AuthenticatedAppProps) {
  const [initialLoad] = useState(() => loadWorkspaceState());
  const [activePage, setActivePage] = useState<PageId>(() => parseHashPage());
  const [localWorkspace, setLocalWorkspace] = useState<WorkspaceState>(initialLoad.state);
  const [localMutationVersion, setLocalMutationVersion] = useState(0);
  const [remoteSnapshot, setRemoteSnapshot] = useState<RemoteWorkspaceSnapshot>(() =>
    createInitialRemoteSnapshot(userId),
  );
  const [remoteReloadAttempt, setRemoteReloadAttempt] = useState(0);
  const [storageWarning, setStorageWarning] = useState<string | null>(
    initialLoad.warning,
  );
  const [syncNotice, setSyncNotice] = useState<SyncNotice | null>(null);
  const [viewState, setViewState] = useState<DataViewState>('populated');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Refs prevent accidental LocalStorage overwrites and drop stale async results.
  const preserveRawRef = useRef<boolean>(initialLoad.preserveRawStorage);
  const localWorkspaceRef = useRef<WorkspaceState>(initialLoad.state);
  const remoteSnapshotRef = useRef<RemoteWorkspaceSnapshot>(remoteSnapshot);
  const loadSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const activeUserIdRef = useRef(userId);

  localWorkspaceRef.current = localWorkspace;
  remoteSnapshotRef.current = remoteSnapshot;
  activeUserIdRef.current = userId;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isWriteStale = useCallback(
    (capturedUserId: string) =>
      !mountedRef.current || activeUserIdRef.current !== capturedUserId,
    [],
  );

  // Phase 2.2C1: Read-only remote workspace load on startup / account switch / retry.
  // Never writes profile or demo data to Supabase on mount.
  useEffect(() => {
    const seq = ++loadSeqRef.current;
    let active = true;
    const isStale = () => !active || loadSeqRef.current !== seq;

    setRemoteSnapshot(createInitialRemoteSnapshot(userId));
    setSyncNotice(null);

    (async () => {
      const nextSnapshot = await executeRemoteWorkspaceLoad({
        userId,
        localFallback: localWorkspaceRef.current,
        isStale,
      });
      if (!nextSnapshot || isStale()) return;
      setRemoteSnapshot(nextSnapshot);
      setSelectedProjectId(null);
    })();

    return () => {
      active = false;
    };
  }, [userId, remoteReloadAttempt]);

  const handleRetryRemoteLoad = useCallback(() => {
    setRemoteReloadAttempt((n) => n + 1);
  }, []);

  // Persist LocalStorage ONLY on explicit local-only mutations (never on mount,
  // never during remote loading, never during account switching, and never overwriting
  // the user's Phase 1 backup with remote cloud state).
  useEffect(() => {
    if (localMutationVersion === 0) return;
    if (!shouldPersistLocalWorkspace(remoteSnapshotRef.current, preserveRawRef.current)) {
      return;
    }
    const result = saveWorkspaceState(localWorkspace);
    if (!result.ok) {
      setStorageWarning(result.error);
    }
  }, [localWorkspace, localMutationVersion]);

  const isViewingRemote =
    remoteSnapshot.userId === userId &&
    remoteSnapshot.source === 'remote' &&
    remoteSnapshot.workspace !== null;

  const workspace =
    isViewingRemote && remoteSnapshot.workspace
      ? remoteSnapshot.workspace
      : localWorkspace;

  // Non-profile/non-project mutations stay local/in-memory in Phase 2.2C2A.
  const applyLocalOnlyWorkspaceMutation = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState) => {
      const snap = remoteSnapshotRef.current;
      if (snap.userId === userId && snap.source === 'remote' && snap.workspace) {
        setRemoteSnapshot((current) => {
          if (current.userId !== userId || current.source !== 'remote' || !current.workspace) {
            return current;
          }
          return {
            ...current,
            workspace: updater(current.workspace),
          };
        });
        return;
      }

      preserveRawRef.current = false;
      setLocalWorkspace(updater);
      setLocalMutationVersion((v) => v + 1);
    },
    [userId],
  );

  // Keep hash navigation synchronized with browser Back/Forward
  useEffect(() => {
    const onHashChange = () => {
      setActivePage(parseHashPage());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = useCallback((page: PageId) => {
    setActivePage(page);
    if (window.location.hash !== `#/${page}`) {
      window.location.hash = `#/${page}`;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenProject = useCallback(
    (projectId: string) => {
      setSelectedProjectId(projectId);
      handleNavigate('studio');
    },
    [handleNavigate],
  );

  // =========================================================================
  // Phase 2.2C2A: Explicit Supabase Profile CRUD (never fires on mount)
  // =========================================================================
  const handleUpdateProfile = useCallback(
    async (profile: CreatorProfile): Promise<UiMutationResult> => {
      const capturedUserId = userId;
      const res = await defaultCloudWorkspaceActions.saveProfile({
        userId: capturedUserId,
        profile,
        isStale: () => isWriteStale(capturedUserId),
      });

      if (!res.ok) {
        if ('stale' in res) {
          return {
            ok: false,
            stale: true,
            error: { category: 'auth', message: 'Account changed while saving.' },
          };
        }
        return { ok: false, error: res.error };
      }

      // Confirmed by Supabase — update in-memory state only (never clobber LocalStorage backup).
      setRemoteSnapshot((current) => {
        if (current.userId !== capturedUserId) return current;
        const baseWorkspace = current.workspace ?? {
          ...localWorkspaceRef.current,
          profile: res.profile,
          // Do NOT mark bundled demo projects as cloud records; keep only confirmed remote projects.
          projects: [],
        };
        return {
          ...current,
          source: 'remote',
          kind: 'remote_populated',
          hasRemoteProfile: true,
          workspace: {
            ...baseWorkspace,
            profile: res.profile,
          },
          error: null,
          loadedAt: new Date().toISOString(),
        };
      });

      return {
        ok: true,
        savedTo: 'cloud',
        message: 'Saved to Supabase',
      };
    },
    [userId, isWriteStale],
  );

  // =========================================================================
  // Phase 2.2C2A: Explicit Supabase CRUD for user-created ContentProjects only
  // =========================================================================
  const handleCreateUserProject = useCallback(
    async (
      project: Omit<ContentProject, 'id' | 'isLocalDraft'>,
      options?: { navigateToStudio?: boolean },
    ): Promise<UiMutationResult> => {
      const capturedUserId = userId;
      const draft: ContentProject = {
        ...project,
        id: generateId('prj'),
        isLocalDraft: true,
      };

      const res = await defaultCloudWorkspaceActions.createUserProject({
        userId: capturedUserId,
        project: draft,
        isStale: () => isWriteStale(capturedUserId),
      });

      if (!res.ok) {
        if ('stale' in res) {
          return {
            ok: false,
            stale: true,
            error: { category: 'auth', message: 'Account changed while saving.' },
          };
        }
        return { ok: false, error: res.error };
      }

      const savedProject = res.record.data;
      const dbId = res.record.dbId;

      setRemoteSnapshot((current) => {
        if (current.userId !== capturedUserId) return current;
        const baseWorkspace = current.workspace ?? {
          ...localWorkspaceRef.current,
          // Preserve local fallback profile/briefs/notes in memory without uploading demo projects.
          projects: [],
        };
        const nextCloudIds = current.cloudProjectIds.includes(dbId)
          ? current.cloudProjectIds
          : [...current.cloudProjectIds, dbId];
        return {
          ...current,
          source: 'remote',
          kind: 'remote_populated',
          cloudProjectIds: nextCloudIds,
          workspace: {
            ...baseWorkspace,
            projects: [savedProject, ...baseWorkspace.projects],
          },
          error: null,
          loadedAt: new Date().toISOString(),
        };
      });

      setSelectedProjectId(savedProject.id);
      if (options?.navigateToStudio) {
        handleNavigate('studio');
      }

      return {
        ok: true,
        savedTo: 'cloud',
        message: 'Saved to Supabase',
        recordId: savedProject.id,
      };
    },
    [userId, isWriteStale, handleNavigate],
  );

  const handleAddProject = useCallback(
    (project: Omit<ContentProject, 'id' | 'isLocalDraft'>) =>
      handleCreateUserProject(project),
    [handleCreateUserProject],
  );

  const handleUpdateProject = useCallback(
    async (updated: ContentProject): Promise<UiMutationResult> => {
      const capturedUserId = userId;
      const snap = remoteSnapshotRef.current;
      const cloudProjectIds = new Set(snap.userId === capturedUserId ? snap.cloudProjectIds : []);
      const blockedDemoDbIds = new Set(
        snap.userId === capturedUserId ? snap.blockedDemoDbIds : [],
      );

      const res = await defaultCloudWorkspaceActions.updateUserProject({
        userId: capturedUserId,
        project: updated,
        cloudProjectIds,
        blockedDemoDbIds,
        isStale: () => isWriteStale(capturedUserId),
      });

      if (!res.ok) {
        if ('stale' in res) {
          return {
            ok: false,
            stale: true,
            error: { category: 'auth', message: 'Account changed while saving.' },
          };
        }
        return { ok: false, error: res.error };
      }

      if (res.mode === 'local_only') {
        applyLocalOnlyWorkspaceMutation((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
        }));
        return {
          ok: true,
          savedTo: 'local',
          message:
            res.reason === 'demo'
              ? 'Demo project updated locally only (not sent to Supabase)'
              : 'Local draft updated locally only (not uploaded)',
          recordId: updated.id,
        };
      }

      const confirmed = res.record.data;
      setRemoteSnapshot((current) => {
        if (current.userId !== capturedUserId || !current.workspace) return current;
        return {
          ...current,
          workspace: {
            ...current.workspace,
            projects: current.workspace.projects.map((p) =>
              p.id === confirmed.id ? confirmed : p,
            ),
          },
        };
      });

      return {
        ok: true,
        savedTo: 'cloud',
        message: 'Saved to Supabase',
        recordId: confirmed.id,
      };
    },
    [userId, isWriteStale, applyLocalOnlyWorkspaceMutation],
  );

  const handleDeleteProject = useCallback(
    async (projectId: string): Promise<UiMutationResult> => {
      const capturedUserId = userId;
      const snap = remoteSnapshotRef.current;
      const cloudProjectIds = new Set(snap.userId === capturedUserId ? snap.cloudProjectIds : []);
      const blockedDemoDbIds = new Set(
        snap.userId === capturedUserId ? snap.blockedDemoDbIds : [],
      );

      const res = await defaultCloudWorkspaceActions.deleteUserProject({
        userId: capturedUserId,
        projectId,
        cloudProjectIds,
        blockedDemoDbIds,
        isStale: () => isWriteStale(capturedUserId),
      });

      if (!res.ok) {
        if ('stale' in res) {
          return {
            ok: false,
            stale: true,
            error: { category: 'auth', message: 'Account changed while deleting.' },
          };
        }
        return { ok: false, error: res.error };
      }

      if (res.mode === 'local_only') {
        applyLocalOnlyWorkspaceMutation((prev) => ({
          ...prev,
          projects: prev.projects.filter((p) => p.id !== projectId),
        }));
        setSelectedProjectId((current) => (current === projectId ? null : current));
        return {
          ok: true,
          savedTo: 'local',
          message:
            res.reason === 'demo'
              ? 'Demo project removed locally only'
              : 'Local draft removed locally only',
          recordId: projectId,
        };
      }

      setRemoteSnapshot((current) => {
        if (current.userId !== capturedUserId || !current.workspace) return current;
        return {
          ...current,
          cloudProjectIds: current.cloudProjectIds.filter((id) => id !== projectId && id !== res.deletedId),
          workspace: {
            ...current.workspace,
            projects: current.workspace.projects.filter(
              (p) => p.id !== projectId && p.id !== res.deletedId,
            ),
          },
        };
      });
      setSelectedProjectId((current) => (current === projectId ? null : current));

      return {
        ok: true,
        savedTo: 'cloud',
        message: 'Deleted from Supabase',
        recordId: res.deletedId,
      };
    },
    [userId, isWriteStale, applyLocalOnlyWorkspaceMutation],
  );

  // Brief promotion creates a real user-created project in Supabase (never demo data).
  const handlePromoteBriefToStudio = useCallback(
    (brief: ResearchBrief) => {
      const payload: Omit<ContentProject, 'id' | 'isLocalDraft'> = {
        title: brief.title,
        alternateTitle: '',
        format: brief.category === 'Shorts' ? 'Short' : 'Long-form',
        stage: 'Idea',
        pillar:
          brief.category === 'Case Studies'
            ? 'Creator Case Studies'
            : brief.category === 'Breakdowns'
            ? 'Tool Breakdowns'
            : 'Deep-Dive Systems',
        scheduledDate: null,
        targetDuration: brief.category === 'Shorts' ? '0:45' : '10:00',
        thumbTone: 'slate',
        hookDraft: brief.angle,
        outline: [
          '00:00 — Cold open proof frame',
          '01:00 — Core breakdown',
          'Recap & follow-up link',
        ],
        thumbnailConcept: 'Single clear focal subject aligned with angle notes.',
        descriptionDraft: brief.notes,
        chaptersDraft: [],
        tags: brief.keywordHints,
        productionChecklist: createDefaultProductionChecklist([
          'Draft hook & visual beats',
          'Record A-roll & demo clips',
        ]),
        publishChecklist: createDefaultPublishChecklist(),
      };

      const runPromote = async () => {
        setSyncNotice({ tone: 'info', message: 'Creating cloud project from research brief…' });
        const result = await handleCreateUserProject(payload, {
          navigateToStudio: true,
        });
        if (!result.ok) {
          if (result.stale) return;
          setSyncNotice({
            tone: 'error',
            message: `Could not create cloud project (${result.error.category}): ${result.error.message}`,
            retry: () => void runPromote(),
          });
          return;
        }
        setSyncNotice({
          tone: 'success',
          message: 'Project created in Supabase from research brief.',
        });
      };

      void runPromote();
    },
    [handleCreateUserProject],
  );

  // Briefs, milestones, notes, and agent plans remain untouched (outside Phase 2.2C2A scope).
  const handleAddBrief = useCallback(
    (brief: Omit<ResearchBrief, 'id' | 'savedAt' | 'isLocalDraft'>) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: ResearchBrief = {
        ...brief,
        id: generateId('res'),
        savedAt: todayIso,
        isLocalDraft: true,
      };
      applyLocalOnlyWorkspaceMutation((prev) => ({
        ...prev,
        researchBriefs: [created, ...prev.researchBriefs],
      }));
    },
    [applyLocalOnlyWorkspaceMutation],
  );

  const handleDeleteBrief = useCallback(
    (briefId: string) => {
      applyLocalOnlyWorkspaceMutation((prev) => ({
        ...prev,
        researchBriefs: prev.researchBriefs.filter((b) => b.id !== briefId),
      }));
    },
    [applyLocalOnlyWorkspaceMutation],
  );

  const handleToggleMilestone = useCallback(
    (milestoneId: string) => {
      applyLocalOnlyWorkspaceMutation((prev) => ({
        ...prev,
        milestones: prev.milestones.map((m) =>
          m.id === milestoneId ? { ...m, done: !m.done } : m,
        ),
      }));
    },
    [applyLocalOnlyWorkspaceMutation],
  );

  const handleAddLearningNote = useCallback(
    (note: Omit<LearningNote, 'id' | 'createdAt' | 'isLocalDraft'>) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: LearningNote = {
        ...note,
        id: generateId('ln'),
        createdAt: todayIso,
        isLocalDraft: true,
      };
      applyLocalOnlyWorkspaceMutation((prev) => ({
        ...prev,
        learningNotes: [created, ...prev.learningNotes],
      }));
    },
    [applyLocalOnlyWorkspaceMutation],
  );

  const handleDeleteLearningNote = useCallback(
    (noteId: string) => {
      applyLocalOnlyWorkspaceMutation((prev) => ({
        ...prev,
        learningNotes: prev.learningNotes.filter((n) => n.id !== noteId),
      }));
    },
    [applyLocalOnlyWorkspaceMutation],
  );

  const handleToggleAgentPlan = useCallback(
    (agentId: string) => {
      applyLocalOnlyWorkspaceMutation((prev) => ({
        ...prev,
        agentPlans: {
          ...prev.agentPlans,
          [agentId]: !prev.agentPlans[agentId],
        },
      }));
    },
    [applyLocalOnlyWorkspaceMutation],
  );

  const handleImportWorkspace = useCallback(
    (imported: WorkspaceState) => {
      const snap = remoteSnapshotRef.current;
      if (snap.userId === userId && snap.source === 'remote') {
        setStorageWarning(
          'JSON import is disabled while connected to your cloud workspace so your local browser backup stays untouched.',
        );
        return;
      }
      preserveRawRef.current = false;
      setLocalWorkspace(imported);
      const saveResult = saveWorkspaceState(imported);
      setStorageWarning(saveResult.ok ? null : saveResult.error);
      setSelectedProjectId(null);
      setViewState('populated');
    },
    [userId],
  );

  const handleResetAllDemoData = useCallback(() => {
    const snap = remoteSnapshotRef.current;
    if (snap.userId === userId && snap.source === 'remote') {
      setStorageWarning(
        'Resetting demo data is disabled while connected to your cloud workspace so your local browser backup stays untouched.',
      );
      return;
    }
    preserveRawRef.current = false;
    const { state: fresh, storageError } = resetWorkspaceState();
    setLocalWorkspace(fresh);
    setStorageWarning(storageError);
    setViewState('populated');
    setSelectedProjectId(null);
  }, [userId]);

  const bannerContent = useMemo(
    () =>
      remoteSnapshot.userId === userId ? getRemoteBannerContent(remoteSnapshot) : null,
    [remoteSnapshot, userId],
  );

  const remoteStatusBanner = (
    <>
      {syncNotice && (
        <div
          role={syncNotice.tone === 'error' ? 'alert' : 'status'}
          className={`mb-4 flex flex-col gap-3 rounded-lg border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
            syncNotice.tone === 'error'
              ? 'border-[#3F2020] bg-[#1A1113] text-[#F87171]'
              : syncNotice.tone === 'success'
              ? 'border-[#1E3A2F] bg-[#0F1B16] text-[#34D399]'
              : 'border-[#232833] bg-[#12151B] text-[#A3ADBD]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {syncNotice.tone === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : syncNotice.tone === 'success' ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            )}
            <p className="leading-relaxed">{syncNotice.message}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {syncNotice.retry && (
              <button
                type="button"
                onClick={syncNotice.retry}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-[#2F3645] bg-[#171B22] px-2.5 py-1 text-xs font-medium text-[#F1F3F6] hover:bg-[#1C212A] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              aria-label="Dismiss sync notice"
              className="flex h-8 w-8 items-center justify-center rounded-md text-current hover:bg-white/10 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {bannerContent && (
        <div
          role={bannerContent.tone === 'error' ? 'alert' : 'status'}
          className={`mb-5 rounded-lg border px-4 py-3 text-xs ${
            bannerContent.tone === 'error'
              ? 'border-[#3F2020] bg-[#1A1113] text-[#F87171]'
              : bannerContent.tone === 'warning'
              ? 'border-[#4A381C] bg-[#1A1610] text-[#FCD34D]'
              : 'border-[#232833] bg-[#12151B] text-[#A3ADBD]'
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5 min-w-0">
              {bannerContent.tone === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : bannerContent.tone === 'warning' ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-[#768195]" aria-hidden="true" />
              )}
              <div className="min-w-0 space-y-1">
                <div className="font-medium text-[#F1F3F6]">{bannerContent.title}</div>
                <p className="leading-relaxed">{bannerContent.description}</p>
                {bannerContent.warningDetails.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 leading-relaxed opacity-95">
                    {bannerContent.warningDetails.map((detail, idx) => (
                      <li key={idx}>{detail}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            {bannerContent.showRetry && (
              <button
                type="button"
                onClick={handleRetryRemoteLoad}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#2F3645] bg-[#171B22] px-3 py-1.5 text-xs font-medium text-[#F1F3F6] transition-colors hover:bg-[#1C212A] whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {bannerContent.retryLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );

  // Prevent flashing previous user's data or treating an unfinished load as empty.
  if (remoteSnapshot.userId !== userId || remoteSnapshot.source === 'loading') {
    return (
      <div
        className="flex min-h-screen w-full flex-col items-center justify-center bg-[#0B0D10] px-4 py-8 text-[#F1F3F6]"
        aria-busy="true"
        aria-label="Loading cloud workspace"
      >
        <div className="w-full max-w-[380px] rounded-xl border border-[#232833] bg-[#12151B] px-6 py-10 text-center">
          <Loader2
            className="mx-auto h-6 w-6 animate-spin text-[#E5483A]"
            aria-hidden="true"
          />
          <h1 className="mt-4 font-display text-base font-semibold text-[#F1F3F6]">
            Loading your workspace…
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#A3ADBD]">
            Checking Supabase for your profile and cloud projects. Local browser backups stay untouched.
          </p>
        </div>
      </div>
    );
  }

  const headerAction =
    activePage === 'overview' ? (
      <button
        type="button"
        onClick={() => handleNavigate('studio')}
        className="hidden sm:inline-flex min-h-[38px] items-center rounded-lg bg-[#F1F3F6] px-4 py-1.5 text-xs font-medium text-[#0B0D10] transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
      >
        Open Studio
      </button>
    ) : undefined;

  return (
    <AppShell
      activePage={activePage}
      onNavigate={handleNavigate}
      profile={workspace.profile}
      userEmail={userEmail}
      headerAction={headerAction}
      remoteStatusBanner={remoteStatusBanner}
      storageWarning={storageWarning}
      onDismissStorageWarning={() => setStorageWarning(null)}
    >
      {activePage === 'overview' && (
        <OverviewPage
          projects={workspace.projects}
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          onNavigate={handleNavigate}
          onOpenProject={handleOpenProject}
        />
      )}

      {activePage === 'analytics' && (
        <AnalyticsPage
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
        />
      )}

      {activePage === 'research' && (
        <ResearchPage
          briefs={workspace.researchBriefs}
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          onAddBrief={handleAddBrief}
          onDeleteBrief={handleDeleteBrief}
          onPromoteToStudio={handlePromoteBriefToStudio}
        />
      )}

      {activePage === 'strategy' && (
        <StrategyPage
          profile={workspace.profile}
          milestones={workspace.milestones}
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          onToggleMilestone={handleToggleMilestone}
        />
      )}

      {activePage === 'studio' && (
        <StudioPage
          projects={workspace.projects}
          cloudProjectIds={remoteSnapshot.userId === userId ? remoteSnapshot.cloudProjectIds : []}
          blockedDemoDbIds={
            remoteSnapshot.userId === userId ? remoteSnapshot.blockedDemoDbIds : []
          }
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          selectedProjectId={selectedProjectId}
          onSelectProject={setSelectedProjectId}
          onUpdateProject={handleUpdateProject}
          onAddProject={handleAddProject}
          onDeleteProject={handleDeleteProject}
        />
      )}

      {activePage === 'calendar' && (
        <CalendarPage
          projects={workspace.projects}
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          onOpenProject={handleOpenProject}
        />
      )}

      {activePage === 'publishing' && (
        <PublishingPage
          projects={workspace.projects}
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          onUpdateProject={handleUpdateProject}
        />
      )}

      {activePage === 'agents' && (
        <AgentsPage
          agentPlans={workspace.agentPlans}
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          onToggleAgentPlan={handleToggleAgentPlan}
        />
      )}

      {activePage === 'learning' && (
        <LearningPage
          notes={workspace.learningNotes}
          viewState={viewState}
          onResetViewState={() => setViewState('populated')}
          onAddNote={handleAddLearningNote}
          onDeleteNote={handleDeleteLearningNote}
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          profile={workspace.profile}
          workspace={workspace}
          viewState={viewState}
          userEmail={userEmail}
          onSignOut={onSignOut}
          onChangeViewState={setViewState}
          onUpdateProfile={handleUpdateProfile}
          onImportWorkspace={handleImportWorkspace}
          onResetAllDemoData={handleResetAllDemoData}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  const { status, user, signOut } = useAuth();

  if (status !== 'authenticated' || !user) {
    return <AuthScreen />;
  }

  // Keying by user.id guarantees all in-memory remote state is discarded
  // immediately whenever the authenticated account changes.
  return (
    <AuthenticatedApp
      key={user.id}
      userId={user.id}
      userEmail={user.email ?? null}
      onSignOut={signOut}
    />
  );
}
