import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import type { ContentProject, DataViewState, VideoFormat } from '../types/domain';
import { formatMonthDay } from '../utils/format';

interface CalendarPageProps {
  projects: ContentProject[];
  viewState: DataViewState;
  onResetViewState: () => void;
  onOpenProject: (projectId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage({
  projects,
  viewState,
  onResetViewState,
  onOpenProject,
}: CalendarPageProps) {
  // Default to December 2026 to match demo schedule & current local date
  const [cursorYear, setCursorYear] = useState(2026);
  const [cursorMonth, setCursorMonth] = useState(11); // 0-indexed (11 = December)
  const [formatFilter, setFormatFilter] = useState<'All' | VideoFormat>('All');
  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');
  const [agendaScope, setAgendaScope] = useState<'month' | 'all'>('month');

  const todayIso = useMemo(() => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${mm}-${dd}`;
  }, []);

  const selectedMonthPrefix = `${cursorYear}-${String(cursorMonth + 1).padStart(2, '0')}`;

  const monthLabel = new Date(cursorYear, cursorMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const filteredProjects = useMemo(() => {
    return projects.filter(
      (p) => formatFilter === 'All' || p.format === formatFilter,
    );
  }, [projects, formatFilter]);

  const scheduledProjects = useMemo(() => {
    return filteredProjects
      .filter((p) => p.scheduledDate !== null)
      .sort((a, b) => (a.scheduledDate ?? '').localeCompare(b.scheduledDate ?? ''));
  }, [filteredProjects]);

  const agendaProjects = useMemo(() => {
    if (agendaScope === 'all') return scheduledProjects;
    return scheduledProjects.filter(
      (p) => p.scheduledDate !== null && p.scheduledDate.startsWith(selectedMonthPrefix),
    );
  }, [agendaScope, scheduledProjects, selectedMonthPrefix]);

  const backlogProjects = useMemo(() => {
    return filteredProjects.filter((p) => p.scheduledDate === null);
  }, [filteredProjects]);

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(cursorYear, cursorMonth, 1).getDay();
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; isoDate: string | null }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, isoDate: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(cursorMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, isoDate: `${cursorYear}-${mm}-${dd}` });
    }
    return cells;
  }, [cursorYear, cursorMonth]);

  const projectsByDate = useMemo(() => {
    const map = new Map<string, ContentProject[]>();
    for (const project of scheduledProjects) {
      if (!project.scheduledDate) continue;
      const list = map.get(project.scheduledDate) ?? [];
      list.push(project);
      map.set(project.scheduledDate, list);
    }
    return map;
  }, [scheduledProjects]);

  const handlePrevMonth = () => {
    if (cursorMonth === 0) {
      setCursorYear((y) => y - 1);
      setCursorMonth(11);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (cursorMonth === 11) {
      setCursorYear((y) => y + 1);
      setCursorMonth(0);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#A3ADBD]">
          Plan upload cadence across long-form videos and Shorts. Click any entry to edit its schedule in Studio.
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Previous month"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2F3645] bg-[#12151B] text-[#A3ADBD] hover:bg-[#171B22] hover:text-[#F1F3F6] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="min-w-[140px] text-center font-display text-sm font-semibold text-[#F1F3F6]">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Next month"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2F3645] bg-[#12151B] text-[#A3ADBD] hover:bg-[#171B22] hover:text-[#F1F3F6] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <DemoNotice
        message="Local calendar schedule synced with AI Video Studio drafts. External YouTube scheduling sync is planned for Phase 3."
        compact
      />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No scheduled releases"
        emptyDescription="Assign target dates inside AI Video Studio or restore demo projects."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                ariaLabel="Filter calendar by format"
                value={formatFilter}
                onChange={setFormatFilter}
                options={[
                  { value: 'All', label: 'All formats' },
                  { value: 'Long-form', label: 'Long-form' },
                  { value: 'Short', label: 'Shorts' },
                  { value: 'Live', label: 'Live' },
                ]}
              />
              <div className={viewMode === 'agenda' ? 'inline-flex' : 'inline-flex md:hidden'}>
                <SegmentedControl
                  ariaLabel="Agenda date scope"
                  value={agendaScope}
                  onChange={setAgendaScope}
                  options={[
                    { value: 'month', label: 'This month' },
                    { value: 'all', label: 'All scheduled' },
                  ]}
                />
              </div>
            </div>
            <SegmentedControl
              ariaLabel="Calendar display mode"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'month', label: 'Month grid' },
                { value: 'agenda', label: 'Agenda list' },
              ]}
            />
          </div>

          {viewMode === 'month' ? (
            <>
              {/* Desktop Month Grid */}
              <div className="hidden md:block overflow-hidden rounded-xl border border-[#232833] bg-[#12151B]">
                <div className="grid grid-cols-7 border-b border-[#232833] bg-[#0F1217]">
                  {WEEKDAYS.map((day) => (
                    <div
                      key={day}
                      className="px-3 py-2.5 text-xs font-medium text-[#768195]"
                    >
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {calendarCells.map((cell, idx) => {
                    const dayItems = cell.isoDate
                      ? projectsByDate.get(cell.isoDate) ?? []
                      : [];
                    const isToday = cell.isoDate === todayIso;
                    return (
                      <div
                        key={idx}
                        className="min-h-[112px] border-b border-r border-[#1E232D] p-2.5 last:border-r-0 [&:nth-child(7n)]:border-r-0"
                      >
                        {cell.day !== null && (
                          <>
                            <div
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-md font-mono text-xs tabular-nums ${
                                isToday
                                  ? 'bg-[#E5483A] font-semibold text-white'
                                  : 'text-[#768195]'
                              }`}
                            >
                              {cell.day}
                            </div>
                            <div className="mt-2 space-y-1.5">
                              {dayItems.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => onOpenProject(item.id)}
                                  className="block w-full rounded-md border border-[#2A3140] bg-[#171B22] px-2 py-1.5 text-left transition-colors hover:border-[#E5483A]/60 cursor-pointer"
                                >
                                  <div className="line-clamp-2 text-[11px] font-medium leading-tight text-[#F1F3F6]">
                                    {item.title}
                                  </div>
                                  <div className="mt-1 text-[10px] text-[#768195]">
                                    {item.format} · {item.stage}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mobile fallback agenda automatically shown under md */}
              <div className="md:hidden rounded-xl border border-[#232833] bg-[#12151B] divide-y divide-[#1E232D]">
                {agendaProjects.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <p className="text-sm text-[#768195]">
                      {agendaScope === 'month'
                        ? `No uploads scheduled in ${monthLabel}.`
                        : 'No scheduled uploads match this filter.'}
                    </p>
                    {agendaScope === 'month' && scheduledProjects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAgendaScope('all')}
                        className="min-h-[38px] text-xs font-medium text-[#E5483A] hover:underline cursor-pointer"
                      >
                        Show all {scheduledProjects.length} scheduled
                      </button>
                    )}
                  </div>
                ) : (
                  agendaProjects.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenProject(item.id)}
                      className="flex w-full items-start justify-between gap-4 p-4 text-left hover:bg-[#171B22] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs text-[#E5483A] tabular-nums">
                          {item.scheduledDate ? formatMonthDay(item.scheduledDate) : ''}
                        </div>
                        <div className="mt-1 text-sm font-medium text-[#F1F3F6]">
                          {item.title}
                        </div>
                        <div className="mt-1 text-xs text-[#768195]">
                          {item.format} · {item.stage}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-[#232833] bg-[#12151B] divide-y divide-[#1E232D]">
              {agendaProjects.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm text-[#768195]">
                    {agendaScope === 'month'
                      ? `No uploads scheduled in ${monthLabel}.`
                      : 'No scheduled uploads match this filter.'}
                  </p>
                  {agendaScope === 'month' && scheduledProjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAgendaScope('all')}
                      className="min-h-[38px] text-xs font-medium text-[#E5483A] hover:underline cursor-pointer"
                    >
                      Show all {scheduledProjects.length} scheduled
                    </button>
                  )}
                </div>
              ) : (
                agendaProjects.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenProject(item.id)}
                    className="flex w-full flex-col gap-2 p-4 text-left transition-colors hover:bg-[#171B22] sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                  >
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-4 min-w-0">
                      <span className="sm:w-20 shrink-0 font-mono text-xs font-medium text-[#E5483A] tabular-nums sm:pt-0.5">
                        {item.scheduledDate ? formatMonthDay(item.scheduledDate) : ''}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F1F3F6]">
                          {item.title}
                        </div>
                        <div className="mt-0.5 text-xs text-[#768195]">
                          {item.format} · {item.pillar}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-[#A3ADBD] shrink-0">
                      {item.stage}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* Unscheduled Backlog */}
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5">
            <SectionHeader
              title="Unscheduled backlog"
              description="Drafts ready to receive a target upload date."
            />
            {backlogProjects.length === 0 ? (
              <p className="mt-4 text-xs text-[#768195]">
                Every active draft currently has a scheduled target date.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#1E232D]">
                {backlogProjects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => onOpenProject(project.id)}
                    className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-[#171B22]/60 -mx-2 px-2 rounded-lg cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#F1F3F6]">
                        {project.title}
                      </div>
                      <div className="mt-0.5 text-xs text-[#768195]">
                        {project.format} · {project.stage} · {project.pillar}
                      </div>
                    </div>
                    <span className="text-xs font-medium text-[#A3ADBD] shrink-0 whitespace-nowrap">
                      Set date
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </DataStateBoundary>
    </div>
  );
}
