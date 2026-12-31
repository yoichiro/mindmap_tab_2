import { describe, expect, it } from 'vitest';
import { loginErrorMessage } from './authErrors';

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
    expect(loginErrorMessage(error)).toBe(
      'Too many attempts. Please wait a moment and try again.'
    );
  });
});
