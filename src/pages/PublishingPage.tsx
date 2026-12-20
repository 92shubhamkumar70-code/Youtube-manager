import {
  AlertCircle,
  Check,
  CheckSquare,
  ChevronRight,
  Loader2,
  RefreshCw,
  Square,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { Drawer } from '../components/ui/Drawer';
import { MediaThumb } from '../components/ui/MediaThumb';
import { SectionHeader } from '../components/ui/SectionHeader';
import type { UiMutationResult } from '../services/cloudWorkspaceActions';
import type { ContentProject, DataViewState } from '../types/domain';
import { formatMonthDay } from '../utils/format';

interface PublishingPageProps {
  projects: ContentProject[];
  viewState: DataViewState;
  onResetViewState: () => void;
  onUpdateProject: (project: ContentProject) => Promise<UiMutationResult>;
}

export function PublishingPage({
  projects,
  viewState,
  onResetViewState,
  onUpdateProject,
}: PublishingPageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<ContentProject | null>(null);

  useEffect(() => {
    setSaveStatus('idle');
    setSaveMessage(null);
    setSaveError(null);
    setPendingUpdate(null);
  }, [selectedId]);

  const queue = useMemo(() => {
    return [...projects].sort((a, b) => {
      if (a.scheduledDate && b.scheduledDate) {
        return a.scheduledDate.localeCompare(b.scheduledDate);
      }
      if (a.scheduledDate) return -1;
      if (b.scheduledDate) return 1;
      return a.title.localeCompare(b.title);
    });
  }, [projects]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) ?? null,
    [projects, selectedId],
  );

  const runUpdate = async (updated: ContentProject) => {
    setSaveStatus('saving');
    setSaveMessage(null);
    setSaveError(null);
    setPendingUpdate(updated);
    const result = await onUpdateProject(updated);
    if (!result.ok) {
      if (result.stale) return;
      setSaveStatus('error');
      setSaveError(`(${result.error.category}) ${result.error.message}`);
      return;
    }
    setPendingUpdate(null);
    setSaveStatus('saved');
    setSaveMessage(result.message);
  };

  const togglePublishItem = (project: ContentProject, itemId: string) => {
    if (saveStatus === 'saving') return;
    void runUpdate({
      ...project,
      publishChecklist: project.publishChecklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item,
      ),
    });
  };

  return (
    <div className="space-y-8">
      <p className="text-sm text-[#A3ADBD]">
        Review pre-flight packaging checklists, descriptions, and chapter timestamps before manually uploading in YouTube Studio.
      </p>

      <DemoNotice
        message="Direct YouTube upload and scheduling are disabled in Phase 1. Use these checklists locally to prepare releases before publishing manually."
        compact
      />

      <DataStateBoundary
        state={viewState}
        emptyTitle="Release queue is empty"
        emptyDescription="Create a draft inside AI Video Studio or restore demo projects to track publishing readiness."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <section className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6">
          <SectionHeader
            title="Release readiness queue"
            description="Select any video to check off packaging items and inspect metadata."
          />

          <div className="mt-5 divide-y divide-[#1E232D]">
            {queue.map((project) => {
              const done = project.publishChecklist.filter((c) => c.done).length;
              const total = project.publishChecklist.length;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              const isComplete = total > 0 && done === total;

              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => setSelectedId(project.id)}
                  className="group flex w-full flex-col gap-4 py-4 text-left transition-colors hover:bg-[#171B22]/60 sm:flex-row sm:items-center sm:justify-between -mx-2 px-2 rounded-lg cursor-pointer"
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
                        <span>{project.format}</span>
                        <span aria-hidden="true">·</span>
                        <span>{project.stage}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {project.scheduledDate
                            ? formatMonthDay(project.scheduledDate)
                            : 'Unscheduled'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex w-full items-center justify-between gap-4 border-t border-[#1E232D]/70 pt-2.5 sm:w-auto sm:border-t-0 sm:pt-0 shrink-0">
                    <div className="flex-1 max-w-[200px] sm:w-36 sm:flex-none">
                      <div className="flex items-center justify-between text-xs">
                        <span className={isComplete ? 'text-[#34D399]' : 'text-[#A3ADBD]'}>
                          {isComplete ? 'Checklist done' : 'In prep'}
                        </span>
                        <span className="font-mono text-[#F1F3F6] tabular-nums">
                          {done}/{total}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1C212A]">
                        <div
                          className={`h-full rounded-full ${
                            isComplete ? 'bg-[#34D399]' : 'bg-[#E5483A]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[#586275] transition-transform group-hover:translate-x-0.5 group-hover:text-[#A3ADBD]"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </DataStateBoundary>

      <Drawer
        open={Boolean(activeProject)}
        onClose={() => setSelectedId(null)}
        title={activeProject?.title ?? ''}
        subtitle={
          activeProject
            ? `Manual YouTube Studio checklist · Target ${
                activeProject.scheduledDate
                  ? formatMonthDay(activeProject.scheduledDate)
                  : 'Unscheduled'
              }`
            : undefined
        }
        footer={
          <p className="text-xs text-[#768195] text-center">
            Manual upload required in Phase 1 · YouTube API publishing planned for Phase 3
          </p>
        }
      >
        {activeProject && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-[#A3ADBD]">
                  Pre-flight checklist
                </h3>
                {saveStatus === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#A3ADBD]">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Saving…
                  </span>
                )}
                {saveStatus === 'saved' && saveMessage && (
                  <span role="status" className="inline-flex items-center gap-1 text-[11px] text-[#34D399]">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    {saveMessage}
                  </span>
                )}
              </div>
              {saveStatus === 'error' && saveError && (
                <div
                  role="alert"
                  className="mt-2 flex flex-col gap-2 rounded-lg border border-[#3F2020] bg-[#1A1113] px-3 py-2.5 text-xs text-[#F87171] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="leading-relaxed">
                      Update failed — previous state preserved. {saveError}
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
              <div className="mt-2 divide-y divide-[#1E232D] rounded-lg border border-[#232833] bg-[#12151B]">
                {activeProject.publishChecklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={saveStatus === 'saving'}
                    onClick={() => togglePublishItem(activeProject, item.id)}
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

            <div>
              <h3 className="text-xs font-medium text-[#A3ADBD]">Description preview</h3>
              <p className="mt-2 rounded-lg border border-[#232833] bg-[#12151B] p-3.5 text-xs leading-relaxed text-[#A3ADBD]">
                {activeProject.descriptionDraft || 'No description drafted yet.'}
              </p>
            </div>

            {activeProject.chaptersDraft.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-[#A3ADBD]">Chapters preview</h3>
                <ul className="mt-2 rounded-lg border border-[#232833] bg-[#12151B] p-3.5 space-y-1 font-mono text-xs text-[#A3ADBD]">
                  {activeProject.chaptersDraft.map((ch, idx) => (
                    <li key={idx}>{ch}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3 className="text-xs font-medium text-[#A3ADBD]">Tags draft</h3>
              <p className="mt-2 font-mono text-xs text-[#768195]">
                {activeProject.tags.length > 0
                  ? activeProject.tags.join('  ·  ')
                  : 'No tags drafted yet.'}
              </p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
