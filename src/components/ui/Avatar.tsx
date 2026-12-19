import { useEffect, useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  sizeClass?: string;
  borderClass?: string;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'YC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({
  src,
  name,
  sizeClass = 'h-9 w-9 text-xs',
  borderClass = 'border-[#232833]',
}: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={name}
        className={`inline-flex shrink-0 items-center justify-center rounded-full border ${borderClass} bg-[#1C212A] font-display font-semibold text-[#F1F3F6] select-none ${sizeClass}`}
      >
        {getInitials(name)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-full border ${borderClass} object-cover ${sizeClass}`}
    />
  );
}
