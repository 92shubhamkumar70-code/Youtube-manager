import { Info } from 'lucide-react';

interface DemoNoticeProps {
  message?: string;
  compact?: boolean;
}

export function DemoNotice({
  message = 'Demo data preview — YouTube, Supabase, and AI provider integrations are intentionally disconnected in Phase 1.',
  compact = false,
}: DemoNoticeProps) {
  return (
    <div
      role="note"
      className={`flex items-start gap-2.5 rounded-lg border border-[#232833] bg-[#12151B] text-[#A3ADBD] ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-[13px]'
      }`}
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
      <p className="leading-relaxed">
        <span className="font-medium text-[#F1F3F6]">Phase 1 Demo</span>
        <span className="mx-1.5 text-[#586275]" aria-hidden="true">·</span>
        {message}
      </p>
    </div>
  );
}
