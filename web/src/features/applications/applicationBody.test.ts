import { describe, expect, it } from 'vitest';
import { application } from '@/testUtils';
import { emptyFormValues, toCreateBody, toFormValues, toUpdateBody } from './applicationBody';

describe('toCreateBody', () => {
  it('leaves out empty optional fields', () => {
    const body = toCreateBody({ ...emptyFormValues(), company: 'Acme', role: 'Engineer' });

    expect(JSON.parse(JSON.stringify(body))).toEqual({
      company: 'Acme',
      role: 'Engineer',
      status: 'APPLIED',
      appliedAt: expect.any(String),
    });
  });
});

describe('toUpdateBody', () => {
  const values = toFormValues(application({ location: 'Pune' }));

  it('contains only the changed fields', () => {
    expect(toUpdateBody({ ...values, role: 'Analyst' }, { role: true })).toEqual({
      role: 'Analyst',
    });
    expect(toUpdateBody(values, {})).toEqual({});
  });

  it('clears an emptied optional field with null', () => {
    expect(toUpdateBody({ ...values, location: '' }, { location: true })).toEqual({
      location: null,
    });
  });
});
