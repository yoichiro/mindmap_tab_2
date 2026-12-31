/** Maps a Firebase Auth error to the message shown in the login dialog. */
export function loginErrorMessage(error: unknown): string {
  switch ((error as { code?: unknown } | null | undefined)?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'メールアドレスかパスワードが違うみたいです';
    case 'auth/too-many-requests':
      return '何度も失敗したため、少し時間をおいてから試してください';
    case 'auth/network-request-failed':
      return '通信できませんでした。接続を確かめて、もう一度試してください';
    default:
      return 'ログインできませんでした。もう一度試してください';
  }
}
