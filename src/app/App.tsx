// The only place that connects Firebase, the state reducer and the view.
import { useEffect, useReducer, useState } from 'react';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { FirestoreMindmapStore } from '../data/firestoreStore';
import { logout, signInWithEmail } from '../firebase/auth';
import { db } from '../firebase/config';
import { readSettings } from '../settings/settings';
import { loadList, submitLogin } from './actions';
import { initialState, reduce } from './appState';
import { AppView } from './AppView';

const signOut = () => {
  logout().catch(error => console.error('Sign out failed:', error));
};

function MainContent() {
  const { currentUser, loading } = useAuth();
  const [state, dispatch] = useReducer(reduce, initialState);
  // Reading window.localStorage itself can throw, so it happens inside getItem.
  const [settings] = useState(() =>
    readSettings({ getItem: key => window.localStorage.getItem(key) })
  );
  const uid = currentUser?.uid;
  const email = currentUser ? (currentUser.email ?? '') : null;
  const { loadToken } = state;
  const listLoading = state.list.kind === 'loading';

  // A signed-in user, new or changed, starts a load.
  useEffect(() => {
    if (loading) return;
    dispatch({ type: 'authResolved', email });
    if (uid) dispatch({ type: 'listLoadStarted' });
  }, [loading, uid, email]);

  // Every load, first or retried, is read here. Cleaning up drops a result that is out of date.
  useEffect(() => {
    if (!uid || !listLoading) return;
    return loadList(new FirestoreMindmapStore(db, uid), loadToken, dispatch);
  }, [uid, listLoading, loadToken]);

  return (
    <AppView
      state={state}
      settings={settings}
      onContentChange={content => dispatch({ type: 'contentChanged', content })}
      onOpenMindmap={id => dispatch({ type: 'mindmapOpened', id })}
      onRetry={() => dispatch({ type: 'listLoadStarted' })}
      onLoginRequest={() => dispatch({ type: 'loginOpened' })}
      onLoginClose={() => dispatch({ type: 'loginClosed' })}
      onLoginEmailChange={address => dispatch({ type: 'loginEmailChanged', email: address })}
      onLoginSubmit={(address, password) =>
        void submitLogin(address, password, signInWithEmail, dispatch)
      }
      onLogout={signOut}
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
