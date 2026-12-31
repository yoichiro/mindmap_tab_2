// The whole screen, drawn from the app state. It knows nothing about where the data comes from.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { mindmapName } from '../data/mindmap';
import { Editor, type EditorHandle } from '../editor/Editor';
import { wrapLines } from '../editor/textOps';
import { exportSvgAsImage } from '../mindmap/exportImage';
import { formatHtml, formatMarkdown, formatPlainText } from '../mindmap/exportText';
import type { MeasureText } from '../mindmap/layout';
import { MindmapView, type MindmapViewHandle } from '../mindmap/MindmapView';
import { parse } from '../mindmap/parser';
import { FONT_SIZES, type Settings } from '../settings/settings';
import { AlertBanner } from '../ui/AlertBanner';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Face } from '../ui/Face';
import { LoadingDots } from '../ui/LoadingDots';
import { Menu, MenuHeading, MenuItem, MenuSeparator } from '../ui/Menu';
import { TextField } from '../ui/TextField';
import type { AppState } from './appState';
import { formatDateTime } from './formatDate';
import { shouldFocusPassword } from './loginFocus';
import { MSG } from './messages';
import styles from './AppView.module.css';

export interface AppViewProps {
  state: AppState;
  settings: Settings;
  measure?: MeasureText;
  onSettingChange: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  onContentChange: (content: string) => void;
  onOpenMindmap: (id: string) => void;
  onRetry: () => void;
  onLoginRequest: () => void;
  onLoginClose: () => void;
  onLoginEmailChange: (email: string) => void;
  onLoginSubmit: (email: string, password: string) => void;
  onLogout: () => void;
  onNewMindmap: () => void;
  onDeleteRequest: () => void;
  onDeleteClose: () => void;
  onDeleteConfirm: () => void;
  onNotify: (text: string) => void;
}

interface HistoryItemsProps {
  list: AppState['list'];
  openId: string | null;
  onSelect: (id: string) => void;
}

function HistoryItems({ list, openId, onSelect }: HistoryItemsProps) {
  if (list.kind === 'loaded' && list.items.length > 0) {
    return (
      <>
        {list.items.map(({ id, content, created }) => (
          <MenuItem key={id} selected={id === openId} onSelect={() => onSelect(id)}>
            <span>{mindmapName(content)}</span>
            {/* 0 means that the creation time is unknown. */}
            {created !== 0 && <small>{formatDateTime(created)}</small>}
          </MenuItem>
        ))}
      </>
    );
  }
  const placeholder =
    list.kind === 'loading'
      ? MSG.historyLoading
      : list.kind === 'failed'
        ? MSG.historyFailed
        : MSG.none;
  return <MenuHeading>{placeholder}</MenuHeading>;
}

type SessionItemsProps = Pick<AppViewProps, 'onLoginRequest' | 'onLogout'> & {
  auth: AppState['auth'];
};

function SessionItems({ auth, onLoginRequest, onLogout }: SessionItemsProps) {
  switch (auth.kind) {
    case 'pending':
      return <MenuHeading>{MSG.sessionChecking}</MenuHeading>;
    case 'signedOut':
      return (
        <>
          <MenuHeading>{MSG.sessionSignedOut}</MenuHeading>
          <MenuItem onSelect={onLoginRequest}>{MSG.login}</MenuItem>
        </>
      );
    case 'signedIn':
      return (
        <>
          <MenuHeading>{auth.email}</MenuHeading>
          <MenuItem onSelect={onLogout}>{MSG.logout}</MenuItem>
        </>
      );
  }
}

const WING_MODES = [
  ['both', MSG.settingsWingBoth],
  ['left', MSG.settingsWingLeft],
  ['right', MSG.settingsWingRight],
] as const;

type SettingsItemsProps = Pick<AppViewProps, 'settings' | 'onSettingChange'>;

function SettingsItems({ settings, onSettingChange }: SettingsItemsProps) {
  const item = <K extends keyof Settings>(key: K, value: Settings[K], label: string | number) => (
    <MenuItem
      key={`${key}-${value}`}
      selected={settings[key] === value}
      onSelect={() => onSettingChange(key, value)}
    >
      {label}
    </MenuItem>
  );

  return (
    <>
      <MenuHeading>{MSG.settingsFontSize}</MenuHeading>
      {FONT_SIZES.map(size => item('fontSize', size, size))}
      <MenuSeparator />
      <MenuHeading>{MSG.settingsWingMode}</MenuHeading>
      {WING_MODES.map(([mode, label]) => item('wingMode', mode, label))}
      <MenuSeparator />
      <MenuHeading>{MSG.settingsLineColor}</MenuHeading>
      {item('lineColorMode', true, MSG.settingsOn)}
      {item('lineColorMode', false, MSG.settingsOff)}
      <MenuSeparator />
      <MenuHeading>{MSG.settingsStrikeThrough}</MenuHeading>
      {item('filterStrikeThrough', false, MSG.settingsShow)}
      {item('filterStrikeThrough', true, MSG.settingsHide)}
      <MenuSeparator />
      <MenuHeading>{MSG.settingsShowLast}</MenuHeading>
      {item('showLastMindmap', true, MSG.settingsOn)}
      {item('showLastMindmap', false, MSG.settingsOff)}
    </>
  );
}

interface LoginFormProps {
  email: string;
  onEmailChange: (email: string) => void;
  busy: boolean;
  error: string | null;
  onSubmit: (email: string, password: string) => void;
}

// Mounted only while the dialog is open, so the password never outlives the dialog.
function LoginForm({ email, onEmailChange, busy, error, onSubmit }: LoginFormProps) {
  const [password, setPassword] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const wasBusy = useRef(busy);

  useEffect(() => {
    if (shouldFocusPassword(wasBusy.current, busy, error)) {
      form.current?.querySelector<HTMLInputElement>('input[type="password"]')?.focus();
    }
    wasBusy.current = busy;
  }, [busy, error]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(email, password);
  };

  return (
    // The app words every error itself, so the browser's own validation is off.
    <form ref={form} noValidate onSubmit={handleSubmit}>
      <TextField
        label={MSG.email}
        type="email"
        autoComplete="username"
        initialFocus
        value={email}
        onChange={onEmailChange}
        disabled={busy}
      />
      <TextField
        label={MSG.password}
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
        disabled={busy}
      />
      {error !== null && (
        <div className={styles.loginError}>
          <AlertBanner>{error}</AlertBanner>
        </div>
      )}
      <div className={styles.submit}>
        <Button variant="primary" type="submit" block disabled={busy}>
          {busy ? MSG.loginBusy : MSG.loginSubmit}
        </Button>
      </div>
    </form>
  );
}

export function AppView({
  state,
  settings,
  measure,
  onSettingChange,
  onContentChange,
  onOpenMindmap,
  onRetry,
  onLoginRequest,
  onLoginClose,
  onLoginEmailChange,
  onLoginSubmit,
  onLogout,
  onNewMindmap,
  onDeleteRequest,
  onDeleteClose,
  onDeleteConfirm,
  onNotify,
}: AppViewProps) {
  const { auth, list, openId, content, status, login, loginEmail, deleteDialog } = state;
  const { autoOpens } = state;
  const editor = useRef<EditorHandle>(null);
  const mindmapRef = useRef<MindmapViewHandle>(null);
  const [selections, setSelections] = useState(0);
  const [focusRequests, setFocusRequests] = useState(0);
  const [hasSelection, setHasSelection] = useState(false);
  const wasDeleteOpen = useRef(deleteDialog.open);

  const hasText = content.trim().length > 0;
  const parsedRoot = useMemo(() => parse(content, settings), [content, settings]);
  const hasDiagram = parsedRoot !== null;

  // An effect, because the menu gives the focus to its trigger right after the selection.
  useEffect(() => {
    if (selections > 0) editor.current?.jumpTo(0);
  }, [selections]);

  // A mindmap opened at startup behaves like one picked from History.
  useEffect(() => {
    if (autoOpens > 0) editor.current?.jumpTo(0);
  }, [autoOpens]);

  useEffect(() => {
    if (focusRequests > 0) editor.current?.focus();
  }, [focusRequests]);

  useEffect(() => {
    if (wasDeleteOpen.current && !deleteDialog.open && openId === null) {
      editor.current?.focus();
    }
    wasDeleteOpen.current = deleteDialog.open;
  }, [deleteDialog.open, openId]);

  const selectMindmap = (id: string) => {
    onOpenMindmap(id);
    setSelections(count => count + 1);
  };

  const wrapSelection = (marker: '**' | '~~') => {
    const selected = editor.current?.getSelectedText() ?? '';
    if (!selected) return;
    editor.current?.replaceSelection(wrapLines(selected, marker));
    setFocusRequests(count => count + 1);
  };

  // Async so that a missing clipboard (a synchronous throw) is reported like a rejection.
  const copyText = (text: string, successMessage: string) => {
    const write = async () => navigator.clipboard.writeText(text);
    void write().then(
      () => onNotify(successMessage),
      () => onNotify(MSG.copyFailed)
    );
  };

  const exportImage = (format: 'png' | 'jpeg') => {
    const svg = mindmapRef.current?.getSvgElement();
    if (!svg) {
      onNotify(MSG.exportFailed);
      return;
    }
    void exportSvgAsImage(svg, parsedRoot?.text ?? '', format).then(
      () => onNotify(format === 'png' ? MSG.exportedPng : MSG.exportedJpeg),
      () => onNotify(MSG.exportFailed)
    );
  };

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <Face kind="logo" size={30} />
        <h1 className={styles.title}>{MSG.appName}</h1>
        <Menu label={MSG.historyMenu}>
          {auth.kind !== 'pending' && (
            <>
              <MenuItem
                onSelect={() => {
                  onNewMindmap();
                  setFocusRequests(count => count + 1);
                }}
              >
                {MSG.newMindmap}
              </MenuItem>
              <MenuSeparator />
            </>
          )}
          <HistoryItems list={list} openId={openId} onSelect={selectMindmap} />
        </Menu>
        <Menu label={MSG.editMenu}>
          <MenuItem disabled={!hasSelection} onSelect={() => wrapSelection('**')}>
            {MSG.editBold}
          </MenuItem>
          <MenuItem disabled={!hasSelection} onSelect={() => wrapSelection('~~')}>
            {MSG.editStrikeThrough}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            disabled={!hasText}
            onSelect={() => copyText(formatPlainText(content), MSG.copiedPlainText)}
          >
            {MSG.copyPlainText}
          </MenuItem>
          <MenuItem
            disabled={!hasDiagram}
            onSelect={() => parsedRoot && copyText(formatMarkdown(parsedRoot), MSG.copiedMarkdown)}
          >
            {MSG.copyMarkdown}
          </MenuItem>
          <MenuItem
            disabled={!hasDiagram}
            onSelect={() => parsedRoot && copyText(formatHtml(parsedRoot), MSG.copiedHtml)}
          >
            {MSG.copyHtml}
          </MenuItem>
          <MenuSeparator />
          <MenuItem disabled={!hasDiagram} onSelect={() => exportImage('png')}>
            {MSG.exportPng}
          </MenuItem>
          <MenuItem disabled={!hasDiagram} onSelect={() => exportImage('jpeg')}>
            {MSG.exportJpeg}
          </MenuItem>
          <MenuSeparator />
          <MenuItem disabled={openId === null || deleteDialog.busy} onSelect={onDeleteRequest}>
            {MSG.deleteMenu}
          </MenuItem>
        </Menu>
        <Menu label={MSG.settingsMenu}>
          <SettingsItems settings={settings} onSettingChange={onSettingChange} />
        </Menu>
        <span className={styles.grow} />
        <Menu label={MSG.sessionMenu} align="end">
          <SessionItems auth={auth} onLoginRequest={onLoginRequest} onLogout={onLogout} />
        </Menu>
      </header>

      <main className={styles.body}>
        {list.kind === 'failed' && (
          <div className={styles.banner}>
            <AlertBanner action={<Button onClick={onRetry}>{MSG.retry}</Button>}>
              {MSG.bannerFailed}
            </AlertBanner>
          </div>
        )}
        <div className={styles.panes}>
          <Card className={styles.pane}>
            <Editor
              ref={editor}
              value={content}
              onChange={onContentChange}
              onSelectionChange={setHasSelection}
              placeholder={MSG.editorPlaceholder}
              ariaLabel={MSG.editorLabel}
            />
          </Card>
          <Card className={styles.pane}>
            <MindmapView
              ref={mindmapRef}
              source={content}
              settings={settings}
              measure={measure}
              viewKey={openId ?? ''}
              onNodeClick={position => editor.current?.jumpTo(position)}
            />
          </Card>
        </div>
      </main>

      <footer role="status" className={styles.status}>
        {status.busy ? <LoadingDots size="small" /> : <Face kind="status" size={16} />}
        {status.text}
      </footer>

      <Dialog
        open={login.open}
        dismissible={!login.busy}
        onClose={onLoginClose}
        label={MSG.loginTitle}
      >
        {login.open && (
          <>
            <button
              type="button"
              className={styles.close}
              aria-label={MSG.close}
              disabled={login.busy}
              onClick={onLoginClose}
            >
              ×
            </button>
            <div className={styles.face}>
              <Face kind="happy" size={54} />
            </div>
            <h2 className={styles.loginTitle}>{MSG.loginTitle}</h2>
            <p className={styles.lead}>{MSG.loginLead}</p>
            <LoginForm
              email={loginEmail}
              onEmailChange={onLoginEmailChange}
              busy={login.busy}
              error={login.error}
              onSubmit={onLoginSubmit}
            />
          </>
        )}
      </Dialog>
      <Dialog
        open={deleteDialog.open}
        dismissible={!deleteDialog.busy}
        onClose={onDeleteClose}
        label={MSG.deleteTitle}
      >
        {deleteDialog.open && (
          <>
            <h2 className={styles.deleteTitle}>{MSG.deleteTitle}</h2>
            <p className={styles.deleteBody}>{MSG.deleteConfirm(mindmapName(content))}</p>
            {deleteDialog.error !== null && (
              <div className={styles.deleteError}>
                <AlertBanner>{deleteDialog.error}</AlertBanner>
              </div>
            )}
            <div className={styles.deleteActions}>
              <Button disabled={deleteDialog.busy} onClick={onDeleteClose}>
                {MSG.deleteCancel}
              </Button>
              <Button variant="danger" disabled={deleteDialog.busy} onClick={onDeleteConfirm}>
                {deleteDialog.busy ? MSG.deleteBusy : MSG.deleteSubmit}
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
