import { AlertCircle, AlertTriangle, Cloud, Loader2, RefreshCw } from 'lucide-react';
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
  const [viewState, setViewState] = useState<DataViewState>('populated');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Refs prevent accidental LocalStorage overwrites and drop stale async loads.
  const preserveRawRef = useRef<boolean>(initialLoad.preserveRawStorage);
  const localWorkspaceRef = useRef<WorkspaceState>(initialLoad.state);
  const remoteSnapshotRef = useRef<RemoteWorkspaceSnapshot>(remoteSnapshot);
  const loadSeqRef = useRef(0);

  localWorkspaceRef.current = localWorkspace;
  remoteSnapshotRef.current = remoteSnapshot;

  // Read-only Phase 2.2C1 cloud workspace load (never writes to Supabase or LocalStorage).
  useEffect(() => {
    const seq = ++loadSeqRef.current;
    let active = true;
    const isStale = () => !active || loadSeqRef.current !== seq;

    setRemoteSnapshot(createInitialRemoteSnapshot(userId));

    (async () => {
      const nextSnapshot = await executeRemoteWorkspaceLoad({
        userId,
        localFallback: localWorkspaceRef.current,
        isStale,
      });
      if (!nextSnapshot || isStale()) return;
      setRemoteSnapshot(nextSnapshot);
      // Clear any selected project ID from a previous view source when switching.
      setSelectedProjectId(null);
    })();

    return () => {
      active = false;
    };
  }, [userId, remoteReloadAttempt]);

  const handleRetryRemoteLoad = useCallback(() => {
    setRemoteReloadAttempt((n) => n + 1);
  }, []);

  // Persist LocalStorage ONLY on explicit local user edits while NOT viewing remote data
  // and NOT during loading/account-switching.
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

  // Applies user edits strictly in-memory when viewing read-only remote data,
  // or updates localWorkspace + marks explicit local mutation when viewing local data.
  const applyWorkspaceMutation = useCallback(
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

  const handleUpdateProfile = useCallback(
    (profile: CreatorProfile) => {
      applyWorkspaceMutation((prev) => ({ ...prev, profile }));
    },
    [applyWorkspaceMutation],
  );

  const handleUpdateProject = useCallback(
    (updated: ContentProject) => {
      applyWorkspaceMutation((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
      }));
    },
    [applyWorkspaceMutation],
  );

  const handleAddProject = useCallback(
    (project: Omit<ContentProject, 'id' | 'isLocalDraft'>) => {
      const created: ContentProject = {
        ...project,
        id: generateId('prj'),
        isLocalDraft: true,
      };
      applyWorkspaceMutation((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
      }));
      setSelectedProjectId(created.id);
    },
    [applyWorkspaceMutation],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      applyWorkspaceMutation((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
      }));
      setSelectedProjectId((current) => (current === projectId ? null : current));
    },
    [applyWorkspaceMutation],
  );

  const handleAddBrief = useCallback(
    (brief: Omit<ResearchBrief, 'id' | 'savedAt' | 'isLocalDraft'>) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: ResearchBrief = {
        ...brief,
        id: generateId('res'),
        savedAt: todayIso,
        isLocalDraft: true,
      };
      applyWorkspaceMutation((prev) => ({
        ...prev,
        researchBriefs: [created, ...prev.researchBriefs],
      }));
    },
    [applyWorkspaceMutation],
  );

  const handleDeleteBrief = useCallback(
    (briefId: string) => {
      applyWorkspaceMutation((prev) => ({
        ...prev,
        researchBriefs: prev.researchBriefs.filter((b) => b.id !== briefId),
      }));
    },
    [applyWorkspaceMutation],
  );

  const handlePromoteBriefToStudio = useCallback(
    (brief: ResearchBrief) => {
      const created: ContentProject = {
        id: generateId('prj'),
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
        isLocalDraft: true,
      };
      applyWorkspaceMutation((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
      }));
      setSelectedProjectId(created.id);
      handleNavigate('studio');
    },
    [applyWorkspaceMutation, handleNavigate],
  );

  const handleToggleMilestone = useCallback(
    (milestoneId: string) => {
      applyWorkspaceMutation((prev) => ({
        ...prev,
        milestones: prev.milestones.map((m) =>
          m.id === milestoneId ? { ...m, done: !m.done } : m,
        ),
      }));
    },
    [applyWorkspaceMutation],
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
      applyWorkspaceMutation((prev) => ({
        ...prev,
        learningNotes: [created, ...prev.learningNotes],
      }));
    },
    [applyWorkspaceMutation],
  );

  const handleDeleteLearningNote = useCallback(
    (noteId: string) => {
      applyWorkspaceMutation((prev) => ({
        ...prev,
        learningNotes: prev.learningNotes.filter((n) => n.id !== noteId),
      }));
    },
    [applyWorkspaceMutation],
  );

  const handleToggleAgentPlan = useCallback(
    (agentId: string) => {
      applyWorkspaceMutation((prev) => ({
        ...prev,
        agentPlans: {
          ...prev.agentPlans,
          [agentId]: !prev.agentPlans[agentId],
        },
      }));
    },
    [applyWorkspaceMutation],
  );

  const handleImportWorkspace = useCallback(
    (imported: WorkspaceState) => {
      const snap = remoteSnapshotRef.current;
      if (snap.userId === userId && snap.source === 'remote') {
        setStorageWarning(
          'JSON import is disabled while previewing the read-only cloud workspace so your local browser backup stays untouched.',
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
        'Resetting demo data is disabled while previewing the read-only cloud workspace so your local browser backup stays untouched.',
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

  const remoteStatusBanner = bannerContent ? (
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
  ) : undefined;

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
            Checking Supabase in read-only mode. Your local browser backup stays untouched.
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
