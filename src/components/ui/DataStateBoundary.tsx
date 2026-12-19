import { AlertCircle, FolderOpen, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DataViewState } from '../../types/domain';

interface DataStateBoundaryProps {
  state: DataViewState;
  children: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  errorTitle?: string;
  errorDescription?: string;
  onRetry?: () => void;
  loadingRows?: number;
}

export function DataStateBoundary({
  state,
  children,
  emptyTitle = 'No records to display',
  emptyDescription = 'Add a draft or restore sample demo data to explore this workspace view.',
  emptyActionLabel = 'Restore Demo View',
  onEmptyAction,
  errorTitle = 'Preview error state',
  errorDescription = 'Simulated local view error to verify error recovery UI. No live network call was attempted.',
  onRetry,
  loadingRows = 3,
}: DataStateBoundaryProps) {
  if (state === 'loading') {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading view">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[116px] rounded-xl border border-[#232833] bg-[#12151B] p-5"
            >
              <div className="h-3 w-24 animate-pulse rounded bg-[#1C212A]" />
              <div className="mt-4 h-7 w-28 animate-pulse rounded bg-[#232833]" />
              <div className="mt-4 h-3 w-36 animate-pulse rounded bg-[#1C212A]" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-[#232833] bg-[#12151B] p-5">
          <div className="h-4 w-40 animate-pulse rounded bg-[#232833]" />
          <div className="mt-5 space-y-3">
            {Array.from({ length: loadingRows }).map((_, i) => (
              <div key={i} className="h-12 w-full animate-pulse rounded-lg bg-[#171B22]" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (state === 'empty') {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#232833] bg-[#12151B] px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#232833] bg-[#171B22] text-[#768195]">
          <FolderOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-4 text-lg font-semibold text-[#F1F3F6]">{emptyTitle}</h3>
        <p className="mt-2 max-w-md text-sm text-[#A3ADBD] leading-relaxed">
          {emptyDescription}
        </p>
        {onEmptyAction && (
          <button
            type="button"
            onClick={onEmptyAction}
            className="mt-6 min-h-[44px] rounded-lg bg-[#F1F3F6] px-5 py-2.5 text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5483A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-xl border border-[#232833] bg-[#12151B] px-6 py-16 text-center"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#3F2020] bg-[#1D1214] text-[#F87171]">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-4 text-lg font-semibold text-[#F1F3F6]">{errorTitle}</h3>
        <p className="mt-2 max-w-md text-sm text-[#A3ADBD] leading-relaxed">
          {errorDescription}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#2F3645] bg-[#171B22] px-5 py-2.5 text-sm font-medium text-[#F1F3F6] transition-colors hover:bg-[#1C212A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5483A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Return to Demo Data
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}
