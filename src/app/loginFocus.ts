/**
 * Whether the password field should take the focus. The inputs are disabled while a sign-in runs,
 * which drops the focus, so it is given back when the submission ends with an error.
 */
export function shouldFocusPassword(
  wasBusy: boolean,
  busy: boolean,
  error: string | null
): boolean {
  return wasBusy && !busy && error !== null;
}
