// Every state of the whole screen, each wired to its own reducer so that menus really work.
import { useReducer, useState } from 'react';
import { submitLogin, submitPasswordReset, submitSignUp } from '../app/actions';
import { AppAction, AppState, initialState, reduce } from '../app/appState';
import { AppView } from '../app/AppView';
import { loginErrorMessage, signUpErrorMessage } from '../app/authErrors';
import type { CalendarDate } from '../calendar/calendar';
import { mindmapName, type Mindmap } from '../data/mindmap';
import { MSG } from '../app/messages';
import { DEFAULT_LAYOUT, type Layout } from '../layout/layout';
import { applySetting, DEFAULT_SETTINGS } from '../settings/settings';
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
      'Weekend Trip',
      '\tGear',
      '\t\tTent',
      '\t\t**Sleeping bag**',
      '\t\t~~Lantern~~',
      '\t\t週末キャンプ (JP fallback)',
      '\tDestination',
      '\t\t[Lakeside](https://example.com)',
      '\tFood',
      '\t\tCurry',
      '\t\tRoasted marshmallows',
    ].join('\n'),
    at(12, 20, 10, 32)
  ),
  mk('books', 'Reading List\n\tFiction\n\tTech books', at(11, 3, 21, 5)),
  mk('goals', 'Next Year Goals\n\tHealth\n\tLearning', at(10, 14, 8, 12)),
  mk('moving', 'Moving Checklist\n\tPacking\n\tPaperwork', at(8, 30, 19, 44)),
];

const build = (...actions: AppAction[]): AppState => actions.reduce(reduce, initialState);

const signedIn: AppAction = { type: 'authResolved', email: 'taro@example.com' };
const signedOut: AppAction = { type: 'authResolved', email: null };
const started: AppAction = { type: 'listLoadStarted' };
const loaded: AppAction = { type: 'listLoaded', token: 1, items: ITEMS };

// The dialog is modal and covers the page, so its samples open it on demand.
const SAMPLES: {
  name: string;
  state: AppState;
  dialog?: AppAction[];
  calendarToday?: CalendarDate;
}[] = [
  { name: 'Checking', state: initialState },
  { name: 'Signed out (empty)', state: build(signedOut) },
  {
    name: 'Signed out (with text)',
    state: build(signedOut, { type: 'contentChanged', content: ITEMS[0].content }),
  },
  { name: 'Loading', state: build(signedIn, started) },
  {
    name: 'Loaded',
    state: build(signedIn, started, loaded, { type: 'mindmapOpened', id: 'camp' }),
  },
  { name: 'Empty list', state: build(signedIn, started, { ...loaded, items: [] }) },
  { name: 'Load failed', state: build(signedIn, started, { type: 'listFailed', token: 1 }) },
  { name: 'Sign-in dialog', state: build(signedOut), dialog: [{ type: 'loginOpened' }] },
  {
    name: 'Dialog error',
    state: build(signedOut),
    dialog: [
      { type: 'loginOpened' },
      { type: 'loginFailed', message: loginErrorMessage({ code: 'auth/wrong-password' }) },
    ],
  },
  {
    name: 'Dialog submitting',
    state: build(signedOut),
    dialog: [{ type: 'loginOpened' }, { type: 'loginSubmitted' }],
  },
  {
    name: 'Create account dialog',
    state: build(signedOut),
    dialog: [{ type: 'loginOpened' }, { type: 'loginModeChanged', mode: 'signUp' }],
  },
  {
    name: 'Create account error',
    state: build(signedOut),
    dialog: [
      { type: 'loginOpened' },
      { type: 'loginModeChanged', mode: 'signUp' },
      { type: 'loginFailed', message: signUpErrorMessage({ code: 'auth/email-already-in-use' }) },
    ],
  },
  {
    name: 'Reset password dialog',
    state: build(signedOut),
    dialog: [{ type: 'loginOpened' }, { type: 'loginModeChanged', mode: 'reset' }],
  },
  {
    name: 'Reset email sent',
    state: build(signedOut),
    dialog: [
      { type: 'loginOpened' },
      { type: 'loginModeChanged', mode: 'reset' },
      { type: 'loginNoticeShown', message: MSG.resetEmailSent },
    ],
  },
  {
    name: 'Delete dialog',
    state: build(signedIn, started, loaded, { type: 'mindmapOpened', id: 'camp' }),
    dialog: [{ type: 'deleteOpened' }],
  },
  {
    name: 'Delete dialog error',
    state: build(signedIn, started, loaded, { type: 'mindmapOpened', id: 'camp' }),
    dialog: [{ type: 'deleteOpened' }, { type: 'deleteFailed', message: MSG.deleteFailed }],
  },
  {
    name: 'Delete dialog busy',
    state: build(signedIn, started, loaded, { type: 'mindmapOpened', id: 'camp' }),
    dialog: [{ type: 'deleteOpened' }, { type: 'deleteSubmitted' }],
  },
  {
    name: 'Calendar dialog',
    state: build(signedIn, {
      type: 'contentChanged',
      content: [
        'Release 2026-12-01',
        '\tSpec review 12/05',
        '\tDesign freeze 2026-12-10',
        '\tQA pass 12/15',
        '\tLaunch party 2026-12-20',
        '\t~~Old milestone 2026-12-08~~',
        '\t[Docs](https://example.com/2026-12-25/notes)',
      ].join('\n'),
    }),
    dialog: [{ type: 'calendarOpened' }],
    calendarToday: { year: 2026, month: 12, day: 20 },
  },
  {
    name: 'Calendar dialog (empty)',
    state: build(signedIn, { type: 'contentChanged', content: '' }),
    dialog: [{ type: 'calendarOpened' }],
    calendarToday: { year: 2026, month: 12, day: 20 },
  },
];

const later = (run: () => void) => window.setTimeout(run, 1500);

// Signing in succeeds with the password "ok" and fails with anything else.
const fakeSignIn = (_: string, password: string) =>
  new Promise<void>((resolve, reject) =>
    later(() => (password === 'ok' ? resolve() : reject({ code: 'auth/wrong-password' })))
  );

const fakeSignUp = (email: string) =>
  new Promise<void>((resolve, reject) =>
    later(() =>
      email === 'taken@example.com' ? reject({ code: 'auth/email-already-in-use' }) : resolve()
    )
  );

const fakeSendReset = (email: string) =>
  new Promise<void>((resolve, reject) =>
    later(() => {
      if (email === 'error@example.com') reject({ code: 'auth/network-request-failed' });
      else if (email === 'unknown@example.com') reject({ code: 'auth/user-not-found' });
      else resolve();
    })
  );

function Sample({ name, state: start, dialog, calendarToday }: (typeof SAMPLES)[number]) {
  const [state, dispatch] = useReducer(reduce, start);
  const [retries, setRetries] = useState(0);
  // Kept in memory only, so the preview never touches localStorage.
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);

  const retry = () => {
    const token = state.loadToken + 1;
    dispatch(started);
    setRetries(retries + 1);
    later(() => dispatch({ type: 'listLoaded', token, items: ITEMS }));
  };

  const showDialog = () => {
    dialog?.forEach(dispatch);
    // A busy dialog cannot be dismissed, so it ends by itself.
    if (dialog?.at(-1)?.type === 'loginSubmitted') {
      later(() => dispatch({ type: 'loginFailed', message: loginErrorMessage(null) }));
    }
    if (dialog?.some(action => action.type === 'deleteSubmitted')) {
      later(() => dispatch({ type: 'deleteFailed', message: MSG.deleteFailed }));
    }
  };

  return (
    <figure className={styles.map} data-app={name}>
      <figcaption>
        {name} ({retries} retries)
      </figcaption>
      {dialog && <Button onClick={showDialog}>Show dialog</Button>}
      <div className={styles.app}>
        <AppView
          state={state}
          settings={settings}
          layout={layout}
          onSettingChange={(key, value) =>
            setSettings(current => applySetting(current, key, value))
          }
          onLayoutChange={setLayout}
          onContentChange={content => dispatch({ type: 'contentChanged', content })}
          onOpenMindmap={id => dispatch({ type: 'mindmapOpened', id })}
          onRetry={retry}
          onLoginRequest={() => dispatch({ type: 'loginOpened' })}
          onLoginClose={() => dispatch({ type: 'loginClosed' })}
          onLoginEmailChange={email => dispatch({ type: 'loginEmailChanged', email })}
          onLoginModeChange={mode => dispatch({ type: 'loginModeChanged', mode })}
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
          onSignUpSubmit={(email, password, confirm) =>
            void submitSignUp(
              email,
              password,
              confirm,
              async address => {
                await fakeSignUp(address);
                dispatch({ type: 'authResolved', email: address });
              },
              dispatch
            )
          }
          onPasswordResetSubmit={email => void submitPasswordReset(email, fakeSendReset, dispatch)}
          onLogout={() => dispatch(signedOut)}
          onNewMindmap={() => dispatch({ type: 'mindmapNewCreated' })}
          onNotify={text => dispatch({ type: 'statusNotified', text })}
          onDeleteRequest={() => dispatch({ type: 'deleteOpened' })}
          onDeleteClose={() => dispatch({ type: 'deleteClosed' })}
          onCalendarOpen={() => dispatch({ type: 'calendarOpened' })}
          onCalendarClose={() => dispatch({ type: 'calendarClosed' })}
          calendarToday={calendarToday}
          onDeleteConfirm={() => {
            if (!state.openId) return;
            const id = state.openId;
            const name = mindmapName(state.content);
            dispatch({ type: 'deleteSubmitted' });
            later(() => dispatch({ type: 'deleteSucceeded', id, name }));
          }}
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
