import { describe, expect, it } from 'vitest';
import { shouldFocusPassword } from './loginFocus';

describe('shouldFocusPassword', () => {
  it('returns the focus when a submission ends with an error', () => {
    expect(shouldFocusPassword(true, false, 'wrong')).toBe(true);
  });

  it.each([
    ['the form has only appeared', false, false, null],
    ['an error appears without a submission', false, false, 'missing'],
    ['a submission starts', false, true, null],
    ['a submission is still running', true, true, null],
    ['a submission ends without an error', true, false, null],
  ])('leaves the focus alone when %s', (_, wasBusy, busy, error) => {
    expect(shouldFocusPassword(wasBusy, busy, error)).toBe(false);
  });
});
