import { describe, expect, it } from 'vitest';
import { toAppliedAt, toDateInputValue } from './dates';

// Built from local parts, so these pass in any time zone.
const lateOnMarch5 = new Date(2026, 2, 5, 23, 30);
const earlyOnMarch5 = new Date(2026, 2, 5, 0, 30);

describe('toDateInputValue', () => {
  it('uses the local day, even close to midnight', () => {
    expect(toDateInputValue(lateOnMarch5)).toBe('2026-03-05');
    expect(toDateInputValue(earlyOnMarch5)).toBe('2026-03-05');
  });
});

describe('toAppliedAt', () => {
  it('uses the current time for today', () => {
    expect(toAppliedAt('2026-03-05', lateOnMarch5)).toBe(lateOnMarch5.toISOString());
  });

  it('uses local noon for any other day', () => {
    expect(toAppliedAt('2026-03-04', lateOnMarch5)).toBe(new Date(2026, 2, 4, 12).toISOString());
  });
});
