// The asynchronous steps of the app, with their services passed in so that they run without Firebase.
import type { Dispatch } from 'react';
import type { MindmapStore } from '../data/store';
import type { AppAction } from './appState';
import { loginErrorMessage } from './authErrors';
import { MSG } from './messages';

/** Reads the list for the load identified by the token. Returns a function that drops the result. */
export function loadList(
  store: MindmapStore,
  token: number,
  dispatch: Dispatch<AppAction>
): () => void {
  let current = true;
  store.list().then(
    items => {
      if (current) dispatch({ type: 'listLoaded', token, items });
    },
    () => {
      if (current) dispatch({ type: 'listFailed', token });
    }
  );
  return () => {
    current = false;
  };
}

/** Success needs no action: the authentication change closes the dialog. */
export async function submitLogin(
  email: string,
  password: string,
  signIn: (email: string, password: string) => Promise<unknown>,
  dispatch: Dispatch<AppAction>
): Promise<void> {
  if (!email || !password) {
    dispatch({ type: 'loginFailed', message: MSG.missingCredentials });
    return;
  }
  dispatch({ type: 'loginSubmitted' });
  try {
    await signIn(email, password);
  } catch (error) {
    dispatch({ type: 'loginFailed', message: loginErrorMessage(error) });
  }
}
