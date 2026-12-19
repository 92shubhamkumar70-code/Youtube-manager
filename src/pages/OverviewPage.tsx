import { ArrowRight, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { VideoDetailDrawer } from '../components/shared/VideoDetailDrawer';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { MediaThumb } from '../components/ui/MediaThumb';
import { MetricCard } from '../components/ui/MetricCard';
import { SectionHeader } from '../components/ui/SectionHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import {
  DEMO_AGENT_ACTIVITY,
  DEMO_DAILY_METRICS,
  DEMO_OVERVIEW_KPIS,
  DEMO_RECOMMENDATIONS,
  DEMO_VIDEOS,
} from '../data/demoData';
import type {
  ContentProject,
  DataViewState,
  PageId,
  VideoRecord,
} from '../types/domain';
import {
  formatCompactNumber,
  formatDuration,
  formatExactNumber,
  formatMonthDay,
} from '../utils/format';

interface OverviewPageProps {
  projects: ContentProject[];
  viewState: DataViewState;
  onResetViewState: () => void;
  onNavigate: (page: PageId) => void;
  onOpenProject: (projectId: string) => void;
}

type MetricKey = 'views' | 'watchHours' | 'subscribersDelta';
type RangeKey = '7d' | '28d' | '90d';

export function OverviewPage({
  projects,
  viewState,
  onResetViewState,
  onNavigate,
  onOpenProject,
}: OverviewPageProps) {
  const [metric, setMetric] = useState<MetricKey>('views');
  const [range, setRange] = useState<RangeKey>('28d');
  const [selectedVideo, setSelectedVideo] = useState<VideoRecord | null>(null);
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(
    DEMO_AGENT_ACTIVITY[0]?.id ?? null,
  );

  const chartData = useMemo(() => {
    const count = range === '7d' ? 7 : range === '28d' ? 28 : 90;
    return DEMO_DAILY_METRICS.slice(-count);
  }, [range]);

  const metricLabel =
    metric === 'views'
      ? 'Views'
      : metric === 'watchHours'
      ? 'Watch hours'
      : 'Subscribers gained';

  const upcomingProjects = useMemo(() => {
    return projects
      .filter((p) => p.scheduledDate !== null)
      .sort((a, b) => (a.scheduledDate ?? '').localeCompare(b.scheduledDate ?? ''))
      .slice(0, 4);
  }, [projects]);

  const recentVideos = DEMO_VIDEOS.slice(0, 4);

  return (
    <div className="space-y-8">
      <DemoNotice />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No overview metrics loaded"
        emptyDescription="Switch back to populated demo data to inspect the channel snapshot, recent video metrics, and schedule."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="space-y-8">
          {/* Primary Demo KPI Row */}
          <section aria-label="Channel summary metrics">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Subscribers"
                value={formatExactNumber(DEMO_OVERVIEW_KPIS.subscribersTotal)}
                delta={`+${formatExactNumber(DEMO_OVERVIEW_KPIS.subscribersDelta28d)}`}
                trend="up"
                timeframe="Last 28 days"
              />
              <MetricCard
                label="Total views"
                value={formatCompactNumber(DEMO_OVERVIEW_KPIS.totalViews)}
                delta={`+${DEMO_OVERVIEW_KPIS.viewsPct28d.toFixed(1)}%`}
                trend="up"
                timeframe="vs prior 28 days"
              />
              <MetricCard
                label="Published videos"
                value={String(DEMO_OVERVIEW_KPIS.publishedVideos)}
                footnote={`${DEMO_OVERVIEW_KPIS.publishedThisQuarter} published this quarter`}
                trend="neutral"
              />
              <MetricCard
                label="Watch hours (28d)"
                value={formatExactNumber(DEMO_OVERVIEW_KPIS.watchHours28d)}
                delta={`${DEMO_OVERVIEW_KPIS.avgCtr28d.toFixed(1)}% CTR`}
                trend="up"
                timeframe="Avg channel baseline"
              />
            </div>
          </section>

          {/* Dominant Growth Chart */}
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F1F3F6]">
                  Channel momentum
                </h2>
                <p className="mt-1 text-xs text-[#768195]">
                  Simulated daily {metricLabel.toLowerCase()} trajectory · Demo dataset
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  ariaLabel="Select metric"
                  value={metric}
                  onChange={setMetric}
                  options={[
                    { value: 'views', label: 'Views' },
                    { value: 'watchHours', label: 'Watch hours' },
                    { value: 'subscribersDelta', label: 'Subscribers' },
                  ]}
                />
                <SegmentedControl
                  ariaLabel="Select date range"
                  value={range}
                  onChange={setRange}
                  options={[
                    { value: '7d', label: '7D' },
                    { value: '28d', label: '28D' },
                    { value: '90d', label: '90D' },
                  ]}
                />
              </div>
            </div>

            <div className="mt-6 h-64 w-full sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="overviewAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#E5483A" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#E5483A" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1E232D" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: '#768195', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fill: '#768195', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val) => formatCompactNumber(Number(val))}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1015',
                      border: '1px solid #2F3645',
                      borderRadius: 8,
                      color: '#F1F3F6',
                      fontSize: 12,
                    }}
                    formatter={(value) => [
                      formatExactNumber(Number(value)),
                      metricLabel,
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey={metric}
                    stroke="#E5483A"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#overviewAreaFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Recent Video Performance + Upcoming Content */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
            <div className="flex flex-col rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6 xl:col-span-7">
              <SectionHeader
                title="Recent video performance"
                description="Select any upload to inspect its demo retention curve."
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate('analytics')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#A3ADBD] transition-colors hover:text-[#F1F3F6] whitespace-nowrap cursor-pointer"
                  >
                    Full analytics
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                }
              />

              <div className="mt-5 divide-y divide-[#1E232D]">
                {recentVideos.map((video) => (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => setSelectedVideo(video)}
                    className="group flex w-full flex-col gap-3 py-4 text-left transition-colors hover:bg-[#171B22]/60 sm:flex-row sm:items-center sm:justify-between -mx-2 px-2 rounded-lg cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <MediaThumb
                        src={video.thumbnailUrl}
                        alt={video.title}
                        tone={video.thumbTone}
                        durationLabel={formatDuration(video.durationSec)}
                        className="w-28 shrink-0 sm:w-32"
                      />
                      <div className="min-w-0">
                        <div className="line-clamp-2 text-sm font-medium text-[#F1F3F6] group-hover:text-white">
                          {video.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#768195]">
                          <span>{video.format}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatMonthDay(video.publishedAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">Demo</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex w-full items-center justify-between gap-4 border-t border-[#1E232D]/70 pt-2.5 sm:w-auto sm:justify-end sm:gap-5 sm:border-t-0 sm:pt-0 shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="font-mono text-sm font-medium text-[#F1F3F6] tabular-nums">
                          {formatCompactNumber(video.views)}
                        </div>
                        <div className="text-[11px] text-[#768195]">views</div>
                      </div>
                      <div className="text-left sm:text-right">
                        <div className="font-mono text-sm font-medium text-[#F1F3F6] tabular-nums">
                          {video.ctr.toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-[#768195]">CTR</div>
                      </div>
                      <div className="text-left sm:text-right">
                        <div className="font-mono text-sm font-medium text-[#34D399] tabular-nums">
                          {video.avgPercentageViewed.toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-[#768195]">AVD</div>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#586275] transition-transform group-hover:translate-x-0.5 group-hover:text-[#A3ADBD]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6 xl:col-span-5">
              <SectionHeader
                title="Upcoming content"
                description="Scheduled local drafts in your pipeline."
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate('calendar')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#A3ADBD] transition-colors hover:text-[#F1F3F6] whitespace-nowrap cursor-pointer"
                  >
                    Calendar
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                }
              />

              <div className="mt-5 flex-1 divide-y divide-[#1E232D]">
                {upcomingProjects.length === 0 ? (
                  <p className="py-8 text-sm text-[#768195]">
                    No scheduled drafts yet. Assign a release date inside AI Video Studio.
                  </p>
                ) : (
                  upcomingProjects.map((project) => {
                    const doneCount = project.publishChecklist.filter((c) => c.done).length;
                    const totalCount = project.publishChecklist.length;
                    return (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="group flex w-full items-start justify-between gap-4 py-4 text-left transition-colors hover:bg-[#171B22]/60 -mx-2 px-2 rounded-lg cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-mono text-[#E5483A] tabular-nums">
                            {project.scheduledDate ? formatMonthDay(project.scheduledDate) : 'Unscheduled'}
                          </div>
                          <div className="mt-1 line-clamp-2 text-sm font-medium text-[#F1F3F6] group-hover:text-white">
                            {project.title}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#768195]">
                            <span>{project.format}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.stage}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums font-mono">
                              {doneCount}/{totalCount} ready
                            </span>
                          </div>
                        </div>
                        <ChevronRight
                          className="mt-4 h-4 w-4 shrink-0 text-[#586275] transition-transform group-hover:translate-x-0.5 group-hover:text-[#A3ADBD]"
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>

          {/* AI Recommendations + Agent Activity */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
            <div className="flex flex-col rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6 xl:col-span-7">
              <SectionHeader
                title="AI recommendations"
                description="Static demo suggestions illustrating future backend guidance."
              />

              <div className="mt-5 divide-y divide-[#1E232D]">
                {DEMO_RECOMMENDATIONS.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 max-w-xl">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#768195]">
                        <span className="font-medium text-[#A3ADBD]">{rec.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rec.demoSource}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-[#F1F3F6]">
                        {rec.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#A3ADBD]">
                        {rec.rationale}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(rec.targetPage)}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#2F3645] bg-[#171B22] px-3 py-1.5 text-xs font-medium text-[#F1F3F6] transition-colors hover:bg-[#1C212A] whitespace-nowrap cursor-pointer"
                    >
                      Open page
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6 xl:col-span-5">
              <SectionHeader
                title="Agent activity"
                description="Sample demo log from planned creator workflow roles."
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate('agents')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-[#A3ADBD] transition-colors hover:text-[#F1F3F6] whitespace-nowrap cursor-pointer"
                  >
                    Agent roster
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                }
              />

              <div className="mt-5 divide-y divide-[#1E232D]">
                {DEMO_AGENT_ACTIVITY.map((item) => {
                  const expanded = expandedActivityId === item.id;
                  return (
                    <div key={item.id} className="py-3.5">
                      <button
                        type="button"
                        onClick={() => setExpandedActivityId(expanded ? null : item.id)}
                        aria-expanded={expanded}
                        className="flex w-full items-start justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#768195]">
                            <span className="font-medium text-[#F1F3F6]">
                              {item.agentName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{item.statusLabel}</span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#A3ADBD]">
                            {item.actionSummary}
                          </p>
                          <div className="mt-1 font-mono text-[11px] text-[#768195]">
                            {item.timestampLabel}
                          </div>
                        </div>
                        <ChevronRight
                          className={`mt-1 h-4 w-4 shrink-0 text-[#586275] transition-transform ${
                            expanded ? 'rotate-90 text-[#A3ADBD]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {expanded && (
                        <p className="mt-2.5 rounded-lg bg-[#0F1217] px-3 py-2.5 text-xs leading-relaxed text-[#A3ADBD]">
                          {item.detail}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </DataStateBoundary>

      <VideoDetailDrawer
        video={selectedVideo}
        onClose={() => setSelectedVideo(null)}
      />
    </div>
  );
}
