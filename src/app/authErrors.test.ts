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

  it.each([
    ['auth/too-many-requests', '何度も失敗したため、少し時間をおいてから試してください'],
    ['auth/network-request-failed', '通信できませんでした。接続を確かめて、もう一度試してください'],
    ['auth/other', fallback],
  ])('maps %s', (code, message) => expect(loginErrorMessage({ code })).toBe(message));

  it.each([new Error('boom'), null, undefined, 'auth/wrong-password', {}])(
    'falls back when there is no error code: %s',
    error => expect(loginErrorMessage(error)).toBe(fallback)
  );

  it('reads the code of an Error object', () => {
    const error = Object.assign(new Error('x'), { code: 'auth/too-many-requests' });
    expect(loginErrorMessage(error)).toBe('何度も失敗したため、少し時間をおいてから試してください');
  });
});
