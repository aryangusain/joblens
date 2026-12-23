import { useEffect } from 'react';

// Names the page in the browser tab and history. It is also the first thing a
// screen reader says about a page.
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · JobLens`;
  }, [title]);
}
