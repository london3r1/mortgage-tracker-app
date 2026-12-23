import React from 'react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Application render error:', error);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-brand-primary gap-4 px-6 text-center">
        <h1 className="text-white text-2xl font-semibold">Something went wrong loading the app.</h1>
        <p className="text-brand-accent text-sm">Refresh the page to try again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-brand-secondary text-white font-semibold rounded-lg hover:bg-opacity-90 transition-colors"
        >
          Refresh
        </button>
      </div>
    );
  }
}

export default AppErrorBoundary;
