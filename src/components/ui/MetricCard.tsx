import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string;
  delta?: string;
  trend?: 'up' | 'down' | 'neutral';
  timeframe?: string;
  footnote?: string;
  demoTag?: boolean;
}

export function MetricCard({
  label,
  value,
  delta,
  trend = 'neutral',
  timeframe,
  footnote,
  demoTag = true,
}: MetricCardProps) {
  const trendColor =
    trend === 'up'
      ? 'text-[#34D399]'
      : trend === 'down'
      ? 'text-[#F87171]'
      : 'text-[#A3ADBD]';

  const TrendIcon =
    trend === 'up' ? ArrowUpRight : trend === 'down' ? ArrowDownRight : Minus;

  return (
    <div className="flex flex-col justify-between rounded-xl border border-[#232833] bg-[#12151B] p-4 sm:p-5 transition-colors hover:border-[#2F3645]">
      <div className="flex items-center justify-between gap-2 text-xs text-[#768195]">
        <span className="font-medium text-[#A3ADBD] truncate">{label}</span>
        {demoTag && (
          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#768195]">
            Demo
          </span>
        )}
      </div>

      <div className="mt-3 font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[#F1F3F6] tabular-nums leading-none">
        {value}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {delta && (
          <span className={`inline-flex items-center gap-0.5 font-mono font-medium tabular-nums ${trendColor}`}>
            <TrendIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {delta}
          </span>
        )}
        {timeframe && (
          <span className="text-[#768195]">{timeframe}</span>
        )}
        {!delta && footnote && (
          <span className="text-[#768195]">{footnote}</span>
        )}
      </div>
    </div>
  );
}
