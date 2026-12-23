import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library only does this by itself when Vitest's globals are on.
afterEach(cleanup);

// jsdom has no Web Locks. Tests run as a single tab, so there is never a wait.
Object.defineProperty(navigator, 'locks', {
  value: { request: (_name: string, action: () => Promise<unknown>) => action() },
});
