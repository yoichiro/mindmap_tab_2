import { Mindmap, mindmapName, sortByCreatedDesc } from '../data/mindmap';
import { pickStartupMindmap } from '../settings/settings';
import { MSG } from './messages';

export interface StatusMessage {
  text: string;
  busy: boolean;
}

export type AuthState =
  | { kind: 'pending' }
  | { kind: 'signedOut' }
  | { kind: 'signedIn'; email: string };

export type ListState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'loaded'; items: Mindmap[] }
  | { kind: 'failed' };

export type AuthDialogMode = 'signIn' | 'signUp' | 'reset';

export interface LoginState {
  open: boolean;
  mode: AuthDialogMode;
  busy: boolean;
  error: string | null;
  notice: string | null;
}

export interface DeleteDialogState {
  open: boolean;
  busy: boolean;
  error: string | null;
}

/** What is needed to open the last mindmap once the first list arrives. */
export interface StartupOpen {
  lastLoaded: number | null;
  enabled: boolean;
}

export interface AppState {
  auth: AuthState;
  list: ListState;
  loadToken: number; // identifies the latest load; results of older ones are dropped
  openId: string | null;
  content: string;
  status: StatusMessage;
  login: LoginState;
  loginEmail: string; // kept while the dialog is closed, forgotten on sign-out
  deleteDialog: DeleteDialogState;
  saving: boolean;
  startup: StartupOpen | null; // the one-shot right to auto-open; null once used up or lost
  autoOpens: number; // tells the view that a mindmap was opened automatically
  calendarOpen: boolean;
}

export type AppAction =
  | { type: 'authResolved'; email: string | null }
  | { type: 'listLoadStarted' }
  | { type: 'listLoaded'; token: number; items: Mindmap[] }
  | { type: 'listFailed'; token: number }
  | { type: 'mindmapOpened'; id: string }
  | { type: 'mindmapNewCreated' }
  | { type: 'contentChanged'; content: string }
  | { type: 'saveStarted' }
  | { type: 'saveCreated'; item: Mindmap }
  | { type: 'saveUpdated'; id: string; content: string; updated: number }
  | { type: 'saveFailed' }
  | { type: 'deleteOpened' }
  | { type: 'deleteClosed' }
  | { type: 'deleteSubmitted' }
  | { type: 'deleteSucceeded'; id: string; name: string }
  | { type: 'deleteFailed'; message: string }
  | { type: 'loginOpened' }
  | { type: 'loginClosed' }
  | { type: 'loginModeChanged'; mode: AuthDialogMode }
  | { type: 'loginEmailChanged'; email: string }
  | { type: 'loginSubmitted' }
  | { type: 'loginFailed'; message: string }
  | { type: 'loginNoticeShown'; message: string }
  | { type: 'statusNotified'; text: string }
  | { type: 'calendarOpened' }
  | { type: 'calendarClosed' };

const closedLogin: LoginState = {
  open: false,
  mode: 'signIn',
  busy: false,
  error: null,
  notice: null,
};
const closedDeleteDialog: DeleteDialogState = { open: false, busy: false, error: null };

export const initialState: AppState = {
  auth: { kind: 'pending' },
  list: { kind: 'idle' },
  loadToken: 0,
  openId: null,
  content: '',
  status: { text: MSG.preparing, busy: true },
  login: closedLogin,
  loginEmail: '',
  deleteDialog: closedDeleteDialog,
  saving: false,
  startup: null,
  autoOpens: 0,
  calendarOpen: false,
};

export function createInitialState(startup: StartupOpen | null): AppState {
  return { ...initialState, startup };
}

const settled = (text: string): StatusMessage => ({ text, busy: false });

// Forgets everything that belonged to the user and invalidates any load in flight.
function signOut(state: AppState): AppState {
  return {
    ...initialState,
    auth: { kind: 'signedOut' },
    loadToken: state.loadToken + 1,
    status: settled(MSG.loggedOut),
  };
}

function resolveAuth(state: AppState, email: string | null): AppState {
  const { auth } = state;
  if (email === null) {
    if (auth.kind === 'signedIn') return signOut(state);
    if (auth.kind === 'signedOut') return state;
    return {
      ...state,
      auth: { kind: 'signedOut' },
      deleteDialog: closedDeleteDialog,
      calendarOpen: false,
      saving: false,
      status: settled(MSG.signedOut),
    };
  }
  if (auth.kind === 'signedIn' && auth.email === email) return state;
  // A different user replaces the current one: sign the old one out first.
  // Signed-out users may have a local mindmap open; clear its list/openId (and content if saved)
  // so it is not carried into the Firestore store.
  const base =
    auth.kind === 'signedIn'
      ? signOut(state)
      : auth.kind === 'signedOut'
        ? {
            ...state,
            startup: null,
            list: { kind: 'idle' as const },
            openId: null,
            content: state.openId !== null ? '' : state.content,
          }
        : state;
  return {
    ...base,
    auth: { kind: 'signedIn', email },
    login: closedLogin,
    deleteDialog: closedDeleteDialog,
    calendarOpen: false,
    saving: false,
    status: { text: MSG.preparing, busy: true },
  };
}

// Whether a load result belongs to the load that is currently awaited.
function isAwaited(state: AppState, token: number): boolean {
  return state.auth.kind !== 'pending' && state.list.kind === 'loading' && token === state.loadToken;
}

function openMindmap(state: AppState, id: string): AppState {
  if (state.list.kind !== 'loaded') return state;
  const item = state.list.items.find(candidate => candidate.id === id);
  if (!item) return state;
  const text = MSG.opened(mindmapName(item.content));
  const unchanged =
    state.openId === id && state.content === item.content && state.status.text === text;
  if (unchanged) return state;
  return { ...state, openId: id, content: item.content, status: settled(text) };
}

// Consumes the right to auto-open, whether or not anything gets opened.
function openAtStartup(state: AppState): AppState {
  const { startup, list } = state;
  if (startup === null) return state;
  const spent = { ...state, startup: null };
  // Never replace what the user has already opened or typed.
  if (list.kind !== 'loaded' || state.openId !== null || state.content !== '') return spent;
  const id = pickStartupMindmap(list.items, startup.lastLoaded, startup.enabled);
  return id === null ? spent : { ...openMindmap(spent, id), autoOpens: state.autoOpens + 1 };
}

/** The `created` time of the open mindmap, or null when it is not known. */
export function openMindmapCreated(state: AppState): number | null {
  const { list, openId } = state;
  if (openId === null || list.kind !== 'loaded') return null;
  const created = list.items.find(item => item.id === openId)?.created ?? 0;
  return created > 0 ? created : null;
}

export function reduce(state: AppState, action: AppAction): AppState {
  const { login } = state;
  switch (action.type) {
    case 'authResolved':
      return resolveAuth(state, action.email);
    case 'listLoadStarted':
      if (state.auth.kind === 'pending') return state;
      return {
        ...state,
        list: { kind: 'loading' },
        loadToken: state.loadToken + 1,
        status: { text: MSG.loading, busy: true },
      };
    case 'listLoaded': {
      if (!isAwaited(state, action.token)) return state;
      const count = action.items.length;
      // openId is kept even if the reloaded list no longer has that id.
      return openAtStartup({
        ...state,
        list: { kind: 'loaded', items: sortByCreatedDesc(action.items) },
        status: settled(count === 0 ? MSG.none : MSG.loaded(count)),
      });
    }
    case 'listFailed':
      if (!isAwaited(state, action.token)) return state;
      return { ...state, list: { kind: 'failed' }, status: settled(MSG.loadFailed) };
    case 'mindmapOpened': {
      const opened = openMindmap(state, action.id);
      return opened === state ? state : { ...opened, startup: null };
    }
    case 'mindmapNewCreated':
      return {
        ...state,
        openId: null,
        content: '',
        status: settled(MSG.newCreated),
        startup: null,
      };
    case 'contentChanged':
      if (action.content === state.content) return state;
      return { ...state, content: action.content, startup: null };
    case 'saveStarted':
      return { ...state, saving: true, status: { text: MSG.saving, busy: true } };
    case 'saveCreated': {
      const existing = state.list.kind === 'loaded' ? state.list.items : [];
      const items = sortByCreatedDesc([
        action.item,
        ...existing.filter(item => item.id !== action.item.id),
      ]);
      return {
        ...state,
        list: { kind: 'loaded', items },
        openId: state.openId === null ? action.item.id : state.openId,
        saving: false,
        status: settled(MSG.saved),
        startup: null,
      };
    }
    case 'saveUpdated': {
      const list: ListState =
        state.list.kind === 'loaded'
          ? {
              kind: 'loaded',
              items: state.list.items.map(item =>
                item.id === action.id
                  ? { ...item, content: action.content, updated: action.updated }
                  : item
              ),
            }
          : state.list;
      return {
        ...state,
        list,
        saving: false,
        status: settled(MSG.saved),
      };
    }
    case 'saveFailed':
      return { ...state, saving: false, status: settled(MSG.saveFailed) };
    case 'deleteOpened':
      if (state.openId === null || state.deleteDialog.open) return state;
      return { ...state, deleteDialog: { open: true, busy: false, error: null }, calendarOpen: false };
    case 'deleteClosed':
      if (!state.deleteDialog.open || state.deleteDialog.busy) return state;
      return { ...state, deleteDialog: closedDeleteDialog };
    case 'deleteSubmitted':
      if (!state.deleteDialog.open || state.deleteDialog.busy) return state;
      return { ...state, deleteDialog: { open: true, busy: true, error: null } };
    case 'deleteSucceeded': {
      const list: ListState =
        state.list.kind === 'loaded'
          ? { kind: 'loaded', items: state.list.items.filter(item => item.id !== action.id) }
          : state.list;
      const closedOpen = state.openId === action.id;
      return {
        ...state,
        list,
        openId: closedOpen ? null : state.openId,
        content: closedOpen ? '' : state.content,
        deleteDialog: closedDeleteDialog,
        status: settled(MSG.deleted(action.name)),
      };
    }
    case 'deleteFailed':
      if (!state.deleteDialog.open) return state;
      return {
        ...state,
        deleteDialog: { open: true, busy: false, error: action.message },
      };
    case 'loginOpened':
      if (state.auth.kind !== 'signedOut' || login.open) return state;
      return { ...state, login: { ...closedLogin, open: true }, calendarOpen: false };
    case 'loginClosed':
      if (!login.open || login.busy) return state;
      return { ...state, login: closedLogin };
    case 'loginModeChanged':
      if (!login.open || login.busy || login.mode === action.mode) return state;
      return {
        ...state,
        login: { open: true, mode: action.mode, busy: false, error: null, notice: null },
      };
    case 'loginEmailChanged':
      if (action.email === state.loginEmail) return state;
      return { ...state, loginEmail: action.email };
    case 'loginSubmitted':
      if (!login.open || login.busy) return state;
      return { ...state, login: { ...login, busy: true, error: null, notice: null } };
    case 'loginFailed':
      // Also accepted while not busy: validation fails before anything is submitted.
      if (!login.open || (!login.busy && login.error === action.message && login.notice === null)) {
        return state;
      }
      return { ...state, login: { ...login, busy: false, error: action.message, notice: null } };
    case 'loginNoticeShown':
      if (!login.open) return state;
      return { ...state, login: { ...login, busy: false, error: null, notice: action.message } };
    case 'statusNotified':
      return { ...state, status: settled(action.text) };
    case 'calendarOpened':
      if (state.calendarOpen || state.login.open || state.deleteDialog.open) return state;
      return { ...state, calendarOpen: true };
    case 'calendarClosed':
      if (!state.calendarOpen) return state;
      return { ...state, calendarOpen: false };
  }
}
