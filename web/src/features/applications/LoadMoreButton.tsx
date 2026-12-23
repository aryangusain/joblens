import { useEffect, useEffectEvent, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

interface LoadMoreButtonProps {
  onLoadMore: () => void;
  loading: boolean;
  /** The last attempt failed. */
  failed: boolean;
  /** Something else is loading, so don't start on the next page yet. */
  paused: boolean;
}

// Loads the next page when it scrolls into view. Being a real button, it also
// works by hand, and is how to try again after a failure.
export function LoadMoreButton({ onLoadMore, loading, failed, paused }: LoadMoreButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const loadMore = useEffectEvent(onLoadMore);
  // Not after a failure: the button is still in view, so it would retry forever.
  const automatic = !loading && !failed && !paused;

  useEffect(() => {
    const button = buttonRef.current;
    if (!automatic || !button) {
      return;
    }
    // Observing reports the current position straight away. So when a page has
    // loaded and the button is still in view, the next page loads too.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          loadMore();
        }
      },
      // Starts a little early, so the next rows are usually there in time.
      { rootMargin: '200px' },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [automatic]);

  return (
    <div className="flex flex-col items-center gap-2">
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t load more applications.
        </p>
      )}
      <Button
        ref={buttonRef}
        variant="outline"
        size="lg"
        disabled={loading || paused}
        onClick={onLoadMore}
      >
        {loading && <Spinner />}
        {failed ? 'Try again' : 'Load more'}
      </Button>
    </div>
  );
}
