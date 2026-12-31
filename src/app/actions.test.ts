import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mindmap } from '../data/mindmap';
import { createAutoSaver, DEFAULT_SAVE_DELAY_MS, loadList, submitDelete, submitLogin } from './actions';
import type { AppAction } from './appState';
import { MSG } from './messages';

const items: Mindmap[] = [{ id: 'a', content: 'x', created: 1, updated: 1 }];
const settle = () => new Promise(resolve => setTimeout(resolve));

describe('loadList', () => {
  const run = (list: () => Promise<Mindmap[]>) => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list,
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    };
    return { dispatch, cancel: loadList(store, 7, dispatch) };
  };

  it('sends the list back with the token of its load', async () => {
    const { dispatch } = run(async () => items);
    await settle();
    expect(dispatch.mock.calls).toEqual([[{ type: 'listLoaded', token: 7, items }]]);
  });

  it('sends a failure back with the token of its load', async () => {
    const { dispatch } = run(() => Promise.reject(new Error('offline')));
    await settle();
    expect(dispatch.mock.calls).toEqual([[{ type: 'listFailed', token: 7 }]]);
  });

  it.each([
    ['list', async () => items],
    ['failure', () => Promise.reject(new Error('offline'))],
  ])('drops a %s that arrives after cancelling', async (_, list) => {
    const { dispatch, cancel } = run(list);
    cancel();
    await settle();
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('submitLogin', () => {
  const run = async (email: string, password: string, signIn = vi.fn(async () => {})) => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    await submitLogin(email, password, signIn, dispatch);
    return { dispatched: dispatch.mock.calls.map(([action]) => action), signIn };
  };

  it.each([
    ['', 'secret'],
    ['a@b.c', ''],
  ])('asks for both fields without signing in: "%s" / "%s"', async (email, password) => {
    const { dispatched, signIn } = await run(email, password);
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.missingCredentials }]);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('signs in and leaves closing the dialog to the auth change', async () => {
    const { dispatched, signIn } = await run('a@b.c', 'secret');
    expect(signIn).toHaveBeenCalledWith('a@b.c', 'secret');
    expect(dispatched).toEqual([{ type: 'loginSubmitted' }]);
  });

  it('shows the message for the error code', async () => {
    const signIn = vi.fn(() => Promise.reject({ code: 'auth/too-many-requests' }));
    const { dispatched } = await run('a@b.c', 'secret', signIn);
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginFailed', message: 'Too many attempts. Please wait a moment and try again.' },
    ]);
  });
});


describe('createAutoSaver', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces saves by delayMs and creates a new mindmap when openId is null', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const created: Mindmap = { id: 'new-1', content: 'Hello', created: 100, updated: 100 };
    const store = {
      list: vi.fn(),
      create: vi.fn(async () => created),
      update: vi.fn(),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, DEFAULT_SAVE_DELAY_MS);
    saver.schedule(null, 'H');
    saver.schedule(null, 'Hello');
    expect(store.create).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(DEFAULT_SAVE_DELAY_MS);
    expect(store.create).toHaveBeenCalledTimes(1);
    expect(store.create).toHaveBeenCalledWith('Hello');
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([
      { type: 'saveStarted' },
      { type: 'saveCreated', item: created },
    ]);
  });

  it('skips saving empty or whitespace-only drafts when openId is null', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() };
    const saver = createAutoSaver(store, dispatch, 100);
    saver.schedule(null, '   \n\t  ');
    await vi.advanceTimersByTimeAsync(100);
    expect(store.create).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('uses resolvedId for follow-up edits that arrive while create is in flight', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    let resolveCreate!: (m: Mindmap) => void;
    const store = {
      list: vi.fn(),
      create: vi.fn(() => new Promise<Mindmap>(r => { resolveCreate = r; })),
      update: vi.fn(async () => ({ updated: 200 })),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, 100);
    saver.schedule(null, 'First');
    await vi.advanceTimersByTimeAsync(100);
    expect(store.create).toHaveBeenCalledWith('First');

    // Edit arrives while create is still in flight
    saver.schedule(null, 'Second');
    resolveCreate({ id: 'id-1', content: 'First', created: 100, updated: 100 });
    await saver.flush();

    expect(store.create).toHaveBeenCalledTimes(1);
    expect(store.update).toHaveBeenCalledWith('id-1', 'Second');
  });

  it('cancels pending timer and drops in-flight completion', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    let resolveUpdate!: (v: { updated: number }) => void;
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(() => new Promise<{ updated: number }>(r => { resolveUpdate = r; })),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, 100);
    saver.schedule('id-1', 'Text');
    await vi.advanceTimersByTimeAsync(100);
    saver.cancel();
    resolveUpdate({ updated: 200 });
    await Promise.resolve();
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([{ type: 'saveStarted' }]);
  });

  it('dispatches saveFailed on store error when not cancelled', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(() => Promise.reject(new Error('network'))),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, 100);
    saver.schedule('id-1', 'Text');
    await vi.advanceTimersByTimeAsync(100);
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([
      { type: 'saveStarted' },
      { type: 'saveFailed' },
    ]);
  });
});

describe('submitDelete', () => {
  it('dispatches deleteSubmitted and deleteSucceeded on success', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(async () => {}),
    };
    await submitDelete(store, 'id-1', 'My Map', dispatch);
    expect(store.remove).toHaveBeenCalledWith('id-1');
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([
      { type: 'deleteSubmitted' },
      { type: 'deleteSucceeded', id: 'id-1', name: 'My Map' },
    ]);
  });

  it('dispatches deleteFailed on error', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(() => Promise.reject(new Error('fail'))),
    };
    await submitDelete(store, 'id-1', 'My Map', dispatch);
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([
      { type: 'deleteSubmitted' },
      { type: 'deleteFailed', message: MSG.deleteFailed },
    ]);
  });
});
