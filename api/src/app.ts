import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestId } from './middleware/requestId';
import { serveWeb } from './middleware/serveWeb';
import { resumeRouter } from './modules/analysis/resume.routes';
import { applicationsRouter } from './modules/applications/applications.routes';
import { authRouter } from './modules/auth/auth.routes';

// Builds the app without listening, so tests can use it without opening a fixed port.
// webDistDir is a parameter so tests can serve a folder of their own.
export function createApp(webDistDir = env.WEB_DIST_DIR): Express {
  const app = express();
  // Lets req.ip use X-Forwarded-For, but only from the configured number of proxies.
  app.set('trust proxy', env.TRUST_PROXY);

  // First, so every later middleware can use req.log.
  app.use(requestId);
  app.use(helmet());
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/v1/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/applications', applicationsRouter);
  app.use('/api/v1/resume', resumeRouter);

  if (webDistDir) {
    app.use(serveWeb(webDistDir));
  }

  // Last, so they catch whatever the routes above didn't handle.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
