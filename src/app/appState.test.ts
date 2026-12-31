import { describe, expect, it } from 'vitest';
import type { Mindmap } from '../data/mindmap';
import { AppAction, AppState, initialState, reduce } from './appState';
import { MSG } from './messages';

const mk = (id: string, content: string, created: number): Mindmap => ({
  id,
  content,
  created,
  updated: created,
});
const items = [mk('a', 'Old\n\tx', 1), mk('b', 'New', 2)];

const run = (...actions: AppAction[]): AppState => actions.reduce(reduce, initialState);
const signedOut: AppAction = { type: 'authResolved', email: null };
const signedIn: AppAction = { type: 'authResolved', email: 'a@b.c' };
const started: AppAction = { type: 'listLoadStarted' };
const loaded: AppAction = { type: 'listLoaded', token: 1, items };
const openA: AppAction = { type: 'mindmapOpened', id: 'a' };
const closedLogin = { open: false, busy: false, error: null };

// Asserts that the action is a no-op which preserves the state object itself.
const expectIgnored = (state: AppState, action: AppAction) =>
  expect(reduce(state, action)).toBe(state);

describe('wording', () => {
  it('matches the design document', () => {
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
    });
  });
});

describe('start up and session', () => {
  it('starts in the preparing state', () => {
    expect(initialState).toEqual({
      auth: { kind: 'pending' },
      list: { kind: 'idle' },
      loadToken: 0,
      openId: null,
      content: '',
      status: { text: '準備しています', busy: true },
      login: closedLogin,
    });
  });

  it('invites sign-in when no session exists, keeping typed text', () => {
    const s = run({ type: 'contentChanged', content: 'draft' }, signedOut);
    expect(s).toMatchObject({
      auth: { kind: 'signedOut' },
      content: 'draft',
      loadToken: 0,
      status: { text: MSG.signedOut, busy: false },
    });
  });

  it('ignores a repeated signed-out notification', () => {
    expectIgnored(run(signedOut, { type: 'contentChanged', content: 'draft' }), signedOut);
  });

  it('prepares to load when a previous session is restored', () => {
    expect(run(signedIn)).toMatchObject({
      auth: { kind: 'signedIn', email: 'a@b.c' },
      list: { kind: 'idle' },
      status: { text: MSG.preparing, busy: true },
    });
  });

  it('keeps typed text when the user signs in and closes the dialog', () => {
    const s = run(
      signedOut,
      { type: 'contentChanged', content: 'draft' },
      { type: 'loginOpened' },
      { type: 'loginSubmitted' },
      signedIn
    );
    expect(s).toMatchObject({
      content: 'draft',
      openId: null,
      auth: { kind: 'signedIn', email: 'a@b.c' },
      login: closedLogin,
      status: { text: MSG.preparing, busy: true },
    });
  });

  it('changes nothing when the same user is reported again', () => {
    expectIgnored(run(signedIn, started, loaded, openA), signedIn);
  });

  it('drops everything of the previous user when a different user appears', () => {
    const before = run(signedIn, started, loaded, openA);
    const s = reduce(before, { type: 'authResolved', email: 'z@b.c' });
    expect(s).toEqual({
      ...initialState,
      auth: { kind: 'signedIn', email: 'z@b.c' },
      loadToken: 2,
    });
    expectIgnored(s, loaded);
  });

  it('clears the list, the open id and the text on sign-out', () => {
    const s = run(signedIn, started, loaded, openA, signedOut);
    expect(s).toEqual({
      ...initialState,
      auth: { kind: 'signedOut' },
      loadToken: 2,
      status: { text: 'ログアウトしました', busy: false },
    });
  });
});

describe('loading the list', () => {
  it('shows loading, then the count, newest first, without opening anything', () => {
    const loading = run(signedIn, started);
    expect(loading).toMatchObject({
      list: { kind: 'loading' },
      loadToken: 1,
      status: { text: MSG.loading, busy: true },
    });
    const s = reduce(loading, loaded);
    expect(s.list).toEqual({ kind: 'loaded', items: [items[1], items[0]] });
    expect(s).toMatchObject({
      status: { text: '2 件のマインドマップを読み込みました', busy: false },
      openId: null,
      content: '',
    });
  });

  it('counts a single mindmap', () => {
    const s = run(signedIn, started, { type: 'listLoaded', token: 1, items: [items[0]] });
    expect(s.status.text).toBe('1 件のマインドマップを読み込みました');
  });

  it('reports an empty list', () => {
    const s = run(signedIn, started, { type: 'listLoaded', token: 1, items: [] });
    expect(s.status).toEqual({ text: 'まだマインドマップがありません', busy: false });
  });

  it('reports a failure', () => {
    const s = run(signedIn, started, { type: 'listFailed', token: 1 });
    expect(s).toMatchObject({
      list: { kind: 'failed' },
      status: { text: MSG.loadFailed, busy: false },
    });
  });

  it('can retry after a failure', () => {
    const s = run(signedIn, started, { type: 'listFailed', token: 1 }, started);
    expect(s).toMatchObject({ list: { kind: 'loading' }, loadToken: 2 });
  });

  it('keeps the open mindmap and the text while reloading', () => {
    const s = run(signedIn, started, loaded, openA, started);
    expect(s).toMatchObject({ openId: 'a', content: 'Old\n\tx' });
  });

  it('does not start loading unless signed in', () => {
    expectIgnored(initialState, started);
    expectIgnored(run(signedOut), started);
  });

  it('ignores results carrying an old token', () => {
    const s = run(signedIn, started, started);
    expectIgnored(s, loaded);
    expectIgnored(s, { type: 'listFailed', token: 1 });
  });

  it.each([{ kind: 'pending' } as const, { kind: 'signedOut' } as const])(
    'ignores results arriving while the session is $kind',
    auth => {
      const s: AppState = { ...run(signedIn, started), auth };
      expectIgnored(s, loaded);
      expectIgnored(s, { type: 'listFailed', token: 1 });
    }
  );

  it('ignores a load that finishes after sign-out', () => {
    const s = run(signedIn, started, signedOut);
    expectIgnored(s, loaded);
    expectIgnored(s, { type: 'listFailed', token: 1 });
  });

  it('ignores a second result for a finished load', () => {
    expectIgnored(run(signedIn, started, loaded), { type: 'listFailed', token: 1 });
    expectIgnored(run(signedIn, started, { type: 'listFailed', token: 1 }), loaded);
  });
});

describe('opening and editing', () => {
  it('opens a mindmap, replacing the text', () => {
    const s = run(signedIn, started, loaded, { type: 'contentChanged', content: 'draft' }, openA);
    expect(s).toMatchObject({
      openId: 'a',
      content: 'Old\n\tx',
      status: { text: '「Old」を開きました', busy: false },
    });
  });

  it('names an empty mindmap Untitled', () => {
    const s = run(
      signedIn,
      started,
      { type: 'listLoaded', token: 1, items: [mk('e', '', 1)] },
      { type: 'mindmapOpened', id: 'e' }
    );
    expect(s.status.text).toBe('「Untitled」を開きました');
  });

  it('ignores an unknown id', () => {
    expectIgnored(run(signedIn, started, loaded), { type: 'mindmapOpened', id: 'zzz' });
  });

  it('ignores opening while the list is not loaded', () => {
    expectIgnored(initialState, openA);
    expectIgnored(run(signedIn), openA);
    expectIgnored(run(signedIn, started), openA);
    expectIgnored(run(signedIn, started, { type: 'listFailed', token: 1 }), openA);
  });

  it('changes nothing when the open mindmap is selected again untouched', () => {
    expectIgnored(run(signedIn, started, loaded, openA), openA);
  });

  it('restores the saved text when the open mindmap is selected again after editing', () => {
    const s = run(
      signedIn,
      started,
      loaded,
      openA,
      { type: 'contentChanged', content: 'x' },
      openA
    );
    expect(s.content).toBe('Old\n\tx');
  });

  it('switches to another mindmap with the same text', () => {
    const twins = [mk('a', 'Same', 1), mk('b', 'Same', 2)];
    const s = run(signedIn, started, { type: 'listLoaded', token: 1, items: twins }, openA, {
      type: 'mindmapOpened',
      id: 'b',
    });
    expect(s.openId).toBe('b');
  });

  it('announces the open mindmap again after a reload', () => {
    const s = run(signedIn, started, loaded, openA, started, { ...loaded, token: 2 }, openA);
    expect(s.status.text).toBe('「Old」を開きました');
  });

  it('stores edited text without touching anything else', () => {
    const before = run(signedIn, started, loaded, openA);
    expect(reduce(before, { type: 'contentChanged', content: 'edited' })).toEqual({
      ...before,
      content: 'edited',
    });
  });

  it('ignores a change to the same text', () => {
    expectIgnored(initialState, { type: 'contentChanged', content: '' });
  });
});

describe('login dialog', () => {
  const open = run(signedOut, { type: 'loginOpened' });
  const busy = reduce(open, { type: 'loginSubmitted' });
  const failed = reduce(busy, { type: 'loginFailed', message: 'x' });

  it('opens, submits, fails and closes', () => {
    expect(open.login).toEqual({ open: true, busy: false, error: null });
    expect(busy.login).toEqual({ open: true, busy: true, error: null });
    expect(failed.login).toEqual({ open: true, busy: false, error: 'x' });
    expect(reduce(open, { type: 'loginClosed' }).login).toEqual(closedLogin);
    expect(reduce(failed, { type: 'loginClosed' }).login).toEqual(closedLogin);
  });

  it('changes only the dialog, leaving the rest of the state alone', () => {
    const before = run(signedOut, { type: 'contentChanged', content: 'draft' });
    const actions: AppAction[] = [
      { type: 'loginOpened' },
      { type: 'loginSubmitted' },
      { type: 'loginFailed', message: 'x' },
      { type: 'loginClosed' },
    ];
    actions.reduce((state, action) => {
      const next = reduce(state, action);
      expect(next).toEqual({ ...before, login: next.login });
      return next;
    }, before);
  });

  it('clears the previous error when submitting again', () => {
    expect(reduce(failed, { type: 'loginSubmitted' }).login).toEqual(busy.login);
  });

  it('shows a validation error without a submission', () => {
    const s = reduce(open, { type: 'loginFailed', message: 'empty' });
    expect(s.login).toEqual({ open: true, busy: false, error: 'empty' });
  });

  it('replaces an earlier error with a new one', () => {
    const s = reduce(failed, { type: 'loginFailed', message: 'y' });
    expect(s.login.error).toBe('y');
  });

  it('ignores the same failure reported twice', () => {
    expectIgnored(failed, { type: 'loginFailed', message: 'x' });
  });

  it('stops being busy even if the failure repeats the shown message', () => {
    const stillShowing: AppState = { ...busy, login: { open: true, busy: true, error: 'x' } };
    expect(reduce(stillShowing, { type: 'loginFailed', message: 'x' }).login.busy).toBe(false);
  });

  it('cannot be closed or resubmitted while busy', () => {
    expectIgnored(busy, { type: 'loginClosed' });
    expectIgnored(busy, { type: 'loginSubmitted' });
  });

  it('keeps its error when asked to open again', () => {
    expectIgnored(failed, { type: 'loginOpened' });
  });

  it('opens only when signed out', () => {
    expectIgnored(initialState, { type: 'loginOpened' });
    expectIgnored(run(signedIn), { type: 'loginOpened' });
  });

  it('ignores dialog actions while it is closed', () => {
    const closed = run(signedOut);
    expectIgnored(closed, { type: 'loginClosed' });
    expectIgnored(closed, { type: 'loginSubmitted' });
    expectIgnored(closed, { type: 'loginFailed', message: 'x' });
  });
});
