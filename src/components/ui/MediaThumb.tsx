import { Film, Play } from 'lucide-react';
import { useState } from 'react';

interface MediaThumbProps {
  src?: string;
  alt: string;
  tone?: 'slate' | 'amber' | 'crimson' | 'steel';
  ratio?: 'video' | 'square';
  durationLabel?: string;
  compactLabel?: string;
  className?: string;
}

const TONE_CLASSES: Record<'slate' | 'amber' | 'crimson' | 'steel', string> = {
  slate: 'from-[#1D2430] via-[#151922] to-[#0D1015]',
  amber: 'from-[#2D2218] via-[#1A1614] to-[#0F0E0E]',
  crimson: 'from-[#2B191A] via-[#181315] to-[#0E0D10]',
  steel: 'from-[#18232E] via-[#131922] to-[#0D1015]',
};

export function MediaThumb({
  src,
  alt,
  tone = 'slate',
  ratio = 'video',
  durationLabel,
  compactLabel,
  className = '',
}: MediaThumbProps) {
  const [failed, setFailed] = useState(false);
  const aspectClass = ratio === 'square' ? 'aspect-square' : 'aspect-video';

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-[#232833] bg-gradient-to-br ${TONE_CLASSES[tone]} ${aspectClass} ${className}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-200"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center">
          {ratio === 'square' ? (
            <Film className="h-5 w-5 text-[#768195]" aria-hidden="true" />
          ) : (
            <>
              <Play className="h-4 w-4 text-[#A3ADBD]" aria-hidden="true" />
              {compactLabel && (
                <span className="mt-1 line-clamp-1 font-mono text-[10px] text-[#768195]">
                  {compactLabel}
                </span>
              )}
            </>
          )}
        </div>
      )}

      {durationLabel && (
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#F1F3F6] tabular-nums">
          {durationLabel}
        </span>
      )}
    </div>
  );
}
