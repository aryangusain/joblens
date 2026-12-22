import type { Request, Response } from 'express';
import type {
  ApplicationIdParams,
  CreateApplicationInput,
  ListApplicationsQuery,
  UpdateApplicationInput,
} from './applications.schemas';
import * as applicationsService from './applications.service';

export async function create(req: Request, res: Response): Promise<void> {
  const application = await applicationsService.createApplication(
    req.userId,
    req.body as CreateApplicationInput,
  );

  res
    .status(201)
    .location(`/api/v1/applications/${application.id}`)
    .json({ data: { application } });
}

export async function list(req: Request, res: Response): Promise<void> {
  // validate() stores the parsed query here; see validate.ts for why.
  const query = res.locals.query as ListApplicationsQuery;
  const { applications, nextCursor } = await applicationsService.listApplications(
    req.userId,
    query,
  );
  res.json({ data: { applications }, meta: { nextCursor } });
}

export async function getById(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ApplicationIdParams;
  const application = await applicationsService.getApplication(req.userId, id);
  res.json({ data: { application } });
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ApplicationIdParams;
  const application = await applicationsService.updateApplication(
    req.userId,
    id,
    req.body as UpdateApplicationInput,
  );
  res.json({ data: { application } });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ApplicationIdParams;
  await applicationsService.deleteApplication(req.userId, id);
  res.status(204).end();
}
