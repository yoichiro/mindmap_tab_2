import { describe, expect, it } from 'vitest';
import { loginErrorMessage } from './authErrors';

const fallback = 'ログインできませんでした。もう一度試してください';

describe('loginErrorMessage', () => {
  it.each([
    'auth/invalid-credential',
    'auth/wrong-password',
    'auth/user-not-found',
    'auth/invalid-email',
  ])('reports wrong credentials for %s', code =>
    expect(loginErrorMessage({ code })).toBe('メールアドレスかパスワードが違うみたいです')
  );

  it('maps the remaining codes', () => {
    expect(loginErrorMessage({ code: 'auth/too-many-requests' })).toBe(
      '何度も失敗したため、少し時間をおいてから試してください'
    );
    expect(loginErrorMessage({ code: 'auth/network-request-failed' })).toBe(
      '通信できませんでした。接続を確かめて、もう一度試してください'
    );
    expect(loginErrorMessage({ code: 'auth/other' })).toBe(fallback);
  });

  it.each([new Error('boom'), null, undefined, 'auth/wrong-password', {}])(
    'falls back when there is no error code: %s',
    error => expect(loginErrorMessage(error)).toBe(fallback)
  );

  it('reads the code of an Error object', () => {
    const error = Object.assign(new Error('x'), { code: 'auth/too-many-requests' });
    expect(loginErrorMessage(error)).toBe('何度も失敗したため、少し時間をおいてから試してください');
  });
});
