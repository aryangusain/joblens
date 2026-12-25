import path from 'node:path';
import express, { Router } from 'express';
import { notFoundHandler } from './errorHandler';

// Serves the built frontend, so in production the app and the API share one
// address. Must come after the API routes.
export function serveWeb(webDistDir: string): Router {
  const router = Router();

  // Unknown API paths stay JSON 404s instead of falling through to the page.
  router.use('/api', notFoundHandler);

  // Vite puts a hash of the content in these file names, so a file never changes
  // and can be cached for good. A missing one is a 404: answering with HTML would
  // give the browser a page where it expects a script.
  router.use(
    '/assets',
    express.static(path.join(webDistDir, 'assets'), { immutable: true, maxAge: '1y' }),
    notFoundHandler,
  );

  // Other files, such as the favicon. index.html is left to the route below.
  router.use(express.static(webDistDir, { index: false }));

  // Every other path is a page that React Router handles in the browser.
  router.get('/{*path}', (_req, res) => {
    // Always check for a new version, because index.html names the current assets.
    res.set('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: webDistDir });
  });

  return router;
}
