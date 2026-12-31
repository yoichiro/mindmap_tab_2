function errorCode(error: unknown): unknown {
  return (error as { code?: unknown } | null | undefined)?.code;
}

/** True when Firebase reports that no account exists for the email address. */
export function isUserNotFoundError(error: unknown): boolean {
  return errorCode(error) === 'auth/user-not-found';
}

/** Maps a Firebase Auth error to the message shown in the login dialog. */
export function loginErrorMessage(error: unknown): string {
  switch (errorCode(error)) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return "Hmm, that email or password doesn't look right.";
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Could not connect. Please check your network and try again.';
    default:
      return 'Could not sign in. Please try again.';
  }
}

/** Maps a Firebase Auth error to the message shown in the sign-up dialog. */
export function signUpErrorMessage(error: unknown): string {
  switch (errorCode(error)) {
    case 'auth/email-already-in-use':
      return 'An account with that email already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Could not connect. Please check your network and try again.';
    default:
      return 'Could not create your account. Please try again.';
  }
}

/** Maps a Firebase Auth error to the message shown in the password reset dialog. */
export function passwordResetErrorMessage(error: unknown): string {
  switch (errorCode(error)) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Could not connect. Please check your network and try again.';
    default:
      return 'Could not send the reset email. Please try again.';
  }
}
