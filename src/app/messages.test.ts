import { describe, expect, it } from 'vitest';
import { MSG } from './messages';

describe('wording', () => {
  it('keeps every user facing string word for word', () => {
    const { loaded: loadedText, opened, deleteConfirm, deleted, ...fixed } = MSG;
    expect(loadedText(1)).toBe('Loaded 1 mindmap');
    expect(loadedText(3)).toBe('Loaded 3 mindmaps');
    expect(opened('Trip')).toBe('Opened "Trip"');
    expect(deleteConfirm('Trip')).toBe('Delete "Trip"? This cannot be undone.');
    expect(deleted('Trip')).toBe('Deleted "Trip"');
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
      editMenu: 'Edit',
      newMindmap: 'New',
      deleteMenu: 'Delete…',
      newCreated: 'Started a new mindmap',
      saving: 'Saving…',
      saved: 'Saved',
      saveFailed: 'Could not save your changes',
      deleteTitle: 'Delete mindmap?',
      deleteCancel: 'Cancel',
      deleteSubmit: 'Delete',
      deleteBusy: 'Deleting…',
      deleteFailed: 'Could not delete this mindmap. Please try again.',
      sessionMenu: 'Session',
      close: 'Close',
      editBold: 'Bold',
      editStrikeThrough: 'Strike Through',
      copyPlainText: 'Copy as Plain Text',
      copyMarkdown: 'Copy as Markdown',
      copyHtml: 'Copy as HTML',
      exportPng: 'Export as PNG',
      exportJpeg: 'Export as JPEG',
      copiedPlainText: 'Copied as plain text',
      copiedMarkdown: 'Copied as Markdown',
      copiedHtml: 'Copied as HTML',
      copyFailed: 'Could not copy to clipboard',
      exportedPng: 'Exported as PNG',
      exportedJpeg: 'Exported as JPEG',
      exportFailed: 'Could not export image',
    });
  });
});
