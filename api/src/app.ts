import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestId } from './middleware/requestId';

// Builds the app without listening, so tests can use it without opening a fixed port.
export function createApp(): Express {
  const app = express();

  // First, so every later middleware can use req.log.
  app.use(requestId);
  app.use(helmet());
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(express.json());

  app.get('/api/v1/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  // Last, so they catch whatever the routes above didn't handle.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
