import { describe, expect, it } from 'vitest';
import {
  isUserNotFoundError,
  loginErrorMessage,
  passwordResetErrorMessage,
  signUpErrorMessage,
} from './authErrors';

const fallback = 'Could not sign in. Please try again.';

describe('loginErrorMessage', () => {
  it.each([
    'auth/invalid-credential',
    'auth/wrong-password',
    'auth/user-not-found',
    'auth/invalid-email',
  ])('reports wrong credentials for %s', code =>
    expect(loginErrorMessage({ code })).toBe("Hmm, that email or password doesn't look right.")
  );

  it.each([
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/network-request-failed', 'Could not connect. Please check your network and try again.'],
    ['auth/other', fallback],
  ])('maps %s', (code, message) => expect(loginErrorMessage({ code })).toBe(message));

  it.each([new Error('boom'), null, undefined, 'auth/wrong-password', {}])(
    'falls back when there is no error code: %s',
    error => expect(loginErrorMessage(error)).toBe(fallback)
  );

  it('reads the code of an Error object', () => {
    const error = Object.assign(new Error('x'), { code: 'auth/too-many-requests' });
    expect(loginErrorMessage(error)).toBe('Too many attempts. Please wait a moment and try again.');
  });
});

describe('isUserNotFoundError', () => {
  it('returns true only when error.code is auth/user-not-found', () => {
    expect(isUserNotFoundError({ code: 'auth/user-not-found' })).toBe(true);
    expect(
      isUserNotFoundError(Object.assign(new Error('missing'), { code: 'auth/user-not-found' }))
    ).toBe(true);
    expect(isUserNotFoundError({ code: 'auth/invalid-email' })).toBe(false);
    expect(isUserNotFoundError(null)).toBe(false);
    expect(isUserNotFoundError(undefined)).toBe(false);
    expect(isUserNotFoundError('auth/user-not-found')).toBe(false);
  });
});

describe('signUpErrorMessage', () => {
  const signUpFallback = 'Could not create your account. Please try again.';

  it.each([
    ['auth/email-already-in-use', 'An account with that email already exists.'],
    ['auth/invalid-email', 'Please enter a valid email address.'],
    ['auth/weak-password', 'Password must be at least 6 characters.'],
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/network-request-failed', 'Could not connect. Please check your network and try again.'],
    ['auth/other', signUpFallback],
  ])('maps %s', (code, message) => expect(signUpErrorMessage({ code })).toBe(message));

  it.each([new Error('boom'), null, undefined, {}])(
    'falls back when there is no error code: %s',
    error => expect(signUpErrorMessage(error)).toBe(signUpFallback)
  );
});

describe('passwordResetErrorMessage', () => {
  const resetFallback = 'Could not send the reset email. Please try again.';

  it.each([
    ['auth/invalid-email', 'Please enter a valid email address.'],
    ['auth/too-many-requests', 'Too many attempts. Please wait a moment and try again.'],
    ['auth/network-request-failed', 'Could not connect. Please check your network and try again.'],
    // auth/user-not-found must never expose whether the account exists.
    ['auth/user-not-found', resetFallback],
    ['auth/other', resetFallback],
  ])('maps %s', (code, message) => expect(passwordResetErrorMessage({ code })).toBe(message));

  it.each([new Error('boom'), null, undefined, {}])(
    'falls back when there is no error code: %s',
    error => expect(passwordResetErrorMessage(error)).toBe(resetFallback)
  );
});
