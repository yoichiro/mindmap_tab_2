import type { AuthDialogMode } from './appState';

export type AuthFocusTarget = 'email' | 'password';

/** Picks which field receives focus when a submission fails. */
export function focusTargetAfterError(
  mode: AuthDialogMode,
  wasBusy: boolean,
  busy: boolean,
  error: string | null
): AuthFocusTarget | null {
  if (!wasBusy || busy || error === null) return null;
  return mode === 'reset' ? 'email' : 'password';
}

/** Picks which field receives focus when switching dialog modes. */
export function focusTargetForMode(mode: AuthDialogMode, email: string): AuthFocusTarget {
  if (mode === 'reset' || email.trim() === '') return 'email';
  return 'password';
}

/**
 * Whether the password field should take the focus. The inputs are disabled while a sign-in runs,
 * which drops the focus, so it is given back when the submission ends with an error.
 */
export function shouldFocusPassword(
  wasBusy: boolean,
  busy: boolean,
  error: string | null
): boolean {
  return focusTargetAfterError('signIn', wasBusy, busy, error) === 'password';
}
