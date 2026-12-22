import type { Request, Response } from 'express';
import type { ApplicationAnalysisParams, RequestAnalysisInput } from './analysis.schemas';
import * as analysisService from './analysis.service';

export async function request(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ApplicationAnalysisParams;
  const { jobDescription } = req.body as RequestAnalysisInput;
  const { analysis, queued } = await analysisService.requestAnalysis(
    req.userId,
    id,
    jobDescription,
  );

  // 202 says "accepted, still working"; Location is where to poll for the
  // result. A cached result is already complete, so it gets a plain 200.
  res
    .status(queued ? 202 : 200)
    .location(`/api/v1/applications/${id}/analysis`)
    .json({ data: { analysis } });
}

export async function get(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ApplicationAnalysisParams;
  const analysis = await analysisService.getAnalysis(req.userId, id);
  res.json({ data: { analysis } });
}
