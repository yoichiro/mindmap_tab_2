import { describe, expect, it } from 'vitest';
import { MSG } from './messages';

describe('wording', () => {
  it('keeps every user facing string word for word', () => {
    const { loaded: loadedText, opened, ...fixed } = MSG;
    expect(loadedText(1)).toBe('Loaded 1 mindmap');
    expect(loadedText(3)).toBe('Loaded 3 mindmaps');
    expect(opened('Trip')).toBe('Opened "Trip"');
    expect(fixed).toEqual({
      preparing: 'Getting things ready',
      signedOut: 'Sign in to open your saved mindmaps',
      loading: 'Loading your mindmaps',
      none: 'No mindmaps yet',
      loadFailed: 'Could not load your mindmaps',
      loggedOut: 'Signed out',
      historyLoading: 'Loading…',
      historyFailed: 'Could not load',
      bannerFailed: 'Something went wrong while loading. Please check your connection.',
      retry: 'Try again',
      sessionChecking: 'Checking…',
      sessionSignedOut: 'Not signed in',
      login: 'Sign in…',
      logout: 'Sign out',
      loginTitle: 'Sign in',
      loginLead: 'Open your saved mindmaps anytime.',
      email: 'Email',
      password: 'Password',
      loginSubmit: 'Sign in',
      loginBusy: 'Signing in…',
      missingCredentials: 'Please enter both your email and password.',
      editorPlaceholder: 'Start typing here…',
      mapHint: 'Type on the left and your mindmap will appear right here',
      editorLabel: 'Mindmap text',
      appName: 'Mindmap Tab',
      historyMenu: 'History',
      sessionMenu: 'Session',
      close: 'Close',
    });
  });
});
