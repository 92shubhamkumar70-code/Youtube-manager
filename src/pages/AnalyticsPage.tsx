import { ArrowUpDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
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
  DEMO_DAILY_METRICS,
  DEMO_TRAFFIC_SOURCES,
  DEMO_VIDEOS,
} from '../data/demoData';
import type { DataViewState, VideoRecord } from '../types/domain';
import {
  formatCompactNumber,
  formatDuration,
  formatExactNumber,
  formatShortDate,
} from '../utils/format';

interface AnalyticsPageProps {
  viewState: DataViewState;
  onResetViewState: () => void;
}

type RangeKey = '7d' | '28d' | '90d';
type SortKey = 'views' | 'ctr' | 'avgPercentageViewed' | 'publishedAt';

export function AnalyticsPage({
  viewState,
  onResetViewState,
}: AnalyticsPageProps) {
  const [range, setRange] = useState<RangeKey>('28d');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('views');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [retentionVideoId, setRetentionVideoId] = useState(DEMO_VIDEOS[0].id);
  const [selectedVideo, setSelectedVideo] = useState<VideoRecord | null>(null);

  const rangeMetrics = useMemo(() => {
    const count = range === '7d' ? 7 : range === '28d' ? 28 : 90;
    const slice = DEMO_DAILY_METRICS.slice(-count);
    const totalViews = slice.reduce((acc, p) => acc + p.views, 0);
    const totalWatchHours = slice.reduce((acc, p) => acc + p.watchHours, 0);
    const totalSubs = slice.reduce((acc, p) => acc + p.subscribersDelta, 0);
    const totalImpressions = slice.reduce((acc, p) => acc + p.impressions, 0);
    const avgCtr = totalImpressions > 0 ? (totalViews / totalImpressions) * 100 : 0;
    return {
      slice,
      totalViews,
      totalWatchHours: Math.round(totalWatchHours),
      totalSubs,
      avgCtr,
    };
  }, [range]);

  const retentionVideo = useMemo(
    () => DEMO_VIDEOS.find((v) => v.id === retentionVideoId) ?? DEMO_VIDEOS[0],
    [retentionVideoId],
  );

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = DEMO_VIDEOS.filter(
      (v) =>
        !q ||
        v.title.toLowerCase().includes(q) ||
        v.format.toLowerCase().includes(q),
    );
    return [...list].sort((a, b) => {
      const mult = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'publishedAt') {
        return a.publishedAt.localeCompare(b.publishedAt) * mult;
      }
      return (a[sortBy] - b[sortBy]) * mult;
    });
  }, [searchQuery, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-[#A3ADBD]">
            Inspect views, watch time, discovery sources, and retention behavior across demo uploads.
          </p>
        </div>
        <SegmentedControl
          ariaLabel="Analytics date range"
          value={range}
          onChange={setRange}
          options={[
            { value: '7d', label: 'Last 7D' },
            { value: '28d', label: 'Last 28D' },
            { value: '90d', label: 'Last 90D' },
          ]}
        />
      </div>

      <DemoNotice message="Demo dataset — YouTube Data API v3 and YouTube Analytics API connections are planned for Phase 2." compact />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No analytics snapshot available"
        emptyDescription="Restore the demo analytics dataset to explore charts, traffic breakdowns, and retention curves."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label={`Views (${range.toUpperCase()})`}
              value={formatCompactNumber(rangeMetrics.totalViews)}
              delta="+11.8%"
              trend="up"
              timeframe="vs prior window"
            />
            <MetricCard
              label={`Watch hours (${range.toUpperCase()})`}
              value={formatExactNumber(rangeMetrics.totalWatchHours)}
              delta="+9.2%"
              trend="up"
              timeframe="vs prior window"
            />
            <MetricCard
              label="Derived CTR"
              value={`${rangeMetrics.avgCtr.toFixed(1)}%`}
              delta="+0.3 pts"
              trend="up"
              timeframe="demo impression ratio"
            />
            <MetricCard
              label={`Subscribers (${range.toUpperCase()})`}
              value={`+${formatExactNumber(rangeMetrics.totalSubs)}`}
              delta="Steady"
              trend="neutral"
              timeframe="demo net change"
            />
          </div>

          {/* Daily Views Bar Chart */}
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6">
            <SectionHeader
              title="Daily views distribution"
              description={`Showing ${rangeMetrics.slice.length} demo days with simulated upload spikes.`}
            />
            <div className="mt-6 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rangeMetrics.slice}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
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
                    tickFormatter={(v) => formatCompactNumber(Number(v))}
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
                    formatter={(value) => [formatExactNumber(Number(value)), 'Demo views']}
                  />
                  <Bar
                    dataKey="views"
                    fill="#E5483A"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Traffic Sources & Retention Curve */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
            <div className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6 xl:col-span-5">
              <SectionHeader
                title="Traffic sources"
                description="Share of demo views by discovery surface."
              />
              <div className="mt-6 space-y-5">
                {DEMO_TRAFFIC_SOURCES.map((src) => (
                  <div key={src.source} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-[#F1F3F6]">{src.source}</span>
                      <span className="font-mono text-xs text-[#A3ADBD] tabular-nums">
                        {src.sharePct.toFixed(1)}% · {formatCompactNumber(src.views)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C212A]">
                      <div
                        className="h-full rounded-full bg-[#E5483A]"
                        style={{ width: `${src.sharePct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[#768195] tabular-nums">
                      Avg view duration: {formatDuration(src.avgViewDurationSec)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6 xl:col-span-7">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F1F3F6]">
                    Retention comparison
                  </h2>
                  <p className="mt-1 text-xs text-[#768195]">
                    Compare any demo upload against your baseline curve.
                  </p>
                </div>
                <select
                  aria-label="Select video for retention chart"
                  value={retentionVideoId}
                  onChange={(e) => setRetentionVideoId(e.target.value)}
                  className="min-h-[40px] max-w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-xs text-[#F1F3F6] focus:outline-none focus:ring-2 focus:ring-[#E5483A] sm:max-w-[260px]"
                >
                  {DEMO_VIDEOS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-6 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={retentionVideo.retentionCurve}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#1E232D" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="secondLabel"
                      tick={{ fill: '#768195', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: '#768195', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0D1015',
                        border: '1px solid #2F3645',
                        borderRadius: 8,
                        color: '#F1F3F6',
                        fontSize: 12,
                      }}
                      formatter={(val) => [`${String(val)}%`, '']}
                    />
                    <Line
                      type="monotone"
                      dataKey="baseline"
                      name="Channel baseline"
                      stroke="#64748B"
                      strokeWidth={1.75}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="pct"
                      name="Selected video"
                      stroke="#E5483A"
                      strokeWidth={2.25}
                      dot={{ r: 3, fill: '#E5483A' }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#A3ADBD]">
                <span className="inline-flex items-center gap-2">
                  <span className="h-0.5 w-4 bg-[#E5483A]" aria-hidden="true" />
                  Selected upload ({retentionVideo.avgPercentageViewed.toFixed(1)}% avg)
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-0.5 w-4 bg-[#64748B]" aria-hidden="true" />
                  Channel baseline
                </span>
              </div>
            </div>
          </section>

          {/* Sortable Top Videos Table */}
          <section className="rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-6">
            <SectionHeader
              title="Top demo videos"
              description="Sort columns or filter by title and format."
              action={
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768195]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter videos..."
                    aria-label="Filter videos"
                    className="min-h-[40px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] pl-9 pr-3 py-1.5 text-xs text-[#F1F3F6] placeholder-[#768195] focus:outline-none focus:ring-2 focus:ring-[#E5483A]"
                  />
                </div>
              }
            />

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#232833] text-xs text-[#768195]">
                    <th className="py-3 pr-4 font-medium">Video</th>
                    <th className="px-3 py-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('publishedAt')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F3F6] cursor-pointer"
                      >
                        Published
                        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('views')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F3F6] cursor-pointer"
                      >
                        Views
                        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('ctr')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F3F6] cursor-pointer"
                      >
                        CTR
                        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-3 py-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort('avgPercentageViewed')}
                        className="inline-flex items-center gap-1 hover:text-[#F1F3F6] cursor-pointer"
                      >
                        Avg % viewed
                        <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="pl-3 py-3 text-right font-medium">Subs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E232D]">
                  {filteredVideos.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-[#768195]">
                        No videos match &ldquo;{searchQuery}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredVideos.map((video) => (
                      <tr
                        key={video.id}
                        onClick={() => setSelectedVideo(video)}
                        className="cursor-pointer transition-colors hover:bg-[#171B22]"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <MediaThumb
                              src={video.thumbnailUrl}
                              alt={video.title}
                              tone={video.thumbTone}
                              durationLabel={formatDuration(video.durationSec)}
                              className="w-24 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="max-w-[300px] truncate font-medium text-[#F1F3F6]">
                                {video.title}
                              </div>
                              <div className="mt-0.5 text-xs text-[#768195]">
                                {video.format} · Demo
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs text-[#A3ADBD] tabular-nums">
                          {formatShortDate(video.publishedAt)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs font-medium text-[#F1F3F6] tabular-nums">
                          {formatExactNumber(video.views)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs text-[#A3ADBD] tabular-nums">
                          {video.ctr.toFixed(1)}%
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-xs text-[#34D399] tabular-nums">
                          {video.avgPercentageViewed.toFixed(1)}%
                        </td>
                        <td className="whitespace-nowrap pl-3 py-3.5 text-right font-mono text-xs text-[#A3ADBD] tabular-nums">
                          +{formatExactNumber(video.subscribersGained)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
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
