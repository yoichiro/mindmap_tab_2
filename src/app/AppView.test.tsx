import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CalendarDate } from '../calendar/calendar';
import type { Mindmap } from '../data/mindmap';
import type { MindmapViewHandle, MindmapViewProps } from '../mindmap/MindmapView';
import { DEFAULT_LAYOUT, type Layout } from '../layout/layout';
import { DEFAULT_SETTINGS, type Settings } from '../settings/settings';
import { AppAction, AppState, initialState, reduce } from './appState';
import { AppView } from './AppView';
import styles from './AppView.module.css';
import { formatDateTime } from './formatDate';
import { MSG } from './messages';

// Records the props AppView hands to the map, which still renders as usual.
const mindmapViewProps = vi.hoisted(() => vi.fn<(props: MindmapViewProps) => void>());
vi.mock('../mindmap/MindmapView', async importOriginal => {
  const { createElement, forwardRef } = await import('react');
  const actual = await importOriginal<typeof import('../mindmap/MindmapView')>();
  return {
    MindmapView: forwardRef<MindmapViewHandle, MindmapViewProps>((props, ref) => {
      mindmapViewProps(props);
      return createElement(actual.MindmapView, { ...props, ref });
    }),
  };
});

const noop = () => {};
const view = (
  appState: AppState,
  settings: Settings = DEFAULT_SETTINGS,
  layout: Layout = DEFAULT_LAYOUT,
  calendarToday?: CalendarDate
) =>
  renderToStaticMarkup(
    <AppView
      state={appState}
      settings={settings}
      layout={layout}
      onSettingChange={noop}
      onLayoutChange={noop}
      measure={text => text.length * 10}
      onContentChange={noop}
      onOpenMindmap={noop}
      onRetry={noop}
      onLoginRequest={noop}
      onLoginClose={noop}
      onLoginEmailChange={noop}
      onLoginModeChange={noop}
      onLoginSubmit={noop}
      onSignUpSubmit={noop}
      onPasswordResetSubmit={noop}
      onLogout={noop}
      onNewMindmap={noop}
      onDeleteRequest={noop}
      onDeleteClose={noop}
      onDeleteConfirm={noop}
      onCalendarOpen={noop}
      onCalendarClose={noop}
      calendarToday={calendarToday}
      onNotify={noop}
    />
  );
const state = (...actions: AppAction[]) => actions.reduce(reduce, initialState);

const mk = (id: string, content: string, created: number): Mindmap => ({
  id,
  content,
  created,
  updated: created,
});
const items = [mk('a', 'Old\n\tx', new Date(2026, 0, 2, 3, 4).getTime()), mk('b', 'New', 0)];
const signedIn: AppAction = { type: 'authResolved', email: 'a@b.c' };
const signedOut: AppAction = { type: 'authResolved', email: null };
const started: AppAction = { type: 'listLoadStarted' };
const loaded: AppAction = { type: 'listLoaded', token: 1, items };
const open: AppAction = { type: 'loginOpened' };
const submitted: AppAction = { type: 'loginSubmitted' };

/** The markup of one of the five menus. */
const menu = (out: string, index: 0 | 1 | 2 | 3 | 4) =>
  out.split('role="menu"')[index + 1].split('</header>')[0];
const history = (out: string) => menu(out, 0).split(/<button[^>]*aria-haspopup/)[0];
const editMenu = (out: string) => menu(out, 1).split(/<button[^>]*aria-haspopup/)[0];
const layoutMenu = (out: string) => menu(out, 2).split(/<button[^>]*aria-haspopup/)[0];
const settingsMenu = (out: string) => menu(out, 3).split(/<button[^>]*aria-haspopup/)[0];
const session = (out: string) => menu(out, 4);
const dialogs = (out: string) => out.match(/<dialog[\s\S]*?<\/dialog>/g) ?? [];
const loginDialog = (out: string) => dialogs(out)[0]!;
const deleteDialog = (out: string) => dialogs(out)[1]!;
const footer = (out: string) => /<footer[\s\S]*<\/footer>/.exec(out)![0];
const buttons = (out: string) => out.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];

it('always shows the frame: title, the menus and the status line', () => {
  const out = view(initialState);
  expect(out).toContain('Mindmap Tab');
  expect(out).toContain('History');
  expect(out).toContain('Edit');
  expect(out).toContain('Session');
  expect(out).toContain('Getting things ready');
  expect(out).toContain('Checking…');
});

it('signed out: offers login and an empty history', () => {
  const out = view(state(signedOut));
  expect(out).toContain('Not signed in');
  expect(out).toContain('Sign in…');
  expect(out).not.toContain('Sign out');
  expect(out).toContain('No mindmaps yet');
  expect(out).toContain('Start typing here…');
});

it('signed in: shows the address and logout', () => {
  const out = view(state(signedIn));
  expect(out).toContain('a@b.c');
  expect(out).toContain('Sign out');
  expect(out).not.toContain('Sign in…');
});

it('history while loading and after a failure', () => {
  expect(view(state(signedIn, started))).toContain('Loading…');
  const failed = view(state(signedIn, started, { type: 'listFailed', token: 1 }));
  expect(failed).toContain('Could not load');
  expect(failed).toContain('Something went wrong while loading. Please check your connection.');
  expect(failed).toContain('Try again');
});

it('lists mindmaps by name with their created time and marks the open one', () => {
  const out = view(state(signedIn, started, loaded, { type: 'mindmapOpened', id: 'a' }));
  expect(out).toContain('Old');
  expect(out).toContain(formatDateTime(items[0].created));
  expect(out).toMatch(/aria-checked="true"[^>]*>[\s\S]*?Old/);
  expect(out).not.toContain('Something went wrong while loading');
  expect(out).toContain('<title>Old</title>');
});

it('login dialog shows the error and the busy label', () => {
  const failed = view(
    state(signedOut, open, {
      type: 'loginFailed',
      message: "Hmm, that email or password doesn't look right.",
    })
  );
  expect(loginDialog(failed)).toContain('Open your saved mindmaps anytime.');
  expect(failed).toContain('Hmm, that email or password doesn&#x27;t look right.');
  // React writes the attribute as autoComplete; HTML attribute names ignore case.
  expect(failed.toLowerCase()).toContain('autocomplete="username"');
  expect(failed.toLowerCase()).toContain('autocomplete="current-password"');
  expect(view(state(signedOut, open, submitted))).toContain('Signing in…');
});

describe('history menu', () => {
  const rows = (appState: AppState) =>
    history(view(appState))
      .split(/<hr[^>]*\/>/)
      .pop()!;

  it.each([
    ['before sign-in is known', state(), 'No mindmaps yet'],
    ['signed out', state(signedOut), 'No mindmaps yet'],
    ['while loading', state(signedIn, started), 'Loading…'],
    [
      'after a failure',
      state(signedIn, started, { type: 'listFailed', token: 1 }),
      'Could not load',
    ],
    ['with no mindmaps', state(signedIn, started, { ...loaded, items: [] }), 'No mindmaps yet'],
  ])('shows one unselectable line %s', (_, appState, text) => {
    const out = rows(appState);
    expect(out).toContain(`>${text}</div>`);
    expect(out).not.toContain('<button');
  });

  it('shows one row per mindmap and no placeholder line', () => {
    const out = rows(state(signedIn, started, loaded));
    expect(buttons(out)).toHaveLength(2);
    expect(out).not.toContain('role="presentation"');
    expect(out).not.toContain('aria-checked="true"');
    expect(out).toContain('aria-label="Search history"');
  });

  it('hides the search input when there are no mindmaps to search', () => {
    expect(history(view(state(signedIn, started, { ...loaded, items: [] })))).not.toContain(
      'aria-label="Search history"'
    );
    expect(history(view(state(signedIn, started)))).not.toContain('aria-label="Search history"');
    expect(history(view(state(signedIn, started, { type: 'listFailed', token: 1 })))).not.toContain(
      'aria-label="Search history"'
    );
  });

  it('lists a single mindmap', () => {
    const out = rows(state(signedIn, started, { ...loaded, items: [mk('c', 'Only', 5)] }));
    expect(buttons(out)).toHaveLength(1);
    expect(out).toContain('Only');
  });

  it('marks only the open mindmap', () => {
    const [opened, other] = buttons(
      rows(state(signedIn, started, loaded, { type: 'mindmapOpened', id: 'a' }))
    );
    expect(opened).toContain('Old');
    expect(opened).toContain('aria-checked="true"');
    expect(other).toContain('aria-checked="false"');
  });

  it('leaves out an unknown creation time', () => {
    const [known, unknown] = buttons(
      rows(
        state(signedIn, started, { ...loaded, items: [mk('c', 'Known', 5), mk('d', 'Unknown', 0)] })
      )
    );
    expect(known).toContain('<small>');
    expect(unknown).not.toContain('<small');
    expect(unknown).not.toContain('1970');
  });
});

describe('session menu', () => {
  it('offers nothing while the session is being checked', () => {
    const out = session(view(initialState));
    expect(out).toContain('>Checking…</div>');
    expect(out).not.toContain('<button');
  });

  it('offers only login when signed out', () => {
    const out = session(view(state(signedOut)));
    expect(out).toContain('>Not signed in</div>');
    expect(buttons(out)).toHaveLength(1);
    expect(buttons(out)[0]).toContain('Sign in…');
    expect(out).not.toContain('Checking…');
  });

  it('offers only logout under the address when signed in', () => {
    const out = session(view(state(signedIn)));
    expect(out).toContain('>a@b.c</div>');
    expect(buttons(out)).toHaveLength(1);
    expect(buttons(out)[0]).toContain('Sign out');
  });
});

it('opens the session menu towards the inside of the window', () => {
  const aligns = view(initialState).match(/data-align="[a-z]+"/g);
  expect(aligns).toEqual([
    'data-align="start"',
    'data-align="start"',
    'data-align="start"',
    'data-align="start"',
    'data-align="end"',
  ]);
});

describe('failure banner', () => {
  const failed: AppAction = { type: 'listFailed', token: 1 };
  it.each([
    ['idle', state(signedIn)],
    ['loading', state(signedIn, started)],
    ['loaded', state(signedIn, started, loaded)],
    ['retrying', state(signedIn, started, failed, started)],
    ['signed out after a failure', state(signedIn, started, failed, signedOut)],
  ])('is absent when %s', (_, appState) => {
    const out = view(appState);
    expect(out).not.toContain('role="alert"');
    expect(out).not.toContain('Try again');
  });

  it('keeps the editor and the map usable', () => {
    const out = view(state(signedIn, started, failed));
    expect(out).toContain('role="alert"');
    expect(out).toContain('<textarea');
    expect(out).toContain('Type on the left');
  });
});

describe('body', () => {
  it('names the editor and shows the text and its map', () => {
    const out = view(state({ type: 'contentChanged', content: 'Trip\n\thotel' }));
    expect(out).toContain('aria-label="Mindmap text"');
    expect(out).toMatch(/<textarea[^>]*>Trip\n\thotel<\/textarea>/);
    expect(out).toContain('<title>Trip</title>');
  });
});

describe('status line', () => {
  it('shows bouncing dots while busy', () => {
    const out = footer(view(initialState));
    expect(out).toContain('role="status"');
    expect(out).toContain('data-size="small"');
  });

  it('shows only the message once settled', () => {
    const out = footer(view(state(signedOut)));
    expect(out).not.toContain('data-face');
    expect(out).not.toContain('data-size');
    expect(out).toContain('Sign in to open your saved mindmaps');
  });

  it('draws no face anywhere', () => {
    expect(view(state(signedOut))).not.toContain('data-face');
  });
});

describe('login dialog', () => {
  const failed: AppAction = { type: 'loginFailed', message: 'x' };

  it('holds no form while closed', () => {
    const out = view(state(signedOut));
    expect(out).not.toContain('<form');
    expect(out).not.toContain('type="password"');
  });

  it('has a named close button, the lead and an idle submit button', () => {
    const out = loginDialog(view(state(signedOut, open)));
    const [close, submit] = buttons(out);
    expect(out).not.toContain('data-face');
    expect(out).toContain('>Sign in</h2>');
    expect(close).toContain('aria-label="Close"');
    expect(close).toContain('type="button"');
    expect(submit).toContain('type="submit"');
    expect(submit).toMatch(/class="[^"]*primary[^"]*block/);
    expect(submit).toContain('>Sign in</button>');
    expect(out).toContain('type="email"');
    expect(out).toContain('type="password"');
    expect(out).not.toContain('disabled');
    expect(out).not.toContain('role="alert"');
  });

  it('asks the dialog to start in the email field', () => {
    const marked = loginDialog(view(state(signedOut, open))).match(/<[^>]*data-autofocus[^>]*>/g);
    expect(marked).toHaveLength(1);
    expect(marked![0]).toContain('type="email"');
  });

  it('fills the email field with the remembered address', () => {
    const typed: AppAction = { type: 'loginEmailChanged', email: 'me@b.c' };
    expect(loginDialog(view(state(signedOut, typed, open)))).toContain('value="me@b.c"');
  });

  it('leaves validation to the app', () => {
    expect(view(state(signedOut, open))).toMatch(/<form[^>]*noValidate=""/i);
  });

  it('shows an error only when there is one', () => {
    expect(loginDialog(view(state(signedOut, open, failed)))).toContain('role="alert"');
  });

  it('locks every control and cannot be dismissed while busy', () => {
    const out = loginDialog(view(state(signedOut, open, submitted)));
    expect(out.match(/<(input|button)[^>]*disabled=""/g)).toHaveLength(6);
    expect(out).toContain('closedby="none"');
  });

  it('can be dismissed while idle', () => {
    expect(loginDialog(view(state(signedOut, open)))).toContain('closedby="any"');
  });
});

describe('new and edit menus', () => {
  it('shows New in History only after auth is resolved', () => {
    expect(history(view(initialState))).not.toContain('>New<');
    expect(history(view(state(signedOut)))).toContain('>New<');
    expect(history(view(state(signedIn)))).toContain('>New<');
  });

  it('disables Delete… when no mindmap is open or when delete is busy', () => {
    const deleteButton = (out: string) => buttons(editMenu(out)).find(b => b.includes('Delete…'))!;

    const closedDisabled = deleteButton(view(state(signedOut)));
    expect(closedDisabled).toContain('disabled=""');

    const opened = state(signedIn, started, loaded, { type: 'mindmapOpened', id: 'a' });
    expect(deleteButton(view(opened))).not.toContain('disabled=""');

    const busyState = reduce(reduce(opened, { type: 'deleteOpened' }), { type: 'deleteSubmitted' });
    expect(deleteButton(view(busyState))).toContain('disabled=""');
  });

  it('orders the Edit menu items and separators', () => {
    const out = editMenu(view(state(signedOut)));
    const entries = out.match(/<hr|<button[^>]*>[^<]*/g)!.map(tag => tag.replace(/^<[^>]*>/, ''));
    expect(entries).toEqual([
      'Bold',
      'Strike Through',
      '<hr',
      'Copy as Plain Text',
      'Copy as Markdown',
      'Copy as HTML',
      '<hr',
      'Export as PNG',
      'Export as JPEG',
      '<hr',
      'Delete…',
    ]);
  });

  it('disables formatting, copy, and export items when content is empty', () => {
    const out = editMenu(view(state(signedOut)));
    const itemButtons = buttons(out);
    for (const label of [
      'Bold',
      'Strike Through',
      'Copy as Plain Text',
      'Copy as Markdown',
      'Copy as HTML',
      'Export as PNG',
      'Export as JPEG',
    ]) {
      const btn = itemButtons.find(b => b.includes(`>${label}<`))!;
      expect(btn).toContain('disabled=""');
    }
  });

  it('enables copy and export items for a valid mindmap while formatting stays disabled without selection', () => {
    const out = editMenu(
      view(state(signedOut, { type: 'contentChanged', content: 'Root\n\tChild' }))
    );
    const itemButtons = buttons(out);
    for (const label of ['Bold', 'Strike Through']) {
      expect(itemButtons.find(b => b.includes(`>${label}<`))!).toContain('disabled=""');
    }
    for (const label of [
      'Copy as Plain Text',
      'Copy as Markdown',
      'Copy as HTML',
      'Export as PNG',
      'Export as JPEG',
    ]) {
      expect(itemButtons.find(b => b.includes(`>${label}<`))!).not.toContain('disabled=""');
    }
  });

  it('enables only Copy as Plain Text for unparseable non-empty content', () => {
    const out = editMenu(view(state(signedOut, { type: 'contentChanged', content: '\tindented' })));
    const itemButtons = buttons(out);
    expect(itemButtons.find(b => b.includes('>Copy as Plain Text<'))!).not.toContain('disabled=""');
    for (const label of ['Copy as Markdown', 'Copy as HTML', 'Export as PNG', 'Export as JPEG']) {
      expect(itemButtons.find(b => b.includes(`>${label}<`))!).toContain('disabled=""');
    }
  });
});

describe('delete dialog', () => {
  const opened = state(signedIn, started, loaded, { type: 'mindmapOpened', id: 'a' });
  const delOpen = reduce(opened, { type: 'deleteOpened' });

  it('renders title, body, Cancel and Delete buttons', () => {
    const out = deleteDialog(view(delOpen));
    expect(out).toContain('Delete mindmap?');
    expect(out).toContain('Delete &quot;Old&quot;? This cannot be undone.');
    expect(out).toContain('>Cancel</button>');
    expect(out).toContain('>Delete</button>');
    expect(out).toContain('closedby="any"');
    expect(out).not.toContain('role="alert"');
  });

  it('shows an error banner when delete fails', () => {
    const failed = reduce(delOpen, { type: 'deleteFailed', message: 'Could not delete.' });
    const out = deleteDialog(view(failed));
    expect(out).toContain('role="alert"');
    expect(out).toContain('Could not delete.');
  });

  it('shows Deleting…, disables buttons, and is non-dismissible when busy', () => {
    const busy = reduce(delOpen, { type: 'deleteSubmitted' });
    const out = deleteDialog(view(busy));
    expect(out).toContain('>Deleting…</button>');
    expect(out).toContain('closedby="none"');
    expect(out.match(/<button[^>]*disabled=""/g)).toHaveLength(2);
  });
});

describe('mindmap node click', () => {
  it('passes onNodeClick to MindmapView', () => {
    mindmapViewProps.mockClear();
    view(state(signedOut, { type: 'contentChanged', content: 'Root\n\tChild' }));
    expect(mindmapViewProps).toHaveBeenCalled();
    expect(typeof mindmapViewProps.mock.calls[0][0].onNodeClick).toBe('function');
  });
});

describe('settings menu', () => {
  const checked = (appState: AppState, settings?: Settings) =>
    buttons(settingsMenu(view(appState, settings)))
      .filter(button => button.includes('aria-checked="true"'))
      .map(button => button.replace(/<[^>]*>/g, ''));

  it('sits between the Layout and Session menus', () => {
    const labels = view(initialState)
      .match(/<button[^>]*aria-haspopup="menu"[^>]*>[^<]*/g)!
      .map(tag => tag.replace(/^<[^>]*>/, ''));
    expect(labels).toEqual(['History', 'Edit', 'Layout', 'Settings', 'Session']);
  });

  it('orders the headings, items and separators', () => {
    const out = settingsMenu(view(state(signedOut)));
    const entries = out
      .match(/<hr|<div role="presentation"[^>]*>[^<]*|<button[^>]*>[^<]*/g)!
      .map(tag => (tag.startsWith('<div') ? '# ' : '') + tag.replace(/^<[^>]*>/, ''));
    expect(entries).toEqual([
      '# Font Size',
      '10',
      '12',
      '14',
      '16',
      '18',
      '24',
      '36',
      '<hr',
      '# Wing Mode',
      'Both',
      'Left Only',
      'Right Only',
      '<hr',
      '# Line Color',
      'On',
      'Off',
      '<hr',
      '# Strike Through Text',
      'Show',
      'Hide',
      '<hr',
      '# Open Last Mindmap at Startup',
      'On',
      'Off',
    ]);
  });

  it.each([
    ['before sign-in is known', initialState],
    ['signed out', state(signedOut)],
  ])('offers only enabled radio items %s', (_, appState) => {
    const items = buttons(settingsMenu(view(appState)));
    expect(items).toHaveLength(16);
    for (const item of items) {
      expect(item).toContain('role="menuitemradio"');
      expect(item).not.toContain('disabled');
    }
  });

  it('marks the default values', () => {
    expect(checked(initialState)).toEqual(['14', 'Both', 'Off', 'Show', 'Off']);
  });

  it('moves the marks with the settings', () => {
    const changed: Settings = {
      fontSize: 36,
      wingMode: 'right',
      lineColorMode: true,
      filterStrikeThrough: true,
      showLastMindmap: true,
    };
    expect(checked(initialState, changed)).toEqual(['36', 'Right Only', 'On', 'Hide', 'On']);
  });
});

describe('layout menu and status bar controls', () => {
  const checkedLayout = (layout: Layout) =>
    buttons(layoutMenu(view(initialState, DEFAULT_SETTINGS, layout)))
      .filter(button => button.includes('aria-checked="true"'))
      .map(button => button.replace(/<[^>]*>/g, ''));

  const layoutGroup = (out: string) =>
    /<div[^>]*role="group"[^>]*aria-label="Layout"[^>]*>[\s\S]*?<\/div>/.exec(footer(out))?.[0] ??
    '';

  const pressedButtons = (layout: Layout) =>
    buttons(layoutGroup(view(initialState, DEFAULT_SETTINGS, layout)))
      .filter(button => button.includes('aria-pressed="true"'))
      .map(button => /aria-label="([^"]+)"/.exec(button)?.[1]);

  it('orders the four enabled radio items in the Layout menu', () => {
    const out = layoutMenu(view(state(signedOut)));
    const items = buttons(out).filter(item => item.includes('role="menuitemradio"'));
    expect(items).toHaveLength(4);
    for (const item of items) {
      expect(item).toContain('role="menuitemradio"');
      expect(item).not.toContain('disabled');
    }
    expect(items.map(item => item.replace(/<[^>]*>/g, ''))).toEqual([
      'Focus on MindMap',
      'Focus on Text',
      'MindMap only',
      'Text only',
    ]);
  });

  it('checks the matching preset and clears marks on a custom ratio', () => {
    expect(checkedLayout({ kind: 'split', ratio: 1 / 3 })).toEqual(['Focus on MindMap']);
    expect(checkedLayout({ kind: 'split', ratio: 2 / 3 })).toEqual(['Focus on Text']);
    expect(checkedLayout({ kind: 'mindmapOnly' })).toEqual(['MindMap only']);
    expect(checkedLayout({ kind: 'textOnly' })).toEqual(['Text only']);
    expect(checkedLayout({ kind: 'split', ratio: 0.5 })).toEqual([]);
  });

  it('keeps role="status" on the status text without the layout buttons', () => {
    const out = footer(view(initialState));
    const statusRegion = out.split('<div')[0] ?? '';
    expect(statusRegion).toContain('role="status"');
    expect(statusRegion).toContain('Getting things ready');
    expect(statusRegion).not.toContain('aria-pressed');
    expect(out).not.toMatch(/<footer[^>]*role="status"/);

    const group = layoutGroup(out);
    expect(buttons(group)).toHaveLength(4);
    expect(pressedButtons({ kind: 'split', ratio: 1 / 3 })).toEqual(['Focus on MindMap']);
    expect(pressedButtons({ kind: 'split', ratio: 2 / 3 })).toEqual(['Focus on Text']);
    expect(pressedButtons({ kind: 'mindmapOnly' })).toEqual(['MindMap only']);
    expect(pressedButtons({ kind: 'textOnly' })).toEqual(['Text only']);
    expect(pressedButtons({ kind: 'split', ratio: 0.5 })).toEqual([]);
  });

  it('renders a draggable separator only in split mode and hides inactive panes with CSS', () => {
    const splitOut = view(initialState, DEFAULT_SETTINGS, { kind: 'split', ratio: 0.4 });
    expect(splitOut).toContain('role="separator"');
    expect(splitOut).toContain('aria-orientation="vertical"');
    expect(splitOut).toContain('aria-label="Resize editor and mindmap panes"');
    expect(splitOut).toContain('aria-valuemin="15"');
    expect(splitOut).toContain('aria-valuemax="85"');
    expect(splitOut).toContain('aria-valuenow="40"');
    expect(splitOut).not.toContain('style=');
    expect(splitOut).not.toContain(styles.panesSingle);
    expect(splitOut).not.toContain(styles.hidden);

    const paneCards = (out: string) =>
      (out.match(/<div class="[^"]*"/g) ?? []).filter(tag =>
        tag.split('"')[1].split(/\s+/).includes(styles.pane)
      );

    const mapOnlyOut = view(initialState, DEFAULT_SETTINGS, { kind: 'mindmapOnly' });
    expect(mapOnlyOut).not.toContain('role="separator"');
    expect(mapOnlyOut).toContain(styles.panesSingle);
    expect(mapOnlyOut).toContain('<textarea');
    expect(mapOnlyOut).toContain('Type on the left and your mindmap will appear right here');
    const mapOnlyCards = paneCards(mapOnlyOut);
    expect(mapOnlyCards).toHaveLength(2);
    expect(mapOnlyCards[0]).toContain(styles.hidden);
    expect(mapOnlyCards[1]).not.toContain(styles.hidden);

    const textOnlyOut = view(initialState, DEFAULT_SETTINGS, { kind: 'textOnly' });
    expect(textOnlyOut).not.toContain('role="separator"');
    expect(textOnlyOut).toContain(styles.panesSingle);
    expect(textOnlyOut).toContain('<textarea');
    expect(textOnlyOut).toContain('Type on the left and your mindmap will appear right here');
    const textOnlyCards = paneCards(textOnlyOut);
    expect(textOnlyCards).toHaveLength(2);
    expect(textOnlyCards[0]).not.toContain(styles.hidden);
    expect(textOnlyCards[1]).toContain(styles.hidden);
  });

  it('passes visible=false to MindmapView only in textOnly mode', () => {
    mindmapViewProps.mockClear();
    view(initialState, DEFAULT_SETTINGS, { kind: 'textOnly' });
    expect(mindmapViewProps.mock.calls.at(-1)?.[0].visible).toBe(false);

    view(initialState, DEFAULT_SETTINGS, { kind: 'mindmapOnly' });
    expect(mindmapViewProps.mock.calls.at(-1)?.[0].visible).toBe(true);

    view(initialState, DEFAULT_SETTINGS, { kind: 'split', ratio: 0.5 });
    expect(mindmapViewProps.mock.calls.at(-1)?.[0].visible).toBe(true);
  });
});

describe('AuthDialog modes', () => {
  it('signIn mode: shows Sign in heading, autocomplete, forgot/create links, and disables links when busy', () => {
    const out = loginDialog(view(state(signedOut, open)));
    expect(out).toContain('aria-label="Sign in"');
    expect(out).toContain('>Sign in</h2>');
    expect(out).toContain('autoComplete="username"');
    expect(out).toContain('autoComplete="current-password"');
    expect(out).toContain('Forgot password?');
    expect(out).toContain('Create account');

    const busyOut = loginDialog(view(state(signedOut, open, submitted)));
    expect(busyOut).toMatch(/<button[^>]*disabled=""[^>]*>Forgot password\?<\/button>/);
    expect(busyOut).toMatch(/<button[^>]*disabled=""[^>]*>Create account<\/button>/);
  });

  it('signUp mode: shows Create account heading, 3 inputs, submit button, and Back to sign in link', () => {
    const out = loginDialog(
      view(state(signedOut, open, { type: 'loginModeChanged', mode: 'signUp' }))
    );
    expect(out).toContain('aria-label="Create account"');
    expect(out).toContain('>Create account</h2>');
    expect(out).toContain('Sync your mindmaps across devices.');
    expect(out).toContain('Email');
    expect(out).toContain('Password');
    expect(out).toContain('Confirm password');
    expect(out.match(/autoComplete="new-password"/g)).toHaveLength(2);
    expect(out).toContain('>Create account</button>');
    expect(out).toContain('Back to sign in');

    const busyOut = loginDialog(
      view(state(signedOut, open, { type: 'loginModeChanged', mode: 'signUp' }, submitted))
    );
    expect(busyOut).toContain('Creating account…');
  });

  it('reset mode: shows Reset password heading, email only, submit button, and Back to sign in link', () => {
    const out = loginDialog(
      view(state(signedOut, open, { type: 'loginModeChanged', mode: 'reset' }))
    );
    expect(out).toContain('aria-label="Reset password"');
    expect(out).toContain('>Reset password</h2>');
    expect(out).toContain('Enter your email to receive a reset link.');
    expect(out).toContain('Email');
    expect(out).not.toContain('type="password"');
    expect(out).toContain('>Send reset email</button>');
    expect(out).toContain('Back to sign in');

    const busyOut = loginDialog(
      view(state(signedOut, open, { type: 'loginModeChanged', mode: 'reset' }, submitted))
    );
    expect(busyOut).toContain('Sending…');
  });

  it('reset mode with notice: renders role="status" banner and no role="alert"', () => {
    const out = loginDialog(
      view(
        state(signedOut, open, { type: 'loginModeChanged', mode: 'reset' }, submitted, {
          type: 'loginNoticeShown',
          message: MSG.resetEmailSent,
        })
      )
    );
    expect(out).toContain('role="status"');
    expect(out).toContain(MSG.resetEmailSent.replace("'", '&#x27;'));
    expect(out).not.toContain('role="alert"');
  });

  it('signUp and reset modes with error: render role="alert" banner', () => {
    const signUpErr = loginDialog(
      view(
        state(signedOut, open, { type: 'loginModeChanged', mode: 'signUp' }, submitted, {
          type: 'loginFailed',
          message: 'Passwords do not match.',
        })
      )
    );
    expect(signUpErr).toContain('role="alert"');
    expect(signUpErr).toContain('Passwords do not match.');

    const resetErr = loginDialog(
      view(
        state(signedOut, open, { type: 'loginModeChanged', mode: 'reset' }, submitted, {
          type: 'loginFailed',
          message: 'Please enter a valid email address.',
        })
      )
    );
    expect(resetErr).toContain('role="alert"');
    expect(resetErr).toContain('Please enter a valid email address.');
  });

  it('produces zero style= attributes across all 3 modes (including error and notice)', () => {
    const modes: AppState[] = [
      state(signedOut, open),
      state(signedOut, open, { type: 'loginModeChanged', mode: 'signUp' }, submitted, {
        type: 'loginFailed',
        message: 'err',
      }),
      state(signedOut, open, { type: 'loginModeChanged', mode: 'reset' }, submitted, {
        type: 'loginNoticeShown',
        message: 'notice',
      }),
    ];
    for (const s of modes) {
      expect(loginDialog(view(s))).not.toContain('style=');
    }
  });

  it('renders at most one data-autofocus target per mode and email state', () => {
    const autofocusIndex = (s: AppState) => {
      const html = loginDialog(view(s));
      expect(html.match(/data-autofocus/g) ?? []).toHaveLength(1);
      const inputs = html.match(/<input[^>]*>/g) ?? [];
      return inputs.findIndex(tag => tag.includes('data-autofocus'));
    };

    // signIn: empty email -> email (0), non-empty email -> password (1)
    expect(autofocusIndex(state(signedOut, open))).toBe(0);
    expect(
      autofocusIndex(state(signedOut, open, { type: 'loginEmailChanged', email: 'a@b.c' }))
    ).toBe(1);
    // signUp: empty email -> email (0), non-empty email -> first password (1, never confirm password 2)
    expect(
      autofocusIndex(state(signedOut, open, { type: 'loginModeChanged', mode: 'signUp' }))
    ).toBe(0);
    expect(
      autofocusIndex(
        state(
          signedOut,
          open,
          { type: 'loginModeChanged', mode: 'signUp' },
          { type: 'loginEmailChanged', email: 'a@b.c' }
        )
      )
    ).toBe(1);
    // reset: always email (0)
    expect(
      autofocusIndex(state(signedOut, open, { type: 'loginModeChanged', mode: 'reset' }))
    ).toBe(0);
    expect(
      autofocusIndex(
        state(
          signedOut,
          open,
          { type: 'loginModeChanged', mode: 'reset' },
          { type: 'loginEmailChanged', email: 'a@b.c' }
        )
      )
    ).toBe(0);
  });
});

describe('calendar view', () => {
  const calendarToday: CalendarDate = { year: 2026, month: 12, day: 20 };

  it('includes Calendar View in the Layout menu and as an independent status-bar button', () => {
    const out = view(initialState);
    expect(layoutMenu(out)).toContain(`role="menuitem"`);
    expect(layoutMenu(out)).toContain(MSG.calendarView);

    const bar = footer(out);
    const beforeGroup = bar.split('role="group" aria-label="Layout"')[0];
    expect(beforeGroup).toContain(`aria-label="${MSG.calendarView}"`);
  });

  it('renders the wide calendar dialog with month title, weekdays, and navigation controls', () => {
    const out = view(
      state({ type: 'calendarOpened' }),
      DEFAULT_SETTINGS,
      DEFAULT_LAYOUT,
      calendarToday
    );
    const calDialog =
      out.match(/<dialog[^>]*aria-label="Calendar View"[\s\S]*?<\/dialog>/)?.[0] ?? '';
    expect(calDialog).toBeTruthy();
    expect(calDialog).toContain('panelWide');
    expect(calDialog).toContain('December 2026');
    for (const day of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      expect(calDialog).toContain(day);
    }
    expect(calDialog).toContain(`aria-label="${MSG.calendarPrev}"`);
    expect(calDialog).toContain(`aria-label="${MSG.calendarNext}"`);
    expect(calDialog).toContain(`aria-label="${MSG.close}"`);
    expect(calDialog).toMatch(/<button[^>]*data-autofocus=""[^>]*>Today<\/button>/);
    expect(out).not.toContain('style=');
  });

  it('renders multi-branch accent classes, strike-through chips, title attributes, and no empty hint when events exist', () => {
    const content = [
      'Project 2026-12-01',
      '\tBranch 0 2026-12-02',
      '\tBranch 1 2026-12-03',
      '\tBranch 2 2026-12-04',
      '\tBranch 3 2026-12-05',
      '\t~~Done task 2026-12-06~~',
    ].join('\n');
    const out = view(
      state({ type: 'contentChanged', content }, { type: 'calendarOpened' }),
      DEFAULT_SETTINGS,
      DEFAULT_LAYOUT,
      calendarToday
    );
    const calDialog =
      out.match(/<dialog[^>]*aria-label="Calendar View"[\s\S]*?<\/dialog>/)?.[0] ?? '';
    expect(calDialog).toContain('accentRoot');
    expect(calDialog).toContain('accentBranch0');
    expect(calDialog).toContain('accentBranch1');
    expect(calDialog).toContain('accentBranch2');
    expect(calDialog).toContain('accentBranch3');
    expect(calDialog).toContain('eventStrike');
    expect(calDialog).toContain('title="Project 2026-12-01"');
    expect(calDialog).not.toContain(MSG.calendarEmptyHint);
    expect(out).not.toContain('style=');
  });

  it('renders the empty hint only when there are 0 events', () => {
    const out = view(
      state({ type: 'contentChanged', content: 'No dates here' }, { type: 'calendarOpened' }),
      DEFAULT_SETTINGS,
      DEFAULT_LAYOUT,
      calendarToday
    );
    const calDialog =
      out.match(/<dialog[^>]*aria-label="Calendar View"[\s\S]*?<\/dialog>/)?.[0] ?? '';
    expect(calDialog).toContain(MSG.calendarEmptyHint);
    expect(out).not.toContain('style=');
  });
});
