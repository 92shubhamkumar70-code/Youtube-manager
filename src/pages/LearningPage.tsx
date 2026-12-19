import { Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { Drawer } from '../components/ui/Drawer';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { DEMO_RETROSPECTIVES } from '../data/demoData';
import type { DataViewState, LearningNote } from '../types/domain';
import { formatShortDate } from '../utils/format';

interface LearningPageProps {
  notes: LearningNote[];
  viewState: DataViewState;
  onResetViewState: () => void;
  onAddNote: (note: Omit<LearningNote, 'id' | 'createdAt' | 'isLocalDraft'>) => void;
  onDeleteNote: (noteId: string) => void;
}

type CategoryFilter = 'All' | LearningNote['category'];

export function LearningPage({
  notes,
  viewState,
  onResetViewState,
  onAddNote,
  onDeleteNote,
}: LearningPageProps) {
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [newCategory, setNewCategory] = useState<LearningNote['category']>('Hook Patterns');
  const [observation, setObservation] = useState('');
  const [evidence, setEvidence] = useState('');

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      const catMatch = category === 'All' || n.category === category;
      const textMatch =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.observation.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [notes, category, query]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !observation.trim()) return;
    onAddNote({
      title: title.trim(),
      category: newCategory,
      observation: observation.trim(),
      evidenceContext: evidence.trim() || 'Manual creator observation',
    });
    setTitle('');
    setObservation('');
    setEvidence('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#A3ADBD]">
          Capture repeatable lessons from past uploads so every video compounds your craft.
        </p>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#F1F3F6] px-4 py-2 text-xs sm:text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add learning note
        </button>
      </div>

      <DemoNotice
        message="Retrospectives below use demo metrics. Any learning notes you add are saved locally in your browser."
        compact
      />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No learning notes yet"
        emptyDescription="Capture your first insight or restore sample retrospectives and patterns."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="space-y-8">
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6">
            <SectionHeader
              title="Post-publish retrospectives"
              description="Demo comparisons linking creative hypothesis to measured outcome."
            />
            <div className="mt-5 divide-y divide-[#1E232D]">
              {DEMO_RETROSPECTIVES.map((ret) => {
                const toneColor =
                  ret.outcomeDirection === 'Exceeded'
                    ? 'text-[#34D399]'
                    : ret.outcomeDirection === 'On target'
                    ? 'text-[#A3ADBD]'
                    : 'text-[#FBBF24]';
                return (
                  <div key={ret.id} className="py-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#F1F3F6]">
                        {ret.videoTitle}
                      </h3>
                      <span className={`font-mono text-xs ${toneColor}`}>
                        {ret.outcomeDirection} · {formatShortDate(ret.publishedDate)}
                      </span>
                    </div>
                    <p className="text-xs text-[#A3ADBD]">
                      <strong className="font-medium text-[#F1F3F6]">Hypothesis:</strong>{' '}
                      {ret.hypothesis}
                    </p>
                    <p className="text-xs text-[#A3ADBD]">
                      <strong className="font-medium text-[#F1F3F6]">Outcome:</strong>{' '}
                      {ret.outcome}
                    </p>
                    <p className="text-xs text-[#768195]">
                      Takeaway: {ret.takeaway}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-4">
            <SectionHeader
              title="Pattern library"
              description="Searchable playbook rules for hooks, pacing, thumbnails, and titles."
            />

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <SegmentedControl
                ariaLabel="Filter learning notes"
                value={category}
                onChange={setCategory}
                options={[
                  { value: 'All', label: 'All' },
                  { value: 'Hook Patterns', label: 'Hook Patterns' },
                  { value: 'Pacing', label: 'Pacing' },
                  { value: 'Thumbnails', label: 'Thumbnails' },
                  { value: 'Titles', label: 'Titles' },
                ]}
              />
              <div className="relative w-full lg:w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768195]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search notes..."
                  aria-label="Search learning notes"
                  className="min-h-[40px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] pl-9 pr-3 py-1.5 text-xs text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredNotes.length === 0 ? (
                <div className="md:col-span-2 rounded-xl border border-[#232833] bg-[#12151B] px-6 py-10 text-center text-sm text-[#768195]">
                  No pattern notes match your filter.
                </div>
              ) : (
                filteredNotes.map((note) => (
                  <article
                    key={note.id}
                    className="flex flex-col justify-between rounded-xl border border-[#232833] bg-[#12151B] p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#768195]">
                        <span className="font-medium text-[#A3ADBD]">{note.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{formatShortDate(note.createdAt)}</span>
                        {note.isLocalDraft && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#34D399]">Local note</span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-2 text-sm font-semibold text-[#F1F3F6]">
                        {note.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#A3ADBD]">
                        {note.observation}
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E232D] pt-3 text-[11px] text-[#768195]">
                      <p className="min-w-0 flex-1">{note.evidenceContext}</p>
                      {confirmDeleteId === note.id ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[32px] rounded border border-[#2F3645] px-2 py-1 text-[11px] text-[#A3ADBD] hover:bg-[#171B22] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteNote(note.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[32px] rounded bg-[#E5483A] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#D43D2F] cursor-pointer"
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(note.id)}
                          aria-label={`Delete note ${note.title}`}
                          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] text-[#768195] transition-colors hover:bg-[#1D1214] hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      </DataStateBoundary>

      <Drawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add local learning note"
        subtitle="Saved locally in your browser during Phase 1"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="ln-title" className="block text-xs font-medium text-[#A3ADBD]">
              Pattern title
            </label>
            <input
              id="ln-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Cut greeting lines before proof clip"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div>
            <label htmlFor="ln-cat" className="block text-xs font-medium text-[#A3ADBD]">
              Category
            </label>
            <select
              id="ln-cat"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as LearningNote['category'])}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            >
              <option value="Hook Patterns">Hook Patterns</option>
              <option value="Pacing">Pacing</option>
              <option value="Thumbnails">Thumbnails</option>
              <option value="Titles">Titles</option>
            </select>
          </div>

          <div>
            <label htmlFor="ln-obs" className="block text-xs font-medium text-[#A3ADBD]">
              Observation
            </label>
            <textarea
              id="ln-obs"
              required
              rows={3}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="What worked or what should change next time?"
              className="mt-1.5 w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
            />
          </div>

          <div>
            <label htmlFor="ln-ev" className="block text-xs font-medium text-[#A3ADBD]">
              Evidence context (optional)
            </label>
            <input
              id="ln-ev"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Which upload or test showed this?"
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#2F3645] bg-[#12151B] px-3 py-2 text-sm text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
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
              Save note
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
