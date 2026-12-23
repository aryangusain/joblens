import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library only does this by itself when Vitest's globals are on.
afterEach(cleanup);

// jsdom has no Web Locks. Tests run as a single tab, so there is never a wait.
Object.defineProperty(navigator, 'locks', {
  value: { request: (_name: string, action: () => Promise<unknown>) => action() },
});

// jsdom has no layout, so nothing ever scrolls into view. Tests that need it to
// use vi.stubGlobal, and vi.unstubAllGlobals then brings this one back.
Object.defineProperty(globalThis, 'IntersectionObserver', {
  writable: true,
  configurable: true,
  value: class {
    observe() {}
    disconnect() {}
  },
});

// jsdom only prints an error when this is called.
window.scrollTo = () => {};
