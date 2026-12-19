import { CheckSquare, Square } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { SectionHeader } from '../components/ui/SectionHeader';
import { DEMO_EXPERIMENTS, DEMO_PILLARS } from '../data/demoData';
import type {
  CreatorProfile,
  DataViewState,
  GrowthMilestone,
} from '../types/domain';
import { formatShortDate } from '../utils/format';

interface StrategyPageProps {
  profile: CreatorProfile;
  milestones: GrowthMilestone[];
  viewState: DataViewState;
  onResetViewState: () => void;
  onToggleMilestone: (milestoneId: string) => void;
}

export function StrategyPage({
  profile,
  milestones,
  viewState,
  onResetViewState,
  onToggleMilestone,
}: StrategyPageProps) {
  const completedCount = milestones.filter((m) => m.done).length;

  return (
    <div className="space-y-8">
      <p className="text-sm text-[#A3ADBD]">
        Align content pillars, quarterly milestones, and title/thumbnail experiments around your channel goal.
      </p>

      <DemoNotice
        message="Strategy targets and packaging experiment results are demo records. Milestone checkboxes save locally in your browser."
        compact
      />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No strategy plan available"
        emptyDescription="Restore demo strategy pillars and milestones to view your channel roadmap."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="space-y-8">
          {/* North Star Focus */}
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl">
                <div className="text-xs font-medium text-[#768195]">Current focus</div>
                <h2 className="mt-1 font-display text-xl font-semibold text-[#F1F3F6]">
                  {profile.audienceGoal}
                </h2>
                <p className="mt-2 text-sm text-[#A3ADBD] leading-relaxed">
                  Niche: {profile.niche}
                </p>
              </div>
              <div className="shrink-0 text-left md:text-right">
                <div className="text-xs text-[#768195]">Weekly target</div>
                <div className="mt-1 font-mono text-sm font-medium text-[#F1F3F6]">
                  {profile.weeklyTarget}
                </div>
                <div className="mt-1 font-mono text-xs text-[#34D399] tabular-nums">
                  {completedCount}/{milestones.length} milestones complete
                </div>
              </div>
            </div>
          </section>

          {/* Content Pillars Chart + Details */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
            <div className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6 xl:col-span-6">
              <SectionHeader
                title="Content pillar mix"
                description="Target share vs current demo output mix (%)."
              />
              <div className="mt-6 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={DEMO_PILLARS}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#1E232D" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#A3ADBD', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 60]}
                      tick={{ fill: '#768195', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      cursor={{ fill: '#1C212A' }}
                      contentStyle={{
                        backgroundColor: '#0D1015',
                        border: '1px solid #2F3645',
                        borderRadius: 8,
                        color: '#F1F3F6',
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, color: '#A3ADBD' }} />
                    <Bar
                      dataKey="targetSharePct"
                      name="Target %"
                      fill="#475569"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={32}
                    />
                    <Bar
                      dataKey="currentSharePct"
                      name="Current demo %"
                      fill="#E5483A"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={32}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6 xl:col-span-6">
              <SectionHeader
                title="Pillar definitions"
                description="Clear job for each series you produce."
              />
              <div className="mt-5 divide-y divide-[#1E232D]">
                {DEMO_PILLARS.map((pillar) => (
                  <div key={pillar.id} className="py-4 first:pt-1 last:pb-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#F1F3F6]">
                        {pillar.name}
                      </h3>
                      <span className="font-mono text-xs text-[#A3ADBD] tabular-nums">
                        {pillar.currentSharePct}% current / {pillar.targetSharePct}% target
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A3ADBD]">
                      {pillar.objective}
                    </p>
                    <p className="mt-1 text-xs text-[#768195]">
                      Series examples: {pillar.exampleSeries}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 90-Day Roadmap */}
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
            <SectionHeader
              title="90-day growth roadmap"
              description="Toggle milestones locally as you complete each phase."
            />
            <div className="mt-5 divide-y divide-[#1E232D]">
              {milestones.map((ms) => (
                <button
                  key={ms.id}
                  type="button"
                  onClick={() => onToggleMilestone(ms.id)}
                  className="flex w-full items-start gap-3.5 py-4 text-left transition-colors hover:bg-[#171B22]/60 -mx-2 px-2 rounded-lg cursor-pointer"
                >
                  {ms.done ? (
                    <CheckSquare
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#34D399]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Square
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#586275]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#768195]">
                      <span className="font-mono text-[#A3ADBD]">{ms.phase}</span>
                      <span aria-hidden="true">·</span>
                      <span>Target: {formatShortDate(ms.targetDate)}</span>
                    </div>
                    <div
                      className={`mt-1 text-sm font-medium ${
                        ms.done ? 'line-through text-[#768195]' : 'text-[#F1F3F6]'
                      }`}
                    >
                      {ms.title}
                    </div>
                    <div className="mt-1 text-xs text-[#768195]">{ms.metricTarget}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Packaging Experiments Log */}
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
            <SectionHeader
              title="Packaging experiments"
              description="Demo log tracking title hypotheses and outcomes."
            />
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#232833] text-xs text-[#768195]">
                    <th className="py-3 pr-4 font-medium">Upload / Hypothesis</th>
                    <th className="px-3 py-3 font-medium">Variant A</th>
                    <th className="px-3 py-3 font-medium">Variant B</th>
                    <th className="pl-3 py-3 text-right font-medium">Demo Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E232D]">
                  {DEMO_EXPERIMENTS.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-4 pr-4 align-top max-w-[220px]">
                        <div className="font-medium text-[#F1F3F6]">{exp.videoTitle}</div>
                        <div className="mt-1 text-xs leading-relaxed text-[#768195]">
                          {exp.hypothesis}
                        </div>
                      </td>
                      <td className="px-3 py-4 align-top text-xs text-[#A3ADBD] max-w-[200px]">
                        {exp.variantA}
                      </td>
                      <td className="px-3 py-4 align-top text-xs text-[#F1F3F6] max-w-[200px]">
                        {exp.variantB}
                      </td>
                      <td className="whitespace-nowrap pl-3 py-4 align-top text-right">
                        <div className="font-mono text-xs font-medium text-[#34D399] tabular-nums">
                          {exp.ctrDelta}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#768195]">
                          {exp.resultLabel}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </DataStateBoundary>
    </div>
  );
}
