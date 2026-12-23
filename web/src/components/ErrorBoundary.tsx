import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

// If a component throws while rendering, React removes the whole page. This shows
// a message instead. It is a class because React has no hook for it. React logs
// the error itself, and failed requests never get here: pages handle those.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-bold">Something went wrong</h1>
        <p className="text-muted-foreground">Reloading the page usually fixes this.</p>
        <Button size="lg" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </main>
    );
  }
}
