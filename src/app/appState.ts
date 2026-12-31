import { Mindmap, mindmapName, sortByCreatedDesc } from '../data/mindmap';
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

export interface LoginState {
  open: boolean;
  busy: boolean;
  error: string | null;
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
}

export type AppAction =
  | { type: 'authResolved'; email: string | null }
  | { type: 'listLoadStarted' }
  | { type: 'listLoaded'; token: number; items: Mindmap[] }
  | { type: 'listFailed'; token: number }
  | { type: 'mindmapOpened'; id: string }
  | { type: 'contentChanged'; content: string }
  | { type: 'loginOpened' }
  | { type: 'loginClosed' }
  | { type: 'loginEmailChanged'; email: string }
  | { type: 'loginSubmitted' }
  | { type: 'loginFailed'; message: string };

const closedLogin: LoginState = { open: false, busy: false, error: null };

export const initialState: AppState = {
  auth: { kind: 'pending' },
  list: { kind: 'idle' },
  loadToken: 0,
  openId: null,
  content: '',
  status: { text: MSG.preparing, busy: true },
  login: closedLogin,
  loginEmail: '',
};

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
    return { ...state, auth: { kind: 'signedOut' }, status: settled(MSG.signedOut) };
  }
  if (auth.kind === 'signedIn' && auth.email === email) return state;
  // A different user replaces the current one: sign the old one out first.
  const base = auth.kind === 'signedIn' ? signOut(state) : state;
  return {
    ...base,
    auth: { kind: 'signedIn', email },
    login: closedLogin,
    status: { text: MSG.preparing, busy: true },
  };
}

// Whether a load result belongs to the load that is currently awaited.
function isAwaited(state: AppState, token: number): boolean {
  return (
    state.auth.kind === 'signedIn' && state.list.kind === 'loading' && token === state.loadToken
  );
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

export function reduce(state: AppState, action: AppAction): AppState {
  const { login } = state;
  switch (action.type) {
    case 'authResolved':
      return resolveAuth(state, action.email);
    case 'listLoadStarted':
      if (state.auth.kind !== 'signedIn') return state;
      return {
        ...state,
        list: { kind: 'loading' },
        loadToken: state.loadToken + 1,
        status: { text: MSG.loading, busy: true },
      };
    case 'listLoaded': {
      if (!isAwaited(state, action.token)) return state;
      const count = action.items.length;
      // openId is kept even if the reloaded list no longer has that id; what to do then is
      // decided when saving and deleting are added.
      return {
        ...state,
        list: { kind: 'loaded', items: sortByCreatedDesc(action.items) },
        status: settled(count === 0 ? MSG.none : MSG.loaded(count)),
      };
    }
    case 'listFailed':
      if (!isAwaited(state, action.token)) return state;
      return { ...state, list: { kind: 'failed' }, status: settled(MSG.loadFailed) };
    case 'mindmapOpened':
      return openMindmap(state, action.id);
    case 'contentChanged':
      if (action.content === state.content) return state;
      return { ...state, content: action.content };
    case 'loginOpened':
      if (state.auth.kind !== 'signedOut' || login.open) return state;
      return { ...state, login: { ...closedLogin, open: true } };
    case 'loginClosed':
      if (!login.open || login.busy) return state;
      return { ...state, login: closedLogin };
    case 'loginEmailChanged':
      if (action.email === state.loginEmail) return state;
      return { ...state, loginEmail: action.email };
    case 'loginSubmitted':
      if (!login.open || login.busy) return state;
      return { ...state, login: { open: true, busy: true, error: null } };
    case 'loginFailed':
      // Also accepted while not busy: validation fails before anything is submitted.
      if (!login.open || (!login.busy && login.error === action.message)) return state;
      return { ...state, login: { open: true, busy: false, error: action.message } };
  }
}
