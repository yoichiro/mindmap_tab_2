import { describe, expect, it } from 'vitest';
import { focusTargetAfterError, focusTargetForMode, shouldFocusPassword } from './loginFocus';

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

describe('focusTargetAfterError', () => {
  it('returns password for signIn and signUp and email for reset', () => {
    expect(focusTargetAfterError('signIn', true, false, 'wrong')).toBe('password');
    expect(focusTargetAfterError('signUp', true, false, 'taken')).toBe('password');
    expect(focusTargetAfterError('reset', true, false, 'invalid')).toBe('email');
  });

  it.each([
    ['not previously busy', false, false, 'missing'],
    ['still busy', true, true, null],
    ['ended without error', true, false, null],
  ])('returns null when %s', (_, wasBusy, busy, error) => {
    expect(focusTargetAfterError('signIn', wasBusy, busy, error)).toBeNull();
  });
});

describe('focusTargetForMode', () => {
  it.each([
    ['signIn', '', 'email'],
    ['signIn', '   ', 'email'],
    ['signIn', 'a@b.c', 'password'],
    ['signUp', '', 'email'],
    ['signUp', 'a@b.c', 'password'],
    ['reset', '', 'email'],
    ['reset', 'a@b.c', 'email'],
  ] as const)('targets %s mode with "%s" -> %s', (mode, email, expected) => {
    expect(focusTargetForMode(mode, email)).toBe(expected);
  });
});
