import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mindmap } from '../data/mindmap';
import {
  announcedCreated,
  createAutoSaver,
  DEFAULT_SAVE_DELAY_MS,
  loadList,
  recordSaves,
  submitDelete,
  submitLogin,
  submitPasswordReset,
  submitSignUp,
} from './actions';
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

  it('creates a new mindmap and skips whitespace drafts when openId is null after a prior save', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const first: Mindmap = { id: 'id-1', content: 'First', created: 100, updated: 100 };
    const second: Mindmap = { id: 'id-2', content: 'Second', created: 200, updated: 200 };
    const store = {
      list: vi.fn(),
      create: vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second),
      update: vi.fn(async () => ({ updated: 150 })),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, 100);

    // Prior create and update finish
    saver.schedule(null, 'First');
    await vi.advanceTimersByTimeAsync(100);
    saver.schedule('id-1', 'First edited');
    await vi.advanceTimersByTimeAsync(100);

    // New mindmap with whitespace-only draft should be skipped
    saver.schedule(null, '   \n\t ');
    await vi.advanceTimersByTimeAsync(100);
    expect(store.update).toHaveBeenCalledTimes(1);
    expect(store.create).toHaveBeenCalledTimes(1);

    // New mindmap with content should call create, not update on id-1
    saver.schedule(null, 'Second');
    await vi.advanceTimersByTimeAsync(100);
    expect(store.create).toHaveBeenCalledTimes(2);
    expect(store.create).toHaveBeenLastCalledWith('Second');
    expect(store.update).toHaveBeenCalledTimes(1);
  });

  it('updates an existing mindmap and dispatches saveStarted and saveUpdated', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(async () => ({ updated: 250 })),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, 100);
    saver.schedule('id-1', 'Updated text');
    await vi.advanceTimersByTimeAsync(100);
    expect(store.update).toHaveBeenCalledWith('id-1', 'Updated text');
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([
      { type: 'saveStarted' },
      { type: 'saveUpdated', id: 'id-1', content: 'Updated text', updated: 250 },
    ]);
  });

  it('flush() immediately executes a pending debounced save before delayMs elapses', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(async () => ({ updated: 300 })),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, 800);
    saver.schedule('id-1', 'Flushed');
    expect(store.update).not.toHaveBeenCalled();
    await saver.flush();
    expect(store.update).toHaveBeenCalledWith('id-1', 'Flushed');
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([
      { type: 'saveStarted' },
      { type: 'saveUpdated', id: 'id-1', content: 'Flushed', updated: 300 },
    ]);
  });

  it('cancel() prevents a pending debounced save from firing when delayMs elapses', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(async () => ({ updated: 300 })),
      remove: vi.fn(),
    };
    const saver = createAutoSaver(store, dispatch, 100);
    saver.schedule('id-1', 'Cancelled');
    saver.cancel();
    await vi.advanceTimersByTimeAsync(100);
    expect(store.update).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('announcedCreated', () => {
  const saveCreated = (created: number): AppAction => ({
    type: 'saveCreated',
    item: { id: 'n', content: 'x', created, updated: created },
  });

  it.each([
    ['a newly saved mindmap', saveCreated(42), 42],
    ['an unknown creation time', saveCreated(0), null],
    ['a negative creation time', saveCreated(-1), null],
    ['any other action', { type: 'mindmapNewCreated' } as AppAction, null],
  ])('reads %s', (_, action, expected) => {
    expect(announcedCreated(action)).toBe(expected);
  });
});

describe('recordSaves', () => {
  // React batches both actions into one render, so the state never shows the new mindmap as open.
  it('records a new mindmap flushed right before New', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const record = vi.fn<(created: number) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(async (content: string) => ({ id: 'n', content, created: 42, updated: 42 })),
      update: vi.fn(),
      remove: vi.fn(),
    };
    const recording = recordSaves(dispatch, record);
    const saver = createAutoSaver(store, recording);

    saver.schedule(null, 'Second map');
    await saver.flush();
    recording({ type: 'mindmapNewCreated' });

    expect(record.mock.calls).toEqual([[42]]);
    expect(dispatch.mock.calls.map(([action]) => action.type)).toEqual([
      'saveStarted',
      'saveCreated',
      'mindmapNewCreated',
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

  it('dispatches deleteSubmitted before awaiting beforeRemove and skips remove if cancelled', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(async () => {}),
    };
    let current = true;
    await submitDelete(store, 'id-1', 'My Map', dispatch, {
      beforeRemove: async () => {
        expect(dispatch).toHaveBeenCalledWith({ type: 'deleteSubmitted' });
        expect(store.remove).not.toHaveBeenCalled();
        current = false;
      },
      isCurrent: () => current,
    });
    expect(store.remove).not.toHaveBeenCalled();
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([{ type: 'deleteSubmitted' }]);
  });

  it('skips deleteSucceeded if isCurrent becomes false while store.remove is in flight', async () => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    let current = true;
    const store = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(async () => {
        current = false;
      }),
    };
    await submitDelete(store, 'id-1', 'My Map', dispatch, {
      isCurrent: () => current,
    });
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([{ type: 'deleteSubmitted' }]);
  });
});

describe('submitSignUp', () => {
  const run = async (
    email: string,
    password: string,
    confirm: string,
    signUp = vi.fn(async () => {})
  ) => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    await submitSignUp(email, password, confirm, signUp, dispatch);
    return { dispatched: dispatch.mock.calls.map(([action]) => action), signUp };
  };

  it.each([
    ['', 'secret', 'secret'],
    ['   ', 'secret', 'secret'],
    ['a@b.c', '', ''],
  ])('asks for credentials without signing up: "%s" / "%s"', async (email, password, confirm) => {
    const { dispatched, signUp } = await run(email, password, confirm);
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.missingCredentials }]);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('rejects passwords shorter than MIN_PASSWORD_LENGTH', async () => {
    const { dispatched, signUp } = await run('a@b.c', '12345', '12345');
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.passwordTooShort }]);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('rejects mismatched password confirmation', async () => {
    const { dispatched, signUp } = await run('a@b.c', 'secret', 'other1');
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.passwordsDoNotMatch }]);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('trims email, submits, and leaves closing to authResolved', async () => {
    const { dispatched, signUp } = await run('  a@b.c  ', 'secret', 'secret');
    expect(signUp).toHaveBeenCalledWith('a@b.c', 'secret');
    expect(dispatched).toEqual([{ type: 'loginSubmitted' }]);
  });

  it('maps Firebase sign-up errors', async () => {
    const signUp = vi.fn(() => Promise.reject({ code: 'auth/email-already-in-use' }));
    const { dispatched } = await run('a@b.c', 'secret', 'secret', signUp);
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginFailed', message: 'An account with that email already exists.' },
    ]);
  });
});

describe('submitPasswordReset', () => {
  const run = async (email: string, sendReset = vi.fn(async () => {})) => {
    const dispatch = vi.fn<(action: AppAction) => void>();
    await submitPasswordReset(email, sendReset, dispatch);
    return { dispatched: dispatch.mock.calls.map(([action]) => action), sendReset };
  };

  it.each(['', '   '])('asks for an email address for "%s"', async email => {
    const { dispatched, sendReset } = await run(email);
    expect(dispatched).toEqual([{ type: 'loginFailed', message: MSG.missingEmail }]);
    expect(sendReset).not.toHaveBeenCalled();
  });

  it('trims email and dispatches the neutral notice on success', async () => {
    const { dispatched, sendReset } = await run('  a@b.c  ');
    expect(sendReset).toHaveBeenCalledWith('a@b.c');
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginNoticeShown', message: MSG.resetEmailSent },
    ]);
  });

  it('dispatches the same neutral notice for auth/user-not-found', async () => {
    const sendReset = vi.fn(() => Promise.reject({ code: 'auth/user-not-found' }));
    const { dispatched } = await run('nobody@b.c', sendReset);
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginNoticeShown', message: MSG.resetEmailSent },
    ]);
  });

  it('maps other Firebase reset errors to loginFailed', async () => {
    const sendReset = vi.fn(() => Promise.reject({ code: 'auth/network-request-failed' }));
    const { dispatched } = await run('a@b.c', sendReset);
    expect(dispatched).toEqual([
      { type: 'loginSubmitted' },
      { type: 'loginFailed', message: 'Could not connect. Please check your network and try again.' },
    ]);
  });
});
