import type { Request, Response } from 'express';
import type {
  ApplicationRemindersParams,
  CreateReminderInput,
  ReminderParams,
} from './reminders.schemas';
import * as remindersService from './reminders.service';

export async function create(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ApplicationRemindersParams;
  const reminder = await remindersService.createReminder(
    req.userId,
    id,
    req.body as CreateReminderInput,
  );

  res
    .status(201)
    .location(`/api/v1/applications/${id}/reminders/${reminder.id}`)
    .json({ data: { reminder } });
}

export async function list(req: Request, res: Response): Promise<void> {
  const { id } = req.params as ApplicationRemindersParams;
  const reminders = await remindersService.listReminders(req.userId, id);
  res.json({ data: { reminders } });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { id, reminderId } = req.params as ReminderParams;
  await remindersService.deleteReminder(req.userId, id, reminderId);
  res.status(204).end();
}
