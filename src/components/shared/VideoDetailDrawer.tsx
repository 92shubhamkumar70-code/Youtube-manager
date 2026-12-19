import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { VideoRecord } from '../../types/domain';
import { formatDuration, formatExactNumber, formatShortDate } from '../../utils/format';
import { Drawer } from '../ui/Drawer';
import { MediaThumb } from '../ui/MediaThumb';

interface VideoDetailDrawerProps {
  video: VideoRecord | null;
  onClose: () => void;
}

export function VideoDetailDrawer({ video, onClose }: VideoDetailDrawerProps) {
  return (
    <Drawer
      open={Boolean(video)}
      onClose={onClose}
      title={video ? video.title : ''}
      subtitle={
        video
          ? `${video.format} · Published ${formatShortDate(video.publishedAt)} · Demo data`
          : undefined
      }
    >
      {video && (
        <div className="space-y-6">
          <MediaThumb
            src={video.thumbnailUrl}
            alt={video.title}
            tone={video.thumbTone}
            durationLabel={formatDuration(video.durationSec)}
            compactLabel={video.format}
          />

          <p className="text-sm text-[#A3ADBD] leading-relaxed">{video.summary}</p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[#232833] bg-[#12151B] p-3">
              <div className="text-xs text-[#768195]">Views</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#F1F3F6] tabular-nums">
                {formatExactNumber(video.views)}
              </div>
            </div>
            <div className="rounded-lg border border-[#232833] bg-[#12151B] p-3">
              <div className="text-xs text-[#768195]">Watch hours</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#F1F3F6] tabular-nums">
                {formatExactNumber(video.watchHours)}
              </div>
            </div>
            <div className="rounded-lg border border-[#232833] bg-[#12151B] p-3">
              <div className="text-xs text-[#768195]">CTR</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#F1F3F6] tabular-nums">
                {video.ctr.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg border border-[#232833] bg-[#12151B] p-3">
              <div className="text-xs text-[#768195]">Avg view duration</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#F1F3F6] tabular-nums">
                {formatDuration(video.avgViewDurationSec)}
              </div>
            </div>
            <div className="rounded-lg border border-[#232833] bg-[#12151B] p-3">
              <div className="text-xs text-[#768195]">Avg % viewed</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#F1F3F6] tabular-nums">
                {video.avgPercentageViewed.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg border border-[#232833] bg-[#12151B] p-3">
              <div className="text-xs text-[#768195]">Subscribers</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#34D399] tabular-nums">
                +{formatExactNumber(video.subscribersGained)}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#232833] bg-[#12151B] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F1F3F6]">
                  Audience Retention Curve
                </h3>
                <p className="text-xs text-[#768195]">
                  Demo comparison vs channel baseline
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#A3ADBD]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-[#E5483A]" aria-hidden="true" />
                  This video
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-[#64748B]" aria-hidden="true" />
                  Baseline
                </span>
              </div>
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={video.retentionCurve}
                  margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                >
                  <CartesianGrid stroke="#1F242E" strokeDasharray="3 3" vertical={false} />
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
                      backgroundColor: '#0F1217',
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
                    name="This video"
                    stroke="#E5483A"
                    strokeWidth={2.25}
                    dot={{ r: 3, fill: '#E5483A' }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#232833] pt-4 text-xs text-[#768195]">
            <span className="tabular-nums">
              {formatExactNumber(video.likes)} demo likes · {formatExactNumber(video.comments)} demo comments
            </span>
            <span>Read-only snapshot</span>
          </div>
        </div>
      )}
    </Drawer>
  );
}
