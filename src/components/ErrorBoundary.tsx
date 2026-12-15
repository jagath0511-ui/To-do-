import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Something went wrong while syncing your data.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string };
        if (parsed.error?.includes('Quota exceeded')) {
          readable = 'Daily cloud sync quota reached. Your data stays safe locally; quota resets tomorrow.';
        } else if (parsed.error?.includes('permission') || parsed.error?.includes('PERMISSION_DENIED')) {
          readable = 'Cloud sync permission check failed. Please sign in again or continue offline.';
        }
      } catch {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  override componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F7F6F3] dark:bg-[#141413] px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                My Day hit a snag
              </h1>
              <p className="mt-0.5 text-sm text-[#6B6962] dark:text-[#A3A096]">
                {this.state.message}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reload My Day
          </button>
        </div>
      </div>
    );
  }
}
