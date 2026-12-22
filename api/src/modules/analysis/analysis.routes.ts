import { Router } from 'express';
import { validate } from '../../middleware/validate';
import * as analysisController from './analysis.controller';
import { applicationAnalysisParamsSchema, requestAnalysisSchema } from './analysis.schemas';

// Mounted at /applications/:id/analysis, after requireAuth and userRateLimit.
// mergeParams makes the parent's :id visible here.
export const analysisRouter = Router({ mergeParams: true });

analysisRouter.post(
  '/',
  validate({ params: applicationAnalysisParamsSchema, body: requestAnalysisSchema }),
  analysisController.request,
);
analysisRouter.get(
  '/',
  validate({ params: applicationAnalysisParamsSchema }),
  analysisController.get,
);
