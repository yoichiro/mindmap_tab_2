import { describe, expect, it, vi } from 'vitest';
import type { Mindmap } from '../data/mindmap';
import { loadList, submitLogin } from './actions';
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
