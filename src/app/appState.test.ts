import { describe, expect, it } from 'vitest';
import type { Mindmap } from '../data/mindmap';
import {
  AppAction,
  AppState,
  createInitialState,
  initialState,
  openMindmapCreated,
  reduce,
} from './appState';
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
const closedLogin = { open: false, mode: 'signIn' as const, busy: false, error: null, notice: null };

// Asserts that the action is a no-op which preserves the state object itself.
const expectIgnored = (state: AppState, action: AppAction) =>
  expect(reduce(state, action)).toBe(state);

describe('start up and session', () => {
  it('starts in the preparing state', () => {
    expect(initialState).toEqual({
      loginEmail: '',
      auth: { kind: 'pending' },
      list: { kind: 'idle' },
      loadToken: 0,
      openId: null,
      content: '',
      status: { text: 'Getting things ready', busy: true },
      login: closedLogin,
      deleteDialog: { open: false, busy: false, error: null },
      saving: false,
      startup: null,
      autoOpens: 0,
      calendarOpen: false,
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

  it('clears local openId, list, and content when signing in with a saved local mindmap open', () => {
    const before = run(signedOut, started, loaded, openA);
    const s = reduce(before, signedIn);
    expect(s).toMatchObject({
      auth: { kind: 'signedIn', email: 'a@b.c' },
      list: { kind: 'idle' },
      openId: null,
      content: '',
      status: { text: MSG.preparing, busy: true },
    });
  });

  it('sets a settled status message on statusNotified', () => {
    const before = run(signedIn);
    const s = reduce(before, { type: 'statusNotified', text: 'Copied as plain text' });
    expect(s).toEqual({
      ...before,
      status: { text: 'Copied as plain text', busy: false },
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
      status: { text: 'Signed out', busy: false },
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
      status: { text: 'Loaded 2 mindmaps', busy: false },
      openId: null,
      content: '',
    });
  });

  it('counts a single mindmap', () => {
    const s = run(signedIn, started, { type: 'listLoaded', token: 1, items: [items[0]] });
    expect(s.status.text).toBe('Loaded 1 mindmap');
  });

  it('reports an empty list', () => {
    const s = run(signedIn, started, { type: 'listLoaded', token: 1, items: [] });
    expect(s.status).toEqual({ text: 'No mindmaps yet', busy: false });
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

  it('does not start loading while auth is pending, but loads when signed out', () => {
    expectIgnored(initialState, started);
    const s = run(signedOut, started);
    expect(s).toMatchObject({
      auth: { kind: 'signedOut' },
      list: { kind: 'loading' },
      loadToken: 1,
      status: { text: MSG.loading, busy: true },
    });
  });

  it('accepts listLoaded and listFailed while signed out', () => {
    const ok = run(signedOut, started, loaded);
    expect(ok).toMatchObject({
      auth: { kind: 'signedOut' },
      list: { kind: 'loaded', items: [items[1], items[0]] },
      status: { text: MSG.loaded(2), busy: false },
    });
    const failed = run(signedOut, started, { type: 'listFailed', token: 1 });
    expect(failed).toMatchObject({
      auth: { kind: 'signedOut' },
      list: { kind: 'failed' },
      status: { text: MSG.loadFailed, busy: false },
    });
  });

  it('ignores results carrying an old token', () => {
    const s = run(signedIn, started, started);
    expectIgnored(s, loaded);
    expectIgnored(s, { type: 'listFailed', token: 1 });
    expectIgnored(s, { ...loaded, token: 3 }); // never issued
  });

  it('ignores results arriving while the session is pending', () => {
    const s: AppState = { ...run(signedIn, started), auth: { kind: 'pending' } };
    expectIgnored(s, loaded);
    expectIgnored(s, { type: 'listFailed', token: 1 });
  });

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
      status: { text: 'Opened "Old"', busy: false },
    });
  });

  it('names an empty mindmap Untitled', () => {
    const s = run(
      signedIn,
      started,
      { type: 'listLoaded', token: 1, items: [mk('e', '', 1)] },
      { type: 'mindmapOpened', id: 'e' }
    );
    expect(s.status.text).toBe('Opened "Untitled"');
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
    expect(s.status.text).toBe('Opened "Old"');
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

describe('remembered login email', () => {
  const typed: AppAction = { type: 'loginEmailChanged', email: 'a@b.c' };

  it('survives a failed attempt and reopening the dialog while signed out', () => {
    const s = run(
      signedOut,
      { type: 'loginOpened' },
      typed,
      { type: 'loginSubmitted' },
      { type: 'loginFailed', message: 'x' },
      { type: 'loginClosed' },
      signedOut,
      { type: 'loginOpened' }
    );
    expect(s.loginEmail).toBe('a@b.c');
  });

  it('survives the first answer of the session check', () => {
    expect(run(typed, signedOut).loginEmail).toBe('a@b.c');
  });

  it('is forgotten on sign-out', () => {
    expect(run(signedOut, typed, signedIn, signedOut).loginEmail).toBe('');
  });

  it('is forgotten when a different user appears', () => {
    const s = run(signedOut, typed, signedIn, { type: 'authResolved', email: 'z@b.c' });
    expect(s.loginEmail).toBe('');
  });
});

describe('login dialog', () => {
  const open = run(signedOut, { type: 'loginOpened' });
  const busy = reduce(open, { type: 'loginSubmitted' });
  const failed = reduce(busy, { type: 'loginFailed', message: 'x' });

  it('opens, submits, fails and closes', () => {
    expect(open.login).toEqual({
      open: true,
      mode: 'signIn',
      busy: false,
      error: null,
      notice: null,
    });
    expect(busy.login).toEqual({
      open: true,
      mode: 'signIn',
      busy: true,
      error: null,
      notice: null,
    });
    expect(failed.login).toEqual({
      open: true,
      mode: 'signIn',
      busy: false,
      error: 'x',
      notice: null,
    });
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
    expect(s.login).toEqual({
      open: true,
      mode: 'signIn',
      busy: false,
      error: 'empty',
      notice: null,
    });
  });

  it('replaces an earlier error with a new one', () => {
    const s = reduce(failed, { type: 'loginFailed', message: 'y' });
    expect(s.login.error).toBe('y');
  });

  it('ignores the same failure reported twice', () => {
    expectIgnored(failed, { type: 'loginFailed', message: 'x' });
  });

  it('stops being busy even if the failure repeats the shown message', () => {
    const stillShowing: AppState = {
      ...busy,
      login: { open: true, mode: 'signIn', busy: true, error: 'x', notice: null },
    };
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

describe('creating, saving, and deleting mindmaps', () => {
  it('resets openId and content on mindmapNewCreated', () => {
    const s = run(signedIn, started, loaded, openA, { type: 'mindmapNewCreated' });
    expect(s).toMatchObject({
      openId: null,
      content: '',
      status: { text: MSG.newCreated, busy: false },
    });
  });

  it('tracks saving lifecycle for create and update', () => {
    const createdItem = mk('c', 'Created', 10);
    const s1 = run(signedOut, { type: 'contentChanged', content: 'Created' }, { type: 'saveStarted' });
    expect(s1).toMatchObject({ saving: true, status: { text: MSG.saving, busy: true } });

    const s2 = reduce(s1, { type: 'saveCreated', item: createdItem });
    expect(s2).toMatchObject({
      saving: false,
      openId: 'c',
      list: { kind: 'loaded', items: [createdItem] },
      status: { text: MSG.saved, busy: false },
    });

    const s3 = reduce(s2, { type: 'saveUpdated', id: 'c', content: 'Updated', updated: 20 });
    expect(s3).toMatchObject({
      saving: false,
      list: { kind: 'loaded', items: [{ id: 'c', content: 'Updated', created: 10, updated: 20 }] },
      status: { text: MSG.saved, busy: false },
    });
  });

  it('deduplicates and sorts on saveCreated, and keeps openId if already set', () => {
    const s = run(
      signedIn,
      started,
      loaded,
      openA,
      { type: 'saveCreated', item: mk('b', 'Updated B', 2) },
      { type: 'saveCreated', item: mk('c', 'Newest', 5) }
    );
    expect(s.openId).toBe('a');
    if (s.list.kind === 'loaded') {
      expect(s.list.items.map(i => i.id)).toEqual(['c', 'b', 'a']);
    }
  });

  it('clears saving and sets failure status on saveFailed while preserving content', () => {
    const s = run(signedOut, { type: 'contentChanged', content: 'keep me' }, { type: 'saveStarted' }, { type: 'saveFailed' });
    expect(s).toMatchObject({
      saving: false,
      content: 'keep me',
      status: { text: MSG.saveFailed, busy: false },
    });
  });

  it('manages delete dialog open, close, submit, succeed, and fail', () => {
    // Cannot open when openId is null
    expectIgnored(run(signedIn, started, loaded), { type: 'deleteOpened' });
    // Ignores delete dialog actions while closed
    const withOpenMap = run(signedIn, started, loaded, openA);
    expectIgnored(withOpenMap, { type: 'deleteClosed' });
    expectIgnored(withOpenMap, { type: 'deleteSubmitted' });
    expectIgnored(withOpenMap, { type: 'deleteFailed', message: 'err' });

    const opened = reduce(withOpenMap, { type: 'deleteOpened' });
    expect(opened.deleteDialog).toEqual({ open: true, busy: false, error: null });
    expectIgnored(opened, { type: 'deleteOpened' });

    // Close when not busy
    expect(reduce(opened, { type: 'deleteClosed' }).deleteDialog.open).toBe(false);

    // Submit makes it busy and blocks close
    const submitted = reduce(opened, { type: 'deleteSubmitted' });
    expect(submitted.deleteDialog).toEqual({ open: true, busy: true, error: null });
    expectIgnored(submitted, { type: 'deleteClosed' });

    // Fail sets error and clears busy
    const failed = reduce(submitted, { type: 'deleteFailed', message: 'boom' });
    expect(failed.deleteDialog).toEqual({ open: true, busy: false, error: 'boom' });

    // Succeed removes item, closes dialog, clears openId & content
    const succeeded = reduce(submitted, { type: 'deleteSucceeded', id: 'a', name: 'Old' });
    expect(succeeded).toMatchObject({
      openId: null,
      content: '',
      deleteDialog: { open: false, busy: false, error: null },
      status: { text: MSG.deleted('Old'), busy: false },
    });
    if (succeeded.list.kind === 'loaded') {
      expect(succeeded.list.items.map(i => i.id)).toEqual(['b']);
    }
  });

  it('resets deleteDialog and saving on signOut and on signedOut -> signedIn', () => {
    const s = run(
      signedIn,
      started,
      loaded,
      openA,
      { type: 'saveStarted' },
      { type: 'deleteOpened' },
      signedOut
    );
    expect(s.saving).toBe(false);
    expect(s.deleteDialog).toEqual({ open: false, busy: false, error: null });

    const s2 = run(
      signedOut,
      started,
      loaded,
      openA,
      { type: 'saveStarted' },
      { type: 'deleteOpened' },
      signedIn
    );
    expect(s2.saving).toBe(false);
    expect(s2.deleteDialog).toEqual({ open: false, busy: false, error: null });
  });
});

describe('opening the last mindmap at startup', () => {
  const startup = { lastLoaded: 20, enabled: true };
  const armed = createInitialState(startup);
  const lastItems = [
    { id: 'a', content: 'Alpha', created: 10, updated: 0 },
    { id: 'b', content: 'Beta', created: 20, updated: 0 },
  ];
  const from = (state: AppState, ...actions: AppAction[]): AppState =>
    actions.reduce(reduce, state);
  const boot = from(armed, signedOut, started);
  const arrived: AppAction = { type: 'listLoaded', token: 1, items: lastItems };
  const failed: AppAction = { type: 'listFailed', token: 1 };
  const retried: AppAction = { type: 'listLoaded', token: 2, items: lastItems };
  const type = (content: string): AppAction => ({ type: 'contentChanged', content });

  const expectNothingOpened = (state: AppState) => {
    expect(state.openId).toBeNull();
    expect(state.autoOpens).toBe(0);
    expect(state.startup).toBeNull();
  };

  it('arms only the state created for a startup', () => {
    expect(armed).toEqual({ ...initialState, startup });
    expect(initialState.startup).toBeNull();
    expect(initialState.autoOpens).toBe(0);
  });

  it('opens the last mindmap on the first loaded list', () => {
    const s = from(boot, arrived);
    expect(s).toMatchObject({
      openId: 'b',
      content: 'Beta',
      status: { text: MSG.opened('Beta'), busy: false },
      autoOpens: 1,
      startup: null,
    });
  });

  it('opens nothing when the setting is off', () => {
    const off = createInitialState({ lastLoaded: 20, enabled: false });
    const s = from(off, signedOut, started, arrived);
    expectNothingOpened(s);
    expect(s.status.text).toBe(MSG.loaded(2));
  });

  it('opens nothing when no mindmap matches', () => {
    const unmatched = createInitialState({ lastLoaded: 99, enabled: true });
    const s = from(unmatched, signedOut, started, arrived);
    expectNothingOpened(s);
    expect(s.status.text).toBe(MSG.loaded(2));
  });

  it('keeps the right to open after a failed load', () => {
    const s = from(boot, failed, started, retried);
    expect(s).toMatchObject({ openId: 'b', autoOpens: 1, startup: null });
  });

  it('keeps the text typed before the list arrived', () => {
    const s = from(boot, type('typing'), arrived);
    expectNothingOpened(s);
    expect(s.content).toBe('typing');
  });

  it('stays lost after the typed text is erased again', () => {
    expectNothingOpened(from(boot, type('typing'), type(''), arrived));
  });

  it('is kept by a change to the same text', () => {
    expect(from(boot, type('')).startup).toEqual(startup);
  });

  it('is used up even when the first list is empty', () => {
    const empty: AppAction = { type: 'listLoaded', token: 1, items: [] };
    expectNothingOpened(from(boot, empty, started, retried));
  });

  it('is not used up by a list that is not awaited', () => {
    expect(from(boot, { type: 'listLoaded', token: 9, items: lastItems }).startup).toEqual(startup);
  });

  it('survives the first answer of the session check', () => {
    expect(from(armed, signedOut).startup).toEqual(startup);
    expect(from(armed, signedIn).startup).toEqual(startup);
  });

  it('is lost when the user signs in after a failed load', () => {
    const s = from(boot, failed, signedIn, started, retried);
    expectNothingOpened(s);
    expect(s.list.kind).toBe('loaded');
  });

  it('is not re-armed by signing out and in again', () => {
    const emptyFirst: AppAction = { type: 'listLoaded', token: 1, items: [] };
    const relogged = from(armed, signedIn, started, emptyFirst, signedOut, signedIn, started);
    const s = from(relogged, { type: 'listLoaded', token: relogged.loadToken, items: lastItems });
    expectNothingOpened(s);
    expect(s.list.kind).toBe('loaded');
  });

  it('is lost when a different user appears before any list', () => {
    const s = from(armed, signedIn, { type: 'authResolved', email: 'z@b.c' });
    expect(s.startup).toBeNull();
  });

  it('is lost on new, on the first save and on opening from the history', () => {
    expect(from(boot, { type: 'mindmapNewCreated' }).startup).toBeNull();
    expect(from(boot, { type: 'saveCreated', item: mk('c', 'C', 30) }).startup).toBeNull();
    const listed: AppState = { ...boot, list: { kind: 'loaded', items: lastItems } };
    expect(from(listed, { type: 'mindmapOpened', id: 'a' }).startup).toBeNull();
  });

  it('tells the created time of the open mindmap', () => {
    expect(openMindmapCreated(from(boot, arrived))).toBe(20);
    expect(openMindmapCreated(from(boot, { type: 'saveCreated', item: mk('c', 'C', 30) }))).toBe(30);
  });

  it('tells no created time when it is unknown', () => {
    const opened = from(boot, arrived);
    expect(openMindmapCreated(initialState)).toBeNull();
    expect(openMindmapCreated({ ...opened, openId: 'zzz' })).toBeNull();
    expect(openMindmapCreated({ ...opened, list: { kind: 'loading' } })).toBeNull();
    const zero = from(boot, { type: 'saveCreated', item: mk('z', 'Z', 0) });
    expect(zero.openId).toBe('z');
    expect(openMindmapCreated(zero)).toBeNull();
  });
});

describe('auth dialog modes and notices', () => {
  const opened = run(signedOut, { type: 'loginEmailChanged', email: 'a@b.c' }, { type: 'loginOpened' });

  it('opens in signIn mode with null notice', () => {
    expect(opened.login).toEqual({
      open: true,
      mode: 'signIn',
      busy: false,
      error: null,
      notice: null,
    });
  });

  it('switches modes, clears error and notice, and keeps loginEmail', () => {
    const withNotice = reduce(opened, { type: 'loginNoticeShown', message: 'sent' });
    const toSignUp = reduce(withNotice, { type: 'loginModeChanged', mode: 'signUp' });
    expect(toSignUp.login).toEqual({
      open: true,
      mode: 'signUp',
      busy: false,
      error: null,
      notice: null,
    });
    expect(toSignUp.loginEmail).toBe('a@b.c');

    const withError = reduce(toSignUp, { type: 'loginFailed', message: 'err' });
    const toReset = reduce(withError, { type: 'loginModeChanged', mode: 'reset' });
    expect(toReset.login).toEqual({
      open: true,
      mode: 'reset',
      busy: false,
      error: null,
      notice: null,
    });
    expect(toReset.loginEmail).toBe('a@b.c');
  });

  it('ignores loginModeChanged when closed, busy, or already in that mode', () => {
    expectIgnored(run(signedOut), { type: 'loginModeChanged', mode: 'signUp' });
    expectIgnored(opened, { type: 'loginModeChanged', mode: 'signIn' });
    const busy = reduce(opened, { type: 'loginSubmitted' });
    expectIgnored(busy, { type: 'loginModeChanged', mode: 'signUp' });
  });

  it('shows notice when open and ignores when closed', () => {
    expectIgnored(run(signedOut), { type: 'loginNoticeShown', message: 'sent' });
    const busy = reduce(opened, { type: 'loginSubmitted' });
    const withNotice = reduce(busy, { type: 'loginNoticeShown', message: 'sent' });
    expect(withNotice.login).toEqual({
      open: true,
      mode: 'signIn',
      busy: false,
      error: null,
      notice: 'sent',
    });
  });

  it('clears notice on loginSubmitted and loginFailed', () => {
    const withNotice = reduce(opened, { type: 'loginNoticeShown', message: 'sent' });
    const submitted = reduce(withNotice, { type: 'loginSubmitted' });
    expect(submitted.login.notice).toBeNull();
    const failed = reduce(withNotice, { type: 'loginFailed', message: 'err' });
    expect(failed.login.notice).toBeNull();
  });

  it('resets mode to signIn when reopened after closing from signUp or reset', () => {
    const inReset = reduce(opened, { type: 'loginModeChanged', mode: 'reset' });
    const reopened = reduce(reduce(inReset, { type: 'loginClosed' }), { type: 'loginOpened' });
    expect(reopened.login.mode).toBe('signIn');
    expect(reopened.loginEmail).toBe('a@b.c');
  });
});

describe('calendar dialog', () => {
  it('opens and closes the calendar dialog', () => {
    const opened = reduce(initialState, { type: 'calendarOpened' });
    expect(opened.calendarOpen).toBe(true);
    expectIgnored(opened, { type: 'calendarOpened' });

    const closed = reduce(opened, { type: 'calendarClosed' });
    expect(closed.calendarOpen).toBe(false);
    expectIgnored(closed, { type: 'calendarClosed' });
  });

  it('ignores calendarOpened while login or delete dialog is open', () => {
    const withLogin = run(signedOut, { type: 'loginOpened' });
    expectIgnored(withLogin, { type: 'calendarOpened' });

    const withDelete = run(signedIn, started, loaded, openA, { type: 'deleteOpened' });
    expectIgnored(withDelete, { type: 'calendarOpened' });
  });

  it('closes the calendar when loginOpened, deleteOpened, or authResolved runs', () => {
    const calOnPending = reduce(initialState, { type: 'calendarOpened' });
    expect(reduce(calOnPending, signedOut).calendarOpen).toBe(false);
    expect(reduce(calOnPending, signedIn).calendarOpen).toBe(false);

    const calSignedOut = run(signedOut, { type: 'calendarOpened' });
    expect(reduce(calSignedOut, { type: 'loginOpened' }).calendarOpen).toBe(false);

    const calSignedIn = run(signedIn, started, loaded, openA, { type: 'calendarOpened' });
    expect(reduce(calSignedIn, { type: 'deleteOpened' }).calendarOpen).toBe(false);
    expect(reduce(calSignedIn, signedOut).calendarOpen).toBe(false);
  });
});
