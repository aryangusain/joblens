import { toAppliedAt, toDateInputValue } from '@/lib/dates';
import type { ApplicationFormValues } from '@/lib/schemas';
import type { ApplicationStatus } from './applicationStatus';
import type { Application } from './useApplications';

export interface CreateApplicationBody {
  company: string;
  role: string;
  status: ApplicationStatus;
  appliedAt: string;
  jobUrl?: string;
  location?: string;
  notes?: string;
}

/** Fields left out stay as they are; null clears an optional one. */
export interface UpdateApplicationBody {
  company?: string;
  role?: string;
  status?: ApplicationStatus;
  appliedAt?: string;
  jobUrl?: string | null;
  location?: string | null;
  notes?: string | null;
}

/** Which fields the user changed, as React Hook Form reports them. */
export type DirtyFields = Partial<Record<keyof ApplicationFormValues, boolean>>;

export function emptyFormValues(): ApplicationFormValues {
  return {
    company: '',
    role: '',
    status: 'APPLIED',
    appliedAt: toDateInputValue(new Date()),
    jobUrl: '',
    location: '',
    notes: '',
  };
}

export function toFormValues(application: Application): ApplicationFormValues {
  return {
    company: application.company,
    role: application.role,
    status: application.status,
    appliedAt: toDateInputValue(new Date(application.appliedAt)),
    jobUrl: application.jobUrl ?? '',
    location: application.location ?? '',
    notes: application.notes ?? '',
  };
}

export function toCreateBody(values: ApplicationFormValues): CreateApplicationBody {
  return {
    company: values.company,
    role: values.role,
    status: values.status,
    appliedAt: toAppliedAt(values.appliedAt),
    // The API rejects '', and undefined is left out of the JSON.
    jobUrl: values.jobUrl || undefined,
    location: values.location || undefined,
    notes: values.notes || undefined,
  };
}

// Only the changed fields. This matters most for the date: sending it every time
// would replace the exact time stored with it. Status isn't here because it is
// changed on the detail page.
export function toUpdateBody(
  values: ApplicationFormValues,
  dirty: DirtyFields,
): UpdateApplicationBody {
  const body: UpdateApplicationBody = {};
  if (dirty.company) body.company = values.company;
  if (dirty.role) body.role = values.role;
  if (dirty.appliedAt) body.appliedAt = toAppliedAt(values.appliedAt);
  if (dirty.jobUrl) body.jobUrl = values.jobUrl || null;
  if (dirty.location) body.location = values.location || null;
  if (dirty.notes) body.notes = values.notes || null;
  return body;
}
