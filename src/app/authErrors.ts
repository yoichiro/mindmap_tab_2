/** Maps a Firebase Auth error to the message shown in the login dialog. */
export function loginErrorMessage(error: unknown): string {
  switch ((error as { code?: unknown } | null | undefined)?.code) {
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
