import type { Request, Response } from 'express';
import type { PutResumeInput } from './resume.schemas';
import * as resumeService from './resume.service';

export async function get(req: Request, res: Response): Promise<void> {
  const resume = await resumeService.getResume(req.userId);
  res.json({ data: { resume } });
}

export async function put(req: Request, res: Response): Promise<void> {
  const { resumeText } = req.body as PutResumeInput;
  const resume = await resumeService.putResume(req.userId, resumeText);
  res.json({ data: { resume } });
}
