// Every state of the whole screen, each wired to its own reducer so that menus really work.
import { useReducer, useState } from 'react';
import { submitLogin } from '../app/actions';
import { AppAction, AppState, initialState, reduce } from '../app/appState';
import { AppView } from '../app/AppView';
import { loginErrorMessage } from '../app/authErrors';
import type { Mindmap } from '../data/mindmap';
import { DEFAULT_SETTINGS } from '../settings/settings';
import { Button } from '../ui/Button';
import styles from './Preview.module.css';

const at = (month: number, day: number, hour: number, minute: number) =>
  new Date(2026, month - 1, day, hour, minute).getTime();

const mk = (id: string, content: string, created: number): Mindmap => ({
  id,
  content,
  created,
  updated: created,
});

const ITEMS = [
  mk(
    'camp',
    [
      '週末キャンプ',
      '\t持ち物',
      '\t\tテント',
      '\t\t**寝袋**',
      '\t\t~~ランタン~~',
      '\t行き先',
      '\t\t[湖のほとり](https://example.com)',
      '\tごはん',
      '\t\tカレー',
      '\t\t焼きマシュマロ',
    ].join('\n'),
    at(12, 20, 10, 32)
  ),
  mk('books', '読みたい本リスト\n\t小説\n\t技術書', at(11, 3, 21, 5)),
  mk('goals', '来年の目標\n\t健康\n\t学び', at(10, 14, 8, 12)),
  mk('moving', '引っ越しの準備\n\t荷造り\n\t手続き', at(8, 30, 19, 44)),
];

const build = (...actions: AppAction[]): AppState => actions.reduce(reduce, initialState);

const signedIn: AppAction = { type: 'authResolved', email: 'taro@example.com' };
const signedOut: AppAction = { type: 'authResolved', email: null };
const started: AppAction = { type: 'listLoadStarted' };
const loaded: AppAction = { type: 'listLoaded', token: 1, items: ITEMS };

// The dialog is modal and covers the page, so its samples open it on demand.
const SAMPLES: { name: string; state: AppState; dialog?: AppAction[] }[] = [
  { name: '確認中', state: initialState },
  { name: '未ログイン（空）', state: build(signedOut) },
  {
    name: '未ログインで本文あり',
    state: build(signedOut, { type: 'contentChanged', content: ITEMS[0].content }),
  },
  { name: '読み込み中', state: build(signedIn, started) },
  {
    name: '一覧あり',
    state: build(signedIn, started, loaded, { type: 'mindmapOpened', id: 'camp' }),
  },
  { name: '一覧 0 件', state: build(signedIn, started, { ...loaded, items: [] }) },
  { name: '読み込み失敗', state: build(signedIn, started, { type: 'listFailed', token: 1 }) },
  { name: 'ログインのダイアログ', state: build(signedOut), dialog: [{ type: 'loginOpened' }] },
  {
    name: 'ダイアログのエラー',
    state: build(signedOut),
    dialog: [
      { type: 'loginOpened' },
      { type: 'loginFailed', message: loginErrorMessage({ code: 'auth/wrong-password' }) },
    ],
  },
  {
    name: 'ダイアログの送信中',
    state: build(signedOut),
    dialog: [{ type: 'loginOpened' }, { type: 'loginSubmitted' }],
  },
];

const later = (run: () => void) => window.setTimeout(run, 1500);

// Signing in succeeds with the password "ok" and fails with anything else.
const fakeSignIn = (_: string, password: string) =>
  new Promise<void>((resolve, reject) =>
    later(() => (password === 'ok' ? resolve() : reject({ code: 'auth/wrong-password' })))
  );

function Sample({ name, state: start, dialog }: (typeof SAMPLES)[number]) {
  const [state, dispatch] = useReducer(reduce, start);
  const [retries, setRetries] = useState(0);

  const retry = () => {
    const token = state.loadToken + 1;
    dispatch(started);
    setRetries(retries + 1);
    later(() => dispatch({ type: 'listLoaded', token, items: ITEMS }));
  };

  const showDialog = () => {
    dialog?.forEach(dispatch);
    // A busy dialog cannot be dismissed, so it ends by itself.
    if (dialog?.some(action => action.type === 'loginSubmitted')) {
      later(() => dispatch({ type: 'loginFailed', message: loginErrorMessage(null) }));
    }
  };

  return (
    <figure className={styles.map} data-app={name}>
      <figcaption>
        {name}（再試行 {retries} 回）
      </figcaption>
      {dialog && <Button onClick={showDialog}>ダイアログを表示</Button>}
      <div className={styles.app}>
        <AppView
          state={state}
          settings={DEFAULT_SETTINGS}
          onContentChange={content => dispatch({ type: 'contentChanged', content })}
          onOpenMindmap={id => dispatch({ type: 'mindmapOpened', id })}
          onRetry={retry}
          onLoginRequest={() => dispatch({ type: 'loginOpened' })}
          onLoginClose={() => dispatch({ type: 'loginClosed' })}
          onLoginEmailChange={email => dispatch({ type: 'loginEmailChanged', email })}
          onLoginSubmit={(email, password) =>
            void submitLogin(
              email,
              password,
              async (address, secret) => {
                await fakeSignIn(address, secret);
                dispatch({ type: 'authResolved', email: address });
              },
              dispatch
            )
          }
          onLogout={() => dispatch(signedOut)}
        />
      </div>
    </figure>
  );
}

export function AppSamples() {
  return (
    <>
      {SAMPLES.map(sample => (
        <Sample key={sample.name} {...sample} />
      ))}
    </>
  );
}
