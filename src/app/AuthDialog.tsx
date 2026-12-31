import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertBanner } from '../ui/AlertBanner';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Face } from '../ui/Face';
import { TextField } from '../ui/TextField';
import styles from './AuthDialog.module.css';
import type { AuthDialogMode, LoginState } from './appState';
import { focusTargetAfterError, focusTargetForMode } from './loginFocus';
import { MSG } from './messages';

export interface AuthDialogProps {
  login: LoginState;
  email: string;
  onEmailChange: (email: string) => void;
  onModeChange: (mode: AuthDialogMode) => void;
  onClose: () => void;
  onLoginSubmit: (email: string, password: string) => void;
  onSignUpSubmit: (email: string, password: string, confirmPassword: string) => void;
  onPasswordResetSubmit: (email: string) => void;
}

interface ModeCopy {
  title: string;
  lead: string;
  submit: string;
  busy: string;
}

const MODE_COPY: Record<AuthDialogMode, ModeCopy> = {
  signIn: {
    title: MSG.loginTitle,
    lead: MSG.loginLead,
    submit: MSG.loginSubmit,
    busy: MSG.loginBusy,
  },
  signUp: {
    title: MSG.signUpTitle,
    lead: MSG.signUpLead,
    submit: MSG.signUpSubmit,
    busy: MSG.signUpBusy,
  },
  reset: {
    title: MSG.resetTitle,
    lead: MSG.resetLead,
    submit: MSG.resetSubmit,
    busy: MSG.resetBusy,
  },
};

interface AuthFormProps {
  mode: AuthDialogMode;
  email: string;
  onEmailChange: (email: string) => void;
  busy: boolean;
  error: string | null;
  notice: string | null;
  onModeChange: (mode: AuthDialogMode) => void;
  onLoginSubmit: (email: string, password: string) => void;
  onSignUpSubmit: (email: string, password: string, confirmPassword: string) => void;
  onPasswordResetSubmit: (email: string) => void;
}

// Mounted only while the dialog is open, and keyed by mode so passwords reset on close or switch.
function AuthForm({
  mode,
  email,
  onEmailChange,
  busy,
  error,
  notice,
  onModeChange,
  onLoginSubmit,
  onSignUpSubmit,
  onPasswordResetSubmit,
}: AuthFormProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const wasBusy = useRef(busy);
  const copy = MODE_COPY[mode];
  const focusTarget = focusTargetForMode(mode, email);

  // Dialog only runs its autofocus effect on open; this handles mode switches inside an open dialog.
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, []);

  useEffect(() => {
    const target = focusTargetAfterError(mode, wasBusy.current, busy, error);
    wasBusy.current = busy;
    if (target === 'email') {
      formRef.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus();
    } else if (target === 'password') {
      formRef.current?.querySelector<HTMLInputElement>('input[type="password"]')?.focus();
    }
  }, [mode, busy, error]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === 'signIn') {
      onLoginSubmit(email, password);
    } else if (mode === 'signUp') {
      onSignUpSubmit(email, password, confirmPassword);
    } else {
      onPasswordResetSubmit(email);
    }
  };

  return (
    // The app words every error itself, so the browser's own validation is off.
    <form ref={formRef} noValidate onSubmit={handleSubmit}>
      <TextField
        label={MSG.email}
        type="email"
        autoComplete="username"
        initialFocus={focusTarget === 'email'}
        value={email}
        onChange={onEmailChange}
        disabled={busy}
      />
      {mode !== 'reset' && (
        <TextField
          label={MSG.password}
          type="password"
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          initialFocus={focusTarget === 'password'}
          value={password}
          onChange={setPassword}
          disabled={busy}
        />
      )}
      {mode === 'signUp' && (
        <TextField
          label={MSG.confirmPassword}
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          disabled={busy}
        />
      )}
      {error !== null && (
        <div className={styles.loginError}>
          <AlertBanner>{error}</AlertBanner>
        </div>
      )}
      {notice !== null && (
        <div role="status" className={styles.notice}>
          <Face kind="status" size={20} />
          <span>{notice}</span>
        </div>
      )}
      <div className={styles.submit}>
        <Button variant="primary" type="submit" block disabled={busy}>
          {busy ? copy.busy : copy.submit}
        </Button>
      </div>
      <div className={styles.links}>
        {mode === 'signIn' ? (
          <>
            <button
              type="button"
              className={styles.link}
              disabled={busy}
              onClick={() => onModeChange('reset')}
            >
              {MSG.forgotPassword}
            </button>
            <button
              type="button"
              className={styles.link}
              disabled={busy}
              onClick={() => onModeChange('signUp')}
            >
              {MSG.createAccountLink}
            </button>
          </>
        ) : (
          <button
            type="button"
            className={styles.link}
            disabled={busy}
            onClick={() => onModeChange('signIn')}
          >
            {MSG.backToSignIn}
          </button>
        )}
      </div>
    </form>
  );
}

/** Modal dialog for signing in, creating an account, or requesting a password reset email. */
export function AuthDialog({
  login,
  email,
  onEmailChange,
  onModeChange,
  onClose,
  onLoginSubmit,
  onSignUpSubmit,
  onPasswordResetSubmit,
}: AuthDialogProps) {
  const copy = MODE_COPY[login.mode];

  return (
    <Dialog open={login.open} dismissible={!login.busy} onClose={onClose} label={copy.title}>
      {login.open && (
        <>
          <button
            type="button"
            className={styles.close}
            aria-label={MSG.close}
            disabled={login.busy}
            onClick={onClose}
          >
            ×
          </button>
          <div className={styles.face}>
            <Face kind="happy" size={54} />
          </div>
          <h2 className={styles.loginTitle}>{copy.title}</h2>
          <p className={styles.lead}>{copy.lead}</p>
          <AuthForm
            key={login.mode}
            mode={login.mode}
            email={email}
            onEmailChange={onEmailChange}
            busy={login.busy}
            error={login.error}
            notice={login.notice}
            onModeChange={onModeChange}
            onLoginSubmit={onLoginSubmit}
            onSignUpSubmit={onSignUpSubmit}
            onPasswordResetSubmit={onPasswordResetSubmit}
          />
        </>
      )}
    </Dialog>
  );
}
