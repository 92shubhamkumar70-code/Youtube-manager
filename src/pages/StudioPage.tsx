import {
  AlertCircle,
  Check,
  CheckSquare,
  Loader2,
  Plus,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { Drawer } from '../components/ui/Drawer';
import { MediaThumb } from '../components/ui/MediaThumb';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import {
  classifyProjectSyncTarget,
  type UiMutationResult,
} from '../services/cloudWorkspaceActions';
import type {
  ContentProject,
  DataViewState,
  ProductionStage,
  VideoFormat,
} from '../types/domain';
import {
  createDefaultProductionChecklist,
  createDefaultPublishChecklist,
} from '../utils/checklists';
import { formatMonthDay } from '../utils/format';

interface StudioPageProps {
  projects: ContentProject[];
  cloudProjectIds?: readonly string[];
  blockedDemoDbIds?: readonly string[];
  viewState: DataViewState;
  onResetViewState: () => void;
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onUpdateProject: (project: ContentProject) => Promise<UiMutationResult>;
  onAddProject: (
    project: Omit<ContentProject, 'id' | 'isLocalDraft'>,
  ) => Promise<UiMutationResult>;
  onDeleteProject: (projectId: string) => Promise<UiMutationResult>;
}

const STAGES: ProductionStage[] = [
  'Idea',
  'Scripting',
  'Recording',
  'Editing',
  'Packaging',
  'Ready',
];

export function StudioPage({
  projects,
  cloudProjectIds = [],
  blockedDemoDbIds = [],
  viewState,
  onResetViewState,
  selectedProjectId,
  onSelectProject,
  onUpdateProject,
  onAddProject,
  onDeleteProject,
}: StudioPageProps) {
  const [stageFilter, setStageFilter] = useState<'All' | ProductionStage>('All');
  const [layoutMode, setLayoutMode] = useState<'board' | 'list'>('list');
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const cloudIdSet = useMemo(() => new Set(cloudProjectIds), [cloudProjectIds]);
  const blockedDemoSet = useMemo(() => new Set(blockedDemoDbIds), [blockedDemoDbIds]);

  // Create draft form state
  const [newTitle, setNewTitle] = useState('');
  const [newFormat, setNewFormat] = useState<VideoFormat>('Long-form');
  const [newPillar, setNewPillar] = useState('Deep-Dive Systems');
  const [newDate, setNewDate] = useState('');
  const [newHook, setNewHook] = useState('');
  const [createStatus, setCreateStatus] = useState<'idle' | 'saving' | 'error'>('idle');
  const [createError, setCreateError] = useState<string | null>(null);

  // Explicit editor draft state (prevents per-keystroke Supabase writes)
  const [draftStage, setDraftStage] = useState<ProductionStage>('Idea');
  const [draftDate, setDraftDate] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftAltTitle, setDraftAltTitle] = useState('');
  const [draftHook, setDraftHook] = useState('');
  const [draftThumbConcept, setDraftThumbConcept] = useState('');

  const [editStatus, setEditStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const [editMessage, setEditMessage] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<ContentProject | null>(null);

  const [deleteStatus, setDeleteStatus] = useState<'idle' | 'deleting' | 'error'>('idle');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const activeSyncTarget = useMemo(
    () =>
      activeProject
        ? classifyProjectSyncTarget(activeProject.id, cloudIdSet, blockedDemoSet)
        : null,
    [activeProject, cloudIdSet, blockedDemoSet],
  );

  useEffect(() => {
    setConfirmDelete(false);
    setDeleteStatus('idle');
    setDeleteError(null);
    setEditStatus('idle');
    setEditMessage(null);
    setEditError(null);
    setPendingUpdate(null);
  }, [selectedProjectId]);

  useEffect(() => {
    if (!activeProject) return;
    setDraftStage(activeProject.stage);
    setDraftDate(activeProject.scheduledDate ?? '');
    setDraftTitle(activeProject.title);
    setDraftAltTitle(activeProject.alternateTitle);
    setDraftHook(activeProject.hookDraft);
    setDraftThumbConcept(activeProject.thumbnailConcept);
  }, [activeProject]);

  const visibleProjects = useMemo(() => {
    if (stageFilter === 'All') return projects;
    return projects.filter((p) => p.stage === stageFilter);
  }, [projects, stageFilter]);

  const isDirty = useMemo(() => {
    if (!activeProject) return false;
    return (
      draftStage !== activeProject.stage ||
      (draftDate || null) !== activeProject.scheduledDate ||
      draftTitle !== activeProject.title ||
      draftAltTitle !== activeProject.alternateTitle ||
      draftHook !== activeProject.hookDraft ||
      draftThumbConcept !== activeProject.thumbnailConcept
    );
  }, [
    activeProject,
    draftStage,
    draftDate,
    draftTitle,
    draftAltTitle,
    draftHook,
    draftThumbConcept,
  ]);

  const submitCreate = async () => {
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setCreateStatus('error');
      setCreateError('Working title is required.');
      return;
    }

    setCreateStatus('saving');
    setCreateError(null);

    const result = await onAddProject({
      title: trimmed,
      alternateTitle: '',
      format: newFormat,
      stage: 'Idea',
      pillar: newPillar,
      scheduledDate: newDate || null,
      targetDuration: newFormat === 'Short' ? '0:45' : '10:00',
      thumbTone: 'slate',
      hookDraft: newHook.trim() || 'Draft opening hook here before scripting.',
      outline: [
        '00:00 — Cold open proof frame',
        '01:00 — Main demonstration',
        'Recap & next step',
      ],
      thumbnailConcept: 'Describe a single focal visual with strong lighting contrast.',
      descriptionDraft: '',
      chaptersDraft: [],
      tags: [],
      productionChecklist: createDefaultProductionChecklist(),
      publishChecklist: createDefaultPublishChecklist(),
    });

    if (!result.ok) {
      if (result.stale) return;
      setCreateStatus('error');
      setCreateError(`(${result.error.category}) ${result.error.message}`);
      return;
    }

    setCreateStatus('idle');
    setCreateError(null);
    setNewTitle('');
    setNewDate('');
    setNewHook('');
    setCreateOpen(false);
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    void submitCreate();
  };

  const runUpdate = async (updated: ContentProject) => {
    setEditStatus('saving');
    setEditMessage(null);
    setEditError(null);
    setPendingUpdate(updated);

    const result = await onUpdateProject(updated);
    if (!result.ok) {
      if (result.stale) return;
      setEditStatus('error');
      setEditError(`(${result.error.category}) ${result.error.message}`);
      return;
    }

    setPendingUpdate(null);
    setEditStatus('saved');
    setEditMessage(result.message);
  };

  const handleSaveEditorChanges = () => {
    if (!activeProject || editStatus === 'saving') return;
    if (!draftTitle.trim()) {
      setEditStatus('error');
      setEditError('Primary title cannot be empty.');
      return;
    }
    void runUpdate({
      ...activeProject,
      stage: draftStage,
      scheduledDate: draftDate || null,
      title: draftTitle.trim(),
      alternateTitle: draftAltTitle,
      hookDraft: draftHook,
      thumbnailConcept: draftThumbConcept,
    });
  };

  const toggleChecklistItem = (project: ContentProject, itemId: string) => {
    if (editStatus === 'saving') return;
    void runUpdate({
      ...project,
      productionChecklist: project.productionChecklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item,
      ),
    });
  };

  const runDelete = async (projectId: string) => {
    setDeleteStatus('deleting');
    setDeleteError(null);
    const result = await onDeleteProject(projectId);
    if (!result.ok) {
      if (result.stale) return;
      setDeleteStatus('error');
      setDeleteError(`(${result.error.category}) ${result.error.message}`);
      return;
    }
    setDeleteStatus('idle');
    setConfirmDelete(false);
    onSelectProject(null);
  };

  const renderOriginLabel = (project: ContentProject) => {
    const target = classifyProjectSyncTarget(project.id, cloudIdSet, blockedDemoSet);
    if (target === 'cloud') {
      return <span className="text-[#34D399]">Cloud</span>;
    }
    if (target === 'demo_local_only') {
      return <span className="text-[#A3ADBD]">Demo (local only)</span>;
    }
    return <span className="text-[#FCD34D]">Local draft</span>;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#A3ADBD]">
          Move video concepts from initial idea to ready-to-publish draft. New drafts and edits on cloud projects save to Supabase on explicit actions.
        </p>
        <button
          type="button"
          onClick={() => {
            setCreateStatus('idle');
            setCreateError(null);
            setCreateOpen(true);
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#F1F3F6] px-4 py-2 text-xs sm:text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New video draft
        </button>
      </div>

      <DemoNotice
        message="Bundled demo projects stay local only and are never uploaded automatically. AI script and thumbnail generation remain disconnected."
        compact
      />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No studio projects yet"
        emptyDescription="Create a new video draft or restore demo projects to explore the production workflow."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="space-y-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="overflow-x-auto pb-1">
              <SegmentedControl
                ariaLabel="Filter projects by stage"
                value={stageFilter}
                onChange={setStageFilter}
                options={[
                  { value: 'All', label: 'All' },
                  ...STAGES.map((s) => ({ value: s, label: s })),
                ]}
              />
            </div>

            <SegmentedControl
              ariaLabel="Studio layout"
              value={layoutMode}
              onChange={setLayoutMode}
              options={[
                { value: 'list', label: 'List view' },
                { value: 'board', label: 'Pipeline board' },
              ]}
            />
          </div>

          {layoutMode === 'list' ? (
            <div className="rounded-xl border border-[#232833] bg-[#12151B] divide-y divide-[#1E232D]">
              {visibleProjects.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-[#768195]">
                  No video drafts in the &ldquo;{stageFilter}&rdquo; stage yet.
                </div>
              ) : (
                visibleProjects.map((project) => {
                  const doneCount = project.productionChecklist.filter((c) => c.done).length;
                  const totalCount = project.productionChecklist.length;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => onSelectProject(project.id)}
                      className="flex w-full flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between text-left transition-colors hover:bg-[#171B22] cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <MediaThumb
                          src={project.thumbnailUrl}
                          alt={project.title}
                          tone={project.thumbTone}
                          durationLabel={project.targetDuration}
                          className="w-24 shrink-0 sm:w-28"
                        />
                        <div className="min-w-0">
                          <div className="line-clamp-1 text-sm font-semibold text-[#F1F3F6]">
                            {project.title}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#768195]">
                            <span className="text-[#A3ADBD]">{project.stage}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.format}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.pillar}</span>
                            <span aria-hidden="true">·</span>
                            {renderOriginLabel(project)}
                          </div>
                        </div>
                      </div>

                      <div className="flex w-full items-center justify-between gap-6 border-t border-[#1E232D]/70 pt-2.5 sm:w-auto sm:border-t-0 sm:pt-0 shrink-0 text-xs">
                        <div className="text-left sm:text-right">
                          <div className="font-mono text-[#F1F3F6] tabular-nums">
                            {project.scheduledDate
                              ? formatMonthDay(project.scheduledDate)
                              : 'Unscheduled'}
                          </div>
                          <div className="text-[11px] text-[#768195]">Target date</div>
                        </div>
                        <div className="text-left sm:text-right">
                          <div className="font-mono text-[#F1F3F6] tabular-nums">
                            {doneCount}/{totalCount}
                          </div>
                          <div className="text-[11px] text-[#768195]">Tasks done</div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {STAGES.map((stage) => {
                const items = projects.filter((p) => p.stage === stage);
                return (
                  <div
                    key={stage}
                    className="flex flex-col rounded-xl border border-[#232833] bg-[#12151B] p-4"
                  >
                    <div className="flex items-center justify-between pb-3 border-b border-[#1E232D]">
                      <h3 className="text-sm font-semibold text-[#F1F3F6]">{stage}</h3>
                      <span className="font-mono text-xs text-[#768195] tabular-nums">
                        {items.length}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {items.length === 0 ? (
                        <p className="py-4 text-xs text-[#768195]">No drafts here</p>
                      ) : (
                        items.map((project) => (
                          <button
                            key={project.id}
                            type="button"
                            onClick={() => onSelectProject(project.id)}
                            className="w-full rounded-lg border border-[#232833] bg-[#171B22] p-3 text-left transition-colors hover:border-[#3A4354] cursor-pointer"
                          >
                            <div className="line-clamp-2 text-xs font-medium text-[#F1F3F6]">
                              {project.title}
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[11px] text-[#768195]">
                              <span>{project.format}</span>
                              <span className="font-mono tabular-nums">
                                {project.scheduledDate
                                  ? formatMonthDay(project.scheduledDate)
                                  : 'Unscheduled'}
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DataStateBoundary>

      {/* Project Editor Drawer */}
      <Drawer
        open={Boolean(activeProject)}
        onClose={() => onSelectProject(null)}
        title={activeProject?.title ?? ''}
        subtitle={
          activeProject
            ? `${activeProject.format} · ${activeProject.pillar} · ${
                activeSyncTarget === 'cloud'
                  ? 'Synced with Supabase'
                  : activeSyncTarget === 'demo_local_only'
                  ? 'Demo project (local only)'
                  : 'Local draft (not uploaded)'
              }`
            : undefined
        }
        footer={
          activeProject && (
            <div className="space-y-3">
              {deleteStatus === 'error' && deleteError && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-lg border border-[#3F2020] bg-[#1A1113] px-3 py-2.5 text-xs text-[#F87171] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="leading-relaxed">
                      Delete failed — project kept. {deleteError}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void runDelete(activeProject.id)}
                    className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-md border border-[#2F3645] bg-[#171B22] px-2.5 py-1 text-xs font-medium text-[#F1F3F6] hover:bg-[#1C212A] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Retry delete
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                {confirmDelete ? (
                  <>
                    <span className="text-xs text-[#F87171]">
                      {activeSyncTarget === 'cloud'
                        ? 'Delete this cloud project permanently?'
                        : 'Delete this local/demo draft from this view?'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deleteStatus === 'deleting'}
                        onClick={() => {
                          setConfirmDelete(false);
                          setDeleteError(null);
                        }}
                        className="min-h-[38px] rounded-lg border border-[#2F3645] px-3 py-1.5 text-xs text-[#A3ADBD] hover:bg-[#171B22] disabled:opacity-60 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deleteStatus === 'deleting'}
                        onClick={() => void runDelete(activeProject.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#E5483A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#D43D2F] disabled:opacity-60 cursor-pointer"
                      >
                        {deleteStatus === 'deleting' && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        )}
                        {deleteStatus === 'deleting' ? 'Deleting…' : 'Confirm delete'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#3F2020] bg-[#1A1113] px-3 py-1.5 text-xs font-medium text-[#F87171] hover:bg-[#241619] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete draft
                    </button>

                    <button
                      type="button"
                      disabled={editStatus === 'saving' || !isDirty}
                      onClick={handleSaveEditorChanges}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F1F3F6] px-4 py-1.5 text-xs font-medium text-[#0B0D10] hover:bg-white disabled:opacity-50 cursor-pointer"
                    >
                      {editStatus === 'saving' && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      {editStatus === 'saving'
                        ? 'Saving…'
                        : activeSyncTarget === 'cloud'
                        ? 'Save to cloud'
                        : 'Save local edits'}
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        }
      >
        {activeProject && (
          <div className="space-y-5">
            {editStatus === 'saved' && editMessage && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-[#1E3A2F] bg-[#0F1B16] px-3 py-2 text-xs text-[#34D399]"
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{editMessage}</span>
              </div>
            )}

            {editStatus === 'error' && editError && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-lg border border-[#3F2020] bg-[#1A1113] px-3 py-2.5 text-xs text-[#F87171] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="leading-relaxed">
                    Save failed — previous saved state preserved. {editError}
                  </span>
                </div>
                {pendingUpdate && (
                  <button
                    type="button"
                    onClick={() => void runUpdate(pendingUpdate)}
                    className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-md border border-[#2F3645] bg-[#171B22] px-2.5 py-1 text-xs font-medium text-[#F1F3F6] hover:bg-[#1C212A] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Retry
                  </button>
                )}
              </div>
            )}

            {activeSyncTarget !== 'cloud' && (
              <div className="rounded-lg border border-[#232833] bg-[#12151B] px-3 py-2 text-xs text-[#A3ADBD]">
                {activeSyncTarget === 'demo_local_only'
                  ? 'This is a bundled demo project. Edits stay local only and will never be uploaded to Supabase.'
                  : 'This draft exists locally only and has not been uploaded to Supabase.'}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prj-stage" className="block text-xs font-medium text-[#A3ADBD]">
                  Pipeline stage
                </label>
                <select
                  id="prj-stage"
                  value={draftStage}
                  onChange={(e) => setDraftStage(e.target.value as ProductionStage)}
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-1.5 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prj-date" className="block text-xs font-medium text-[#A3ADBD]">
                  Scheduled date
                </label>
                <input
                  id="prj-date"
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-1.5 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prj-title" className="block text-xs font-medium text-[#A3ADBD]">
                Primary title
              </label>
              <input
                id="prj-title"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-1.5 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>

            <div>
              <label htmlFor="prj-alt-title" className="block text-xs font-medium text-[#A3ADBD]">
                Alternate title draft (A/B test)
              </label>
              <input
                id="prj-alt-title"
                value={draftAltTitle}
                onChange={(e) => setDraftAltTitle(e.target.value)}
                placeholder="Write a second framing angle..."
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-1.5 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>

            <div>
              <label htmlFor="prj-hook" className="block text-xs font-medium text-[#A3ADBD]">
                Opening hook draft (first 15 seconds)
              </label>
              <textarea
                id="prj-hook"
                rows={3}
                value={draftHook}
                onChange={(e) => setDraftHook(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>

            <div>
              <label htmlFor="prj-thumb" className="block text-xs font-medium text-[#A3ADBD]">
                Thumbnail concept
              </label>
              <textarea
                id="prj-thumb"
                rows={2}
                value={draftThumbConcept}
                onChange={(e) => setDraftThumbConcept(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#A3ADBD]">Outline beats</h3>
              <ul className="mt-2 space-y-1.5 rounded-lg border border-[#232833] bg-[#12151B] p-3 text-xs text-[#A3ADBD]">
                {activeProject.outline.map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#A3ADBD]">Production checklist</h3>
              <div className="mt-2 divide-y divide-[#1E232D] rounded-lg border border-[#232833] bg-[#12151B]">
                {activeProject.productionChecklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={editStatus === 'saving'}
                    onClick={() => toggleChecklistItem(activeProject, item.id)}
                    className="flex w-full min-h-[44px] items-center gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-[#171B22] disabled:opacity-60 cursor-pointer"
                  >
                    {item.done ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-[#586275]" aria-hidden="true" />
                    )}
                    <span className={item.done ? 'line-through text-[#768195]' : 'text-[#F1F3F6]'}>
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* New Project Drawer */}
      <Drawer
        open={createOpen}
        onClose={() => {
          if (createStatus !== 'saving') setCreateOpen(false);
        }}
        title="New video draft"
        subtitle="Saves this new user-created project directly to Supabase"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {createStatus === 'error' && createError && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-lg border border-[#3F2020] bg-[#1A1113] px-3 py-2.5 text-xs text-[#F87171] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="leading-relaxed">
                  Could not create project. {createError}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void submitCreate()}
                className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-md border border-[#2F3645] bg-[#171B22] px-2.5 py-1 text-xs font-medium text-[#F1F3F6] hover:bg-[#1C212A] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          <div>
            <label htmlFor="np-title" className="block text-xs font-medium text-[#A3ADBD]">
              Working title
            </label>
            <input
              id="np-title"
              required
              disabled={createStatus === 'saving'}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., How I Sound Treat a Small Desk Corner"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="np-format" className="block text-xs font-medium text-[#A3ADBD]">
                Format
              </label>
              <select
                id="np-format"
                disabled={createStatus === 'saving'}
                value={newFormat}
                onChange={(e) => setNewFormat(e.target.value as VideoFormat)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
              >
                <option value="Long-form">Long-form</option>
                <option value="Short">Short</option>
                <option value="Live">Live</option>
              </select>
            </div>
            <div>
              <label htmlFor="np-date" className="block text-xs font-medium text-[#A3ADBD]">
                Target date (optional)
              </label>
              <input
                id="np-date"
                type="date"
                disabled={createStatus === 'saving'}
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label htmlFor="np-pillar" className="block text-xs font-medium text-[#A3ADBD]">
              Content pillar
            </label>
            <select
              id="np-pillar"
              disabled={createStatus === 'saving'}
              value={newPillar}
              onChange={(e) => setNewPillar(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
            >
              <option value="Deep-Dive Systems">Deep-Dive Systems</option>
              <option value="Tool Breakdowns">Tool Breakdowns</option>
              <option value="Creator Case Studies">Creator Case Studies</option>
            </select>
          </div>

          <div>
            <label htmlFor="np-hook" className="block text-xs font-medium text-[#A3ADBD]">
              Initial hook idea
            </label>
            <textarea
              id="np-hook"
              rows={3}
              disabled={createStatus === 'saving'}
              value={newHook}
              onChange={(e) => setNewHook(e.target.value)}
              placeholder="Opening line or visual proof frame..."
              className="mt-1.5 w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={createStatus === 'saving'}
              onClick={() => setCreateOpen(false)}
              className="min-h-[42px] rounded-lg border border-[#2F3645] px-4 py-2 text-sm font-medium text-[#A3ADBD] hover:bg-[#171B22] hover:text-[#F1F3F6] disabled:opacity-60 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createStatus === 'saving'}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F1F3F6] px-5 py-2 text-sm font-medium text-[#0B0D10] hover:bg-white disabled:opacity-60 cursor-pointer"
            >
              {createStatus === 'saving' && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {createStatus === 'saving' ? 'Saving…' : 'Create draft'}
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
