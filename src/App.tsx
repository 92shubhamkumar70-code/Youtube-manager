import { useCallback, useEffect, useRef, useState } from 'react';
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
  userEmail: string | null;
  onSignOut: () => Promise<AuthActionResult>;
}

function AuthenticatedApp({ userEmail, onSignOut }: AuthenticatedAppProps) {
  const [initialLoad] = useState(() => loadWorkspaceState());
  const [activePage, setActivePage] = useState<PageId>(() => parseHashPage());
  const [workspace, setWorkspace] = useState<WorkspaceState>(initialLoad.state);
  const [storageWarning, setStorageWarning] = useState<string | null>(
    initialLoad.warning,
  );
  const [viewState, setViewState] = useState<DataViewState>('populated');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Prevent silently overwriting corrupt/recoverable localStorage data until the
  // user makes an explicit edit, imports a backup, or resets demo data.
  const preserveRawRef = useRef<boolean>(initialLoad.preserveRawStorage);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (preserveRawRef.current) {
      return;
    }
    const result = saveWorkspaceState(workspace);
    if (!result.ok) {
      setStorageWarning(result.error);
    }
  }, [workspace]);

  const markUserMutation = useCallback(() => {
    preserveRawRef.current = false;
  }, []);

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
      markUserMutation();
      setWorkspace((prev) => ({ ...prev, profile }));
    },
    [markUserMutation],
  );

  const handleUpdateProject = useCallback(
    (updated: ContentProject) => {
      markUserMutation();
      setWorkspace((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
      }));
    },
    [markUserMutation],
  );

  const handleAddProject = useCallback(
    (project: Omit<ContentProject, 'id' | 'isLocalDraft'>) => {
      markUserMutation();
      const created: ContentProject = {
        ...project,
        id: generateId('prj'),
        isLocalDraft: true,
      };
      setWorkspace((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
      }));
      setSelectedProjectId(created.id);
    },
    [markUserMutation],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      markUserMutation();
      setWorkspace((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
      }));
      setSelectedProjectId((current) => (current === projectId ? null : current));
    },
    [markUserMutation],
  );

  const handleAddBrief = useCallback(
    (brief: Omit<ResearchBrief, 'id' | 'savedAt' | 'isLocalDraft'>) => {
      markUserMutation();
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: ResearchBrief = {
        ...brief,
        id: generateId('res'),
        savedAt: todayIso,
        isLocalDraft: true,
      };
      setWorkspace((prev) => ({
        ...prev,
        researchBriefs: [created, ...prev.researchBriefs],
      }));
    },
    [markUserMutation],
  );

  const handleDeleteBrief = useCallback(
    (briefId: string) => {
      markUserMutation();
      setWorkspace((prev) => ({
        ...prev,
        researchBriefs: prev.researchBriefs.filter((b) => b.id !== briefId),
      }));
    },
    [markUserMutation],
  );

  const handlePromoteBriefToStudio = useCallback(
    (brief: ResearchBrief) => {
      markUserMutation();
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
      setWorkspace((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
      }));
      setSelectedProjectId(created.id);
      handleNavigate('studio');
    },
    [handleNavigate, markUserMutation],
  );

  const handleToggleMilestone = useCallback(
    (milestoneId: string) => {
      markUserMutation();
      setWorkspace((prev) => ({
        ...prev,
        milestones: prev.milestones.map((m) =>
          m.id === milestoneId ? { ...m, done: !m.done } : m,
        ),
      }));
    },
    [markUserMutation],
  );

  const handleAddLearningNote = useCallback(
    (note: Omit<LearningNote, 'id' | 'createdAt' | 'isLocalDraft'>) => {
      markUserMutation();
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: LearningNote = {
        ...note,
        id: generateId('ln'),
        createdAt: todayIso,
        isLocalDraft: true,
      };
      setWorkspace((prev) => ({
        ...prev,
        learningNotes: [created, ...prev.learningNotes],
      }));
    },
    [markUserMutation],
  );

  const handleDeleteLearningNote = useCallback(
    (noteId: string) => {
      markUserMutation();
      setWorkspace((prev) => ({
        ...prev,
        learningNotes: prev.learningNotes.filter((n) => n.id !== noteId),
      }));
    },
    [markUserMutation],
  );

  const handleToggleAgentPlan = useCallback(
    (agentId: string) => {
      markUserMutation();
      setWorkspace((prev) => ({
        ...prev,
        agentPlans: {
          ...prev.agentPlans,
          [agentId]: !prev.agentPlans[agentId],
        },
      }));
    },
    [markUserMutation],
  );

  const handleImportWorkspace = useCallback((imported: WorkspaceState) => {
    preserveRawRef.current = false;
    setWorkspace(imported);
    const saveResult = saveWorkspaceState(imported);
    setStorageWarning(saveResult.ok ? null : saveResult.error);
    setSelectedProjectId(null);
    setViewState('populated');
  }, []);

  const handleResetAllDemoData = useCallback(() => {
    preserveRawRef.current = false;
    const { state: fresh, storageError } = resetWorkspaceState();
    setWorkspace(fresh);
    setStorageWarning(storageError);
    setViewState('populated');
    setSelectedProjectId(null);
  }, []);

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

  if (status !== 'authenticated') {
    return <AuthScreen />;
  }

  return (
    <AuthenticatedApp
      userEmail={user?.email ?? null}
      onSignOut={signOut}
    />
  );
}
