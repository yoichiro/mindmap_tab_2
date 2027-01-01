// The only place that connects Firebase, the state reducer and the view.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { FirestoreMindmapStore } from '../data/firestoreStore';
import { ChromeLocalMindmapStore, createMemoryStorageArea } from '../data/chromeLocalStore';
import { mindmapName } from '../data/mindmap';
import type { MindmapStore } from '../data/store';
import { logout, sendPasswordReset, signInWithEmail, signUpWithEmail } from '../firebase/auth';
import { db } from '../firebase/config';
import { layoutsEqual, readLayout, writeLayout } from '../layout/layout';
import {
  applySetting,
  lazyStorage,
  readLastLoaded,
  readSettings,
  writeLastLoaded,
  writeSetting,
} from '../settings/settings';
import {
  createAutoSaver,
  loadList,
  recordSaves,
  submitDelete,
  submitLogin,
  submitPasswordReset,
  submitSignUp,
  type AutoSaver,
} from './actions';
import { createInitialState, openMindmapCreated, reduce } from './appState';
import { AppView } from './AppView';
import { MSG } from './messages';

const signOut = () => {
  logout().catch(error => console.error('Sign out failed:', error));
};

const localStorageArea =
  typeof chrome !== 'undefined' && chrome.storage?.local
    ? chrome.storage.local
    : createMemoryStorageArea();

// Reading window.localStorage itself can throw, so it is resolved on each access.
const storage = lazyStorage(() => window.localStorage);

function MainContent() {
  const { currentUser, loading } = useAuth();
  // The startup values are fixed here: turning the setting on later opens nothing.
  const [state, dispatch] = useReducer(reduce, undefined, () =>
    createInitialState({
      lastLoaded: readLastLoaded(storage),
      enabled: readSettings(storage).showLastMindmap,
    })
  );
  const [settings, setSettings] = useState(() => readSettings(storage));
  const [layout, setLayout] = useState(() => readLayout(storage));
  const uid = currentUser?.uid;
  const email = currentUser ? (currentUser.email ?? '') : null;
  const { loadToken } = state;
  const listLoading = state.list.kind === 'loading';
  const autoSaverRef = useRef<AutoSaver | null>(null);

  const store = useMemo<MindmapStore | null>(() => {
    if (loading) return null;
    if (uid) return new FirestoreMindmapStore(db, uid);
    return new ChromeLocalMindmapStore(localStorageArea);
  }, [loading, uid]);

  // Auth resolution starts a load for both signed-in and signed-out states.
  useEffect(() => {
    if (loading) return;
    dispatch({ type: 'authResolved', email });
    dispatch({ type: 'listLoadStarted' });
  }, [loading, uid, email]);

  // Every load, first or retried, is read here. Cleaning up drops a result that is out of date.
  useEffect(() => {
    if (!store || !listLoading) return;
    return loadList(store, loadToken, dispatch);
  }, [store, listLoading, loadToken]);

  useEffect(() => {
    if (!store) {
      autoSaverRef.current = null;
      return;
    }
    const saver = createAutoSaver(
      store,
      recordSaves(dispatch, created => writeLastLoaded(storage, created))
    );
    autoSaverRef.current = saver;
    return () => {
      saver.cancel();
      if (autoSaverRef.current === saver) {
        autoSaverRef.current = null;
      }
    };
  }, [store]);

  useEffect(() => {
    const flush = () => {
      void autoSaverRef.current?.flush();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Remembers every mindmap that becomes open. New ones are also recorded when first saved.
  const openCreated = openMindmapCreated(state);
  useEffect(() => {
    if (openCreated !== null) writeLastLoaded(storage, openCreated);
  }, [openCreated]);

  return (
    <AppView
      state={state}
      settings={settings}
      layout={layout}
      onSettingChange={(key, value) => {
        const next = applySetting(settings, key, value);
        if (next === settings) return;
        const saved = writeSetting(storage, key, value);
        setSettings(next);
        if (!saved) dispatch({ type: 'statusNotified', text: MSG.settingsSaveFailed });
      }}
      onLayoutChange={next => {
        if (layoutsEqual(layout, next)) return;
        const saved = writeLayout(storage, next);
        setLayout(next);
        if (!saved) dispatch({ type: 'statusNotified', text: MSG.layoutSaveFailed });
      }}
      onContentChange={content => {
        dispatch({ type: 'contentChanged', content });
        autoSaverRef.current?.schedule(state.openId, content);
      }}
      onOpenMindmap={id => {
        const saver = autoSaverRef.current;
        void (async () => {
          await saver?.flush();
          if (autoSaverRef.current !== saver) return;
          dispatch({ type: 'mindmapOpened', id });
        })();
      }}
      onRetry={() => dispatch({ type: 'listLoadStarted' })}
      onLoginRequest={() => dispatch({ type: 'loginOpened' })}
      onLoginClose={() => dispatch({ type: 'loginClosed' })}
      onLoginEmailChange={address => dispatch({ type: 'loginEmailChanged', email: address })}
      onLoginModeChange={mode => dispatch({ type: 'loginModeChanged', mode })}
      onLoginSubmit={(address, password) =>
        void submitLogin(address, password, signInWithEmail, dispatch)
      }
      onSignUpSubmit={(address, password, confirm) =>
        void submitSignUp(address, password, confirm, signUpWithEmail, dispatch)
      }
      onPasswordResetSubmit={address =>
        void submitPasswordReset(address, sendPasswordReset, dispatch)
      }
      onLogout={signOut}
      onNewMindmap={() => {
        const saver = autoSaverRef.current;
        void (async () => {
          await saver?.flush();
          if (autoSaverRef.current !== saver) return;
          dispatch({ type: 'mindmapNewCreated' });
        })();
      }}
      onNotify={text => dispatch({ type: 'statusNotified', text })}
      onDeleteRequest={() => dispatch({ type: 'deleteOpened' })}
      onDeleteClose={() => dispatch({ type: 'deleteClosed' })}
      onCalendarOpen={() => dispatch({ type: 'calendarOpened' })}
      onCalendarClose={() => dispatch({ type: 'calendarClosed' })}
      onDeleteConfirm={() => {
        if (!store || !state.openId || state.deleteDialog.busy) return;
        const id = state.openId;
        const name = mindmapName(state.content);
        const saver = autoSaverRef.current;
        void submitDelete(store, id, name, dispatch, {
          beforeRemove: () => saver?.flush() ?? Promise.resolve(),
          isCurrent: () => autoSaverRef.current === saver,
        });
      }}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainContent />
    </AuthProvider>
  );
}
