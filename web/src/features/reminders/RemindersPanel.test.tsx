import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detailPageHandlers, jsonResponse, mockApi, reminder, renderApp } from '@/testUtils';
import type { Reminder } from './useReminders';

afterEach(() => vi.unstubAllGlobals());

const path = '/applications/app-1/reminders';

function openPage(
  reminders: Reminder[],
  create: () => Response = () => jsonResponse(201, { data: { reminder: reminder() } }),
) {
  let saved = reminders;
  const api = mockApi({
    ...detailPageHandlers,
    [path]: (init) =>
      init.method === 'POST' ? create() : jsonResponse(200, { data: { reminders: saved } }),
    [`${path}/rem-1`]: () => {
      saved = saved.filter(({ id }) => id !== 'rem-1');
      return new Response(null, { status: 204 });
    },
  });
  renderApp('/applications/app-1');
  return {
    ...api,
    posts: () =>
      api
        .callsTo(path)
        .filter(([, init]) => init.method === 'POST')
        .map(([, init]) => JSON.parse(init.body as string)),
  };
}

async function addReminder(remindAt: string) {
  fireEvent.change(await screen.findByLabelText('Remind me at'), { target: { value: remindAt } });
  fireEvent.click(screen.getByRole('button', { name: 'Add reminder' }));
}

describe('adding a reminder', () => {
  it('sends the local time as UTC, leaves out an empty note and clears the form', async () => {
    const { posts } = openPage([]);

    await addReminder('2099-01-15T09:30');

    expect(await screen.findByText('Reminder added')).toBeInTheDocument();
    expect(posts()).toEqual([{ remindAt: new Date(2099, 0, 15, 9, 30).toISOString() }]);
    expect(screen.getByLabelText('Remind me at')).toHaveValue('');
  });

  it.each([
    ['', 'Choose a date and time'],
    ['2020-01-15T09:30', 'Choose a time in the future'],
  ])('rejects the time "%s" without sending it', async (remindAt, message) => {
    const { posts } = openPage([]);

    await addReminder(remindAt);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(posts()).toEqual([]);
  });

  it("shows the API's error beside the field", async () => {
    openPage([], () =>
      jsonResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: [{ field: 'remindAt', message: 'Must be in the future' }],
        },
      }),
    );

    await addReminder('2099-01-15T09:30');

    expect(await screen.findByText('Must be in the future')).toBeInTheDocument();
    expect(screen.getByLabelText('Remind me at')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('the list', () => {
  it('says what happened to each reminder', async () => {
    openPage([
      reminder({ id: 'a', sentAt: '2026-12-04T09:00:00.000Z' }),
      reminder({ id: 'b', failedAt: '2026-12-05T09:00:00.000Z' }),
      reminder({ id: 'c', note: 'Email the recruiter' }),
    ]);

    const list = await screen.findByRole('list', { name: 'Reminders' });
    const [sent, failed, scheduled] = within(list).getAllByRole('listitem');
    expect(sent).toHaveTextContent('Sent');
    expect(failed).toHaveTextContent('Failed to send');
    expect(scheduled).toHaveTextContent('Scheduled');
    expect(scheduled).toHaveTextContent('Email the recruiter');
  });

  it('asks before deleting, then moves focus to the panel', async () => {
    const api = openPage([reminder()]);

    fireEvent.click(await screen.findByRole('button', { name: /^Delete reminder/ }));
    const dialog = screen.getByRole('alertdialog');
    expect(api.callsTo(`${path}/rem-1`)).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('No reminders yet.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(api.callsTo(`${path}/rem-1`)).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Reminders' })).toHaveFocus());
  });
});
