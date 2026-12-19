interface Option<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'sm',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#232833] bg-[#0F1217] p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`whitespace-nowrap shrink-0 rounded-md font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#E5483A] cursor-pointer ${
              size === 'sm' ? 'px-3 py-1.5 text-xs min-h-[34px]' : 'px-3.5 py-2 text-xs sm:text-sm min-h-[40px]'
            } ${
              active
                ? 'bg-[#232833] text-[#F1F3F6]'
                : 'text-[#A3ADBD] hover:bg-[#171B22] hover:text-[#F1F3F6]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
