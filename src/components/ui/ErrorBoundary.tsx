import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(_error: Error, _errorInfo: ErrorInfo) {
    // Intentionally silent in console for clean production UX; error is shown in UI state.
  }

  private handleResetView = () => {
    this.setState({ hasError: false, message: '' });
  };

  private handleGoOverview = () => {
    window.location.hash = '#/overview';
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-screen w-full items-center justify-center bg-[#0B0D10] px-4 py-12 text-[#F1F3F6]"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#232833] bg-[#12151B] p-6 sm:p-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#3F2020] bg-[#1D1214] text-[#F87171]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-xl font-semibold text-[#F1F3F6]">
              Something went wrong displaying this view
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#A3ADBD]">
              Your saved local workspace data has not been deleted. You can retry this view or return to Overview.
            </p>
            {this.state.message && (
              <p className="mt-4 rounded-lg border border-[#232833] bg-[#0F1217] px-3 py-2 font-mono text-xs text-[#A3ADBD] break-words">
                {this.state.message}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={this.handleResetView}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F1F3F6] px-4 py-2 text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
              <button
                type="button"
                onClick={this.handleGoOverview}
                className="min-h-[42px] rounded-lg border border-[#2F3645] bg-[#171B22] px-4 py-2 text-sm font-medium text-[#F1F3F6] transition-colors hover:bg-[#1C212A] cursor-pointer"
              >
                Return to Overview
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
