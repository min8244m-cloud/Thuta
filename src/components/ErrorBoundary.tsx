import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  state: State = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div className="max-w-md w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
            <h1 className="font-display text-xl font-semibold">THUTA&apos;S LIBRARY</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              The reader encountered an unexpected error. Your local books and progress remain safe
              in IndexedDB.
            </p>
            <p className="mt-3 rounded-lg bg-[var(--bg-surface-muted)] p-3 font-mono-num text-xs text-red-600 dark:text-red-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-emerald-hover)] transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
