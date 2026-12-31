import { describe, expect, it } from 'vitest';
import { MSG } from './messages';

describe('wording', () => {
  it('keeps every user facing string word for word', () => {
    const { loaded: loadedText, opened, ...fixed } = MSG;
    expect(loadedText(3)).toBe('3 件のマインドマップを読み込みました');
    expect(opened('旅行')).toBe('「旅行」を開きました');
    expect(fixed).toEqual({
      preparing: '準備しています',
      signedOut: 'ログインすると、保存してあるマインドマップを開けます',
      loading: 'マインドマップを読み込んでいます',
      none: 'まだマインドマップがありません',
      loadFailed: 'マインドマップを読み込めませんでした',
      loggedOut: 'ログアウトしました',
      historyLoading: '読み込んでいます…',
      historyFailed: '読み込めませんでした',
      bannerFailed: 'うまく読み込めませんでした。通信の状態を確かめてください。',
      retry: 'もう一度試す',
      sessionChecking: '確認しています…',
      sessionSignedOut: 'ログインしていません',
      login: 'ログイン…',
      logout: 'ログアウト',
      loginTitle: 'ログイン',
      loginLead: '保存してあるマインドマップを開きます',
      email: 'メールアドレス',
      password: 'パスワード',
      loginSubmit: 'ログイン',
      loginBusy: 'ログイン中…',
      missingCredentials: 'メールアドレスとパスワードを入力してください',
      editorPlaceholder: 'ここに書いてみましょう',
      mapHint: '左に文字を書くと、ここにマインドマップがあらわれます',
      editorLabel: 'マインドマップのテキスト',
      appName: 'Mindmap Tab',
      historyMenu: 'History',
      sessionMenu: 'Session',
      close: '閉じる',
    });
  });
});
