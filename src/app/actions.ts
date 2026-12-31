// The asynchronous steps of the app, with their services passed in so that they run without Firebase.
import type { Dispatch } from 'react';
import type { MindmapStore } from '../data/store';
import type { AppAction } from './appState';
import {
  isUserNotFoundError,
  loginErrorMessage,
  passwordResetErrorMessage,
  signUpErrorMessage,
} from './authErrors';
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

export const MIN_PASSWORD_LENGTH = 6;

/** Validates and submits account creation; authResolved closes the dialog on success. */
export async function submitSignUp(
  email: string,
  password: string,
  confirmPassword: string,
  signUp: (email: string, password: string) => Promise<unknown>,
  dispatch: Dispatch<AppAction>
): Promise<void> {
  const trimmed = email.trim();
  if (!trimmed || !password) {
    dispatch({ type: 'loginFailed', message: MSG.missingCredentials });
    return;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    dispatch({ type: 'loginFailed', message: MSG.passwordTooShort });
    return;
  }
  if (password !== confirmPassword) {
    dispatch({ type: 'loginFailed', message: MSG.passwordsDoNotMatch });
    return;
  }
  dispatch({ type: 'loginSubmitted' });
  try {
    await signUp(trimmed, password);
  } catch (error) {
    dispatch({ type: 'loginFailed', message: signUpErrorMessage(error) });
  }
}

/** Sends a password reset email and shows a neutral confirmation notice. */
export async function submitPasswordReset(
  email: string,
  sendReset: (email: string) => Promise<unknown>,
  dispatch: Dispatch<AppAction>
): Promise<void> {
  const trimmed = email.trim();
  if (!trimmed) {
    dispatch({ type: 'loginFailed', message: MSG.missingEmail });
    return;
  }
  dispatch({ type: 'loginSubmitted' });
  try {
    await sendReset(trimmed);
    dispatch({ type: 'loginNoticeShown', message: MSG.resetEmailSent });
  } catch (error) {
    if (isUserNotFoundError(error)) {
      dispatch({ type: 'loginNoticeShown', message: MSG.resetEmailSent });
      return;
    }
    dispatch({ type: 'loginFailed', message: passwordResetErrorMessage(error) });
  }
}

export const DEFAULT_SAVE_DELAY_MS = 800;

export interface AutoSaver {
  schedule(openId: string | null, content: string): void;
  flush(): Promise<void>;
  cancel(): void;
}

/**
 * Debounces editor saves and serializes in-flight writes so rapid edits during
 * creation update the newly created record instead of creating duplicates.
 */
export function createAutoSaver(
  store: MindmapStore,
  dispatch: Dispatch<AppAction>,
  delayMs = DEFAULT_SAVE_DELAY_MS
): AutoSaver {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let cancelled = false;
  let pending: { openId: string | null; content: string } | null = null;
  let inFlight: Promise<void> | null = null;
  let resolvedId: string | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const runSave = async () => {
    if (cancelled || !pending) return;
    clearTimer();
    const { openId, content } = pending;
    pending = null;
    const targetId = openId ?? resolvedId;

    if (targetId === null && content.trim() === '') return;

    dispatch({ type: 'saveStarted' });
    try {
      if (targetId === null) {
        const item = await store.create(content);
        if (cancelled) return;
        resolvedId = item.id;
        dispatch({ type: 'saveCreated', item });
      } else {
        const { updated } = await store.update(targetId, content);
        if (cancelled) return;
        dispatch({ type: 'saveUpdated', id: targetId, content, updated });
      }
    } catch {
      if (!cancelled) dispatch({ type: 'saveFailed' });
    }
  };

  const kick = () => {
    if (inFlight) return inFlight;
    const loop = async () => {
      while (!cancelled && pending) {
        await runSave();
      }
    };
    inFlight = loop().finally(() => {
      inFlight = null;
      resolvedId = null;
    });
    return inFlight;
  };

  return {
    schedule(openId, content) {
      if (cancelled) return;
      pending = { openId, content };
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        void kick();
      }, delayMs);
    },
    async flush() {
      clearTimer();
      if (cancelled) return;
      await kick();
    },
    cancel() {
      cancelled = true;
      pending = null;
      resolvedId = null;
      clearTimer();
    },
  };
}

/** The creation time of the mindmap that a save action has just created, or null. */
export function announcedCreated(action: AppAction): number | null {
  if (action.type !== 'saveCreated') return null;
  return action.item.created > 0 ? action.item.created : null;
}

/**
 * Records a new mindmap as its save is dispatched. The state alone is not enough: an action that
 * closes the mindmap can be batched into the same render.
 */
export function recordSaves(
  dispatch: Dispatch<AppAction>,
  record: (created: number) => void
): Dispatch<AppAction> {
  return action => {
    const created = announcedCreated(action);
    if (created !== null) record(created);
    dispatch(action);
  };
}

export interface DeleteOptions {
  beforeRemove?: () => Promise<void>;
  isCurrent?: () => boolean;
}

/** Deletes a mindmap and dispatches the resulting state transitions. */
export async function submitDelete(
  store: MindmapStore,
  id: string,
  name: string,
  dispatch: Dispatch<AppAction>,
  options: DeleteOptions = {}
): Promise<void> {
  const { beforeRemove, isCurrent = () => true } = options;
  dispatch({ type: 'deleteSubmitted' });
  try {
    await beforeRemove?.();
    if (!isCurrent()) return;
    await store.remove(id);
    if (!isCurrent()) return;
    dispatch({ type: 'deleteSucceeded', id, name });
  } catch {
    if (!isCurrent()) return;
    dispatch({ type: 'deleteFailed', message: MSG.deleteFailed });
  }
}
