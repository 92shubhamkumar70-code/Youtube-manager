import { Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { Drawer } from '../components/ui/Drawer';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { DEMO_REFERENCE_ITEMS } from '../data/demoData';
import type { DataViewState, ResearchBrief } from '../types/domain';
import { formatShortDate } from '../utils/format';

interface ResearchPageProps {
  briefs: ResearchBrief[];
  viewState: DataViewState;
  onResetViewState: () => void;
  onAddBrief: (brief: Omit<ResearchBrief, 'id' | 'savedAt' | 'isLocalDraft'>) => void;
  onDeleteBrief: (briefId: string) => void;
  onPromoteToStudio: (brief: ResearchBrief) => void;
}

type CategoryFilter = 'All' | ResearchBrief['category'];

export function ResearchPage({
  briefs,
  viewState,
  onResetViewState,
  onAddBrief,
  onDeleteBrief,
  onPromoteToStudio,
}: ResearchPageProps) {
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [query, setQuery] = useState('');
  const [selectedBrief, setSelectedBrief] = useState<ResearchBrief | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [selectedBrief]);

  // Create form state
  const [title, setTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ResearchBrief['category']>('Tutorials');
  const [targetAudience, setTargetAudience] = useState('');
  const [angle, setAngle] = useState('');
  const [keywords, setKeywords] = useState('');
  const [notes, setNotes] = useState('');

  const filteredBriefs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return briefs.filter((item) => {
      const catMatch = category === 'All' || item.category === category;
      const textMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.angle.toLowerCase().includes(q) ||
        item.keywordHints.some((k) => k.toLowerCase().includes(q));
      return catMatch && textMatch;
    });
  }, [briefs, category, query]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !angle.trim()) return;
    onAddBrief({
      title: title.trim(),
      category: newCategory,
      demandLabel: 'Medium',
      competitionLabel: 'Moderate',
      targetAudience: targetAudience.trim() || 'Solo YouTube creators',
      angle: angle.trim(),
      keywordHints: keywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      notes: notes.trim(),
    });
    setTitle('');
    setTargetAudience('');
    setAngle('');
    setKeywords('');
    setNotes('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#A3ADBD]">
          Organize video topic briefs, audience angles, and demo reference concepts.
        </p>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#F1F3F6] px-4 py-2 text-xs sm:text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New research brief
        </button>
      </div>

      <DemoNotice
        message="Live AI web research and YouTube search scraping are disconnected in Phase 1. New briefs you add are saved locally in your browser."
        compact
      />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No research briefs found"
        emptyDescription="Create a local topic brief or restore demo research briefs."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="space-y-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <SegmentedControl
              ariaLabel="Filter research briefs by category"
              value={category}
              onChange={setCategory}
              options={[
                { value: 'All', label: 'All' },
                { value: 'Tutorials', label: 'Tutorials' },
                { value: 'Breakdowns', label: 'Breakdowns' },
                { value: 'Case Studies', label: 'Case Studies' },
                { value: 'Shorts', label: 'Shorts' },
              ]}
            />
            <div className="relative w-full lg:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768195]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search topics or keywords..."
                aria-label="Search research briefs"
                className="min-h-[40px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] pl-9 pr-3 py-1.5 text-xs text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
              />
            </div>
          </div>

          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredBriefs.length === 0 ? (
              <div className="md:col-span-2 rounded-xl border border-[#232833] bg-[#12151B] px-6 py-12 text-center text-sm text-[#768195]">
                No briefs match the current filter. Try clearing your search query.
              </div>
            ) : (
              filteredBriefs.map((brief) => (
                <button
                  key={brief.id}
                  type="button"
                  onClick={() => setSelectedBrief(brief)}
                  className="flex flex-col rounded-xl border border-[#232833] bg-[#12151B] p-5 text-left transition-colors hover:border-[#2F3645] hover:bg-[#151921] cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#768195]">
                    <span className="font-medium text-[#A3ADBD]">{brief.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>Demand: {brief.demandLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>Competition: {brief.competitionLabel}</span>
                    {brief.isLocalDraft && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#34D399]">Local draft</span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-base font-semibold text-[#F1F3F6]">
                    {brief.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#A3ADBD] line-clamp-2">
                    {brief.angle}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1E232D] text-[11px] text-[#768195]">
                    <span className="truncate">
                      {brief.keywordHints.slice(0, 2).join(' · ') || 'No keywords added'}
                    </span>
                    <span className="shrink-0 font-mono">
                      {formatShortDate(brief.savedAt)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </section>

          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6">
            <SectionHeader
              title="Reference concept library"
              description="Illustrative demo reference concepts showing how outlier study notes will be structured."
            />
            <div className="mt-5 divide-y divide-[#1E232D]">
              {DEMO_REFERENCE_ITEMS.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#768195]">
                      <span className="font-medium text-[#F1F3F6]">{item.channelName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.format}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-medium text-[#F1F3F6]">
                      {item.videoConcept}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#A3ADBD]">
                      Hook note: {item.hookObservation}
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="font-mono text-xs font-medium text-[#F1F3F6] tabular-nums">
                      {item.demoViewsLabel}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#768195]">{item.ratioNote}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </DataStateBoundary>

      {/* Brief Detail Drawer */}
      <Drawer
        open={Boolean(selectedBrief)}
        onClose={() => setSelectedBrief(null)}
        title={selectedBrief?.title ?? ''}
        subtitle={
          selectedBrief
            ? `${selectedBrief.category} · Saved ${formatShortDate(selectedBrief.savedAt)}`
            : undefined
        }
        footer={
          selectedBrief && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  onPromoteToStudio(selectedBrief);
                  setSelectedBrief(null);
                }}
                className="w-full min-h-[44px] rounded-lg bg-[#F1F3F6] px-4 py-2.5 text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white cursor-pointer"
              >
                Send to AI Video Studio as local draft
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {confirmDelete ? (
                  <>
                    <span className="text-xs text-[#F87171]">Delete this brief?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="min-h-[38px] rounded-lg border border-[#2F3645] px-3 py-1.5 text-xs text-[#A3ADBD] hover:bg-[#171B22] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteBrief(selectedBrief.id);
                          setConfirmDelete(false);
                          setSelectedBrief(null);
                        }}
                        className="min-h-[38px] rounded-lg bg-[#E5483A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#D43D2F] cursor-pointer"
                      >
                        Confirm delete
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#3F2020] bg-[#1A1113] px-3 py-1.5 text-xs font-medium text-[#F87171] hover:bg-[#241619] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete brief
                  </button>
                )}
              </div>
            </div>
          )
        }
      >
        {selectedBrief && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#768195]">
              <span>Demand: <strong className="text-[#F1F3F6] font-medium">{selectedBrief.demandLabel}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Competition: <strong className="text-[#F1F3F6] font-medium">{selectedBrief.competitionLabel}</strong></span>
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#768195]">Target audience</h3>
              <p className="mt-1 text-[#F1F3F6] leading-relaxed">{selectedBrief.targetAudience}</p>
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#768195]">Core angle</h3>
              <p className="mt-1 text-[#A3ADBD] leading-relaxed">{selectedBrief.angle}</p>
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#768195]">Keyword hints</h3>
              <p className="mt-1 font-mono text-xs text-[#A3ADBD] leading-relaxed">
                {selectedBrief.keywordHints.length > 0
                  ? selectedBrief.keywordHints.join('  ·  ')
                  : 'None listed'}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#768195]">Notes</h3>
              <p className="mt-1 text-[#A3ADBD] leading-relaxed">
                {selectedBrief.notes || 'No additional notes yet.'}
              </p>
            </div>
          </div>
        )}
      </Drawer>

      {/* New Brief Drawer */}
      <Drawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New local research brief"
        subtitle="Saved locally in your browser during Phase 1"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="rb-title" className="block text-xs font-medium text-[#A3ADBD]">
              Topic title
            </label>
            <input
              id="rb-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Audio compression explained in 6 minutes"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div>
            <label htmlFor="rb-category" className="block text-xs font-medium text-[#A3ADBD]">
              Category
            </label>
            <select
              id="rb-category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ResearchBrief['category'])}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            >
              <option value="Tutorials">Tutorials</option>
              <option value="Breakdowns">Breakdowns</option>
              <option value="Case Studies">Case Studies</option>
              <option value="Shorts">Shorts</option>
            </select>
          </div>

          <div>
            <label htmlFor="rb-audience" className="block text-xs font-medium text-[#A3ADBD]">
              Target audience
            </label>
            <input
              id="rb-audience"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder="Who gets the most value from this video?"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div>
            <label htmlFor="rb-angle" className="block text-xs font-medium text-[#A3ADBD]">
              Unique angle
            </label>
            <textarea
              id="rb-angle"
              required
              rows={3}
              value={angle}
              onChange={(e) => setAngle(e.target.value)}
              placeholder="What perspective or demonstration makes this worth clicking?"
              className="mt-1.5 w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div>
            <label htmlFor="rb-keywords" className="block text-xs font-medium text-[#A3ADBD]">
              Keywords (comma separated)
            </label>
            <input
              id="rb-keywords"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="youtube audio, voiceover compression"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div>
            <label htmlFor="rb-notes" className="block text-xs font-medium text-[#A3ADBD]">
              Notes
            </label>
            <textarea
              id="rb-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional links, hook thoughts, or follow-up ideas..."
              className="mt-1.5 w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[42px] rounded-lg border border-[#2F3645] px-4 py-2 text-sm font-medium text-[#A3ADBD] hover:bg-[#171B22] hover:text-[#F1F3F6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] rounded-lg bg-[#F1F3F6] px-5 py-2 text-sm font-medium text-[#0B0D10] hover:bg-white cursor-pointer"
            >
              Save local brief
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
