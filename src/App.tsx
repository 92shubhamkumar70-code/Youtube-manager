import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { NAV_ITEMS } from './components/layout/navigationConfig';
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

function parseHashPage(): PageId {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  const match = NAV_ITEMS.find((item) => item.id === hash);
  return match ? match.id : 'overview';
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>(() => parseHashPage());
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    loadWorkspaceState(),
  );
  const [viewState, setViewState] = useState<DataViewState>('populated');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // Sync workspace state to localStorage repository
  useEffect(() => {
    saveWorkspaceState(workspace);
  }, [workspace]);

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

  const handleUpdateProfile = useCallback((profile: CreatorProfile) => {
    setWorkspace((prev) => ({ ...prev, profile }));
  }, []);

  const handleUpdateProject = useCallback((updated: ContentProject) => {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
    }));
  }, []);

  const handleAddProject = useCallback(
    (project: Omit<ContentProject, 'id' | 'isLocalDraft'>) => {
      const created: ContentProject = {
        ...project,
        id: `prj-local-${Date.now()}`,
        isLocalDraft: true,
      };
      setWorkspace((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
      }));
      setSelectedProjectId(created.id);
    },
    [],
  );

  const handleAddBrief = useCallback(
    (brief: Omit<ResearchBrief, 'id' | 'savedAt' | 'isLocalDraft'>) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: ResearchBrief = {
        ...brief,
        id: `res-local-${Date.now()}`,
        savedAt: todayIso,
        isLocalDraft: true,
      };
      setWorkspace((prev) => ({
        ...prev,
        researchBriefs: [created, ...prev.researchBriefs],
      }));
    },
    [],
  );

  const handlePromoteBriefToStudio = useCallback(
    (brief: ResearchBrief) => {
      const created: ContentProject = {
        id: `prj-from-${Date.now()}`,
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
        productionChecklist: [
          { id: `p-${Date.now()}-1`, label: 'Draft hook & visual beats', done: false },
          { id: `p-${Date.now()}-2`, label: 'Record A-roll & demo clips', done: false },
        ],
        publishChecklist: [
          { id: `pub-${Date.now()}-1`, label: 'Primary & backup title written', done: false },
          { id: `pub-${Date.now()}-2`, label: 'Thumbnail exported (1280×720)', done: false },
        ],
        isLocalDraft: true,
      };
      setWorkspace((prev) => ({
        ...prev,
        projects: [created, ...prev.projects],
      }));
      setSelectedProjectId(created.id);
      handleNavigate('studio');
    },
    [handleNavigate],
  );

  const handleToggleMilestone = useCallback((milestoneId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      milestones: prev.milestones.map((m) =>
        m.id === milestoneId ? { ...m, done: !m.done } : m,
      ),
    }));
  }, []);

  const handleAddLearningNote = useCallback(
    (note: Omit<LearningNote, 'id' | 'createdAt' | 'isLocalDraft'>) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: LearningNote = {
        ...note,
        id: `ln-local-${Date.now()}`,
        createdAt: todayIso,
        isLocalDraft: true,
      };
      setWorkspace((prev) => ({
        ...prev,
        learningNotes: [created, ...prev.learningNotes],
      }));
    },
    [],
  );

  const handleToggleAgentPlan = useCallback((agentId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      agentPlans: {
        ...prev.agentPlans,
        [agentId]: !prev.agentPlans[agentId],
      },
    }));
  }, []);

  const handleResetAllDemoData = useCallback(() => {
    const fresh = resetWorkspaceState();
    setWorkspace(fresh);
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
      headerAction={headerAction}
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
        />
      )}

      {activePage === 'settings' && (
        <SettingsPage
          profile={workspace.profile}
          viewState={viewState}
          onChangeViewState={setViewState}
          onUpdateProfile={handleUpdateProfile}
          onResetAllDemoData={handleResetAllDemoData}
        />
      )}
    </AppShell>
  );
}
