// The whole screen, drawn from the app state. It knows nothing about where the data comes from.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { todayDate, type CalendarDate } from '../calendar/calendar';
import { mindmapName } from '../data/mindmap';
import { Editor, type EditorHandle } from '../editor/Editor';
import { wrapLines } from '../editor/textOps';
import {
  DEFAULT_LAYOUT,
  LAYOUT_PRESETS,
  MAX_RATIO,
  MIN_RATIO,
  STEP_RATIO,
  activePreset,
  clampRatio,
  gridFractions,
  presetLayout,
  ratioFromPointer,
  stepRatio,
  type Layout,
  type LayoutPreset,
} from '../layout/layout';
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
import { LoadingDots } from '../ui/LoadingDots';
import { Menu, MenuHeading, MenuItem, MenuSearch, MenuSeparator } from '../ui/Menu';
import { useBrowserLayoutEffect } from '../ui/useBrowserLayoutEffect';
import { AuthDialog } from './AuthDialog';
import { CalendarDialog } from './CalendarDialog';
import type { AppState, AuthDialogMode } from './appState';
import { formatDateTime } from './formatDate';
import { filterMindmaps } from './historySearch';
import { MSG } from './messages';
import styles from './AppView.module.css';

interface PaneFractionsProps {
  target: RefObject<HTMLDivElement | null>;
  anchor: RefObject<HTMLDivElement | null>;
  isSplit: boolean;
  ratio: number;
}

// Placed after the editor Card (so anchor.current is attached on initial mount before
// panesRef.current) and before the mindmap Card (so centering reads the new width).
function PaneFractions({ target, anchor, isSplit, ratio }: PaneFractionsProps) {
  useBrowserLayoutEffect(() => {
    const el = target.current ?? anchor.current?.parentElement;
    if (!el || !isSplit) return;
    const { editor: edFr, map: mapFr } = gridFractions(ratio);
    el.style.setProperty('--mm-editor-fr', edFr);
    el.style.setProperty('--mm-map-fr', mapFr);
  }, [target, anchor, isSplit, ratio]);
  return null;
}

function paneContentBox(el: HTMLElement): { left: number; width: number } {
  const rect = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const padLeft = Number.parseFloat(style.paddingLeft) || 0;
  const padRight = Number.parseFloat(style.paddingRight) || 0;
  return {
    left: rect.left + padLeft,
    width: Math.max(0, rect.width - padLeft - padRight),
  };
}

export interface AppViewProps {
  state: AppState;
  settings: Settings;
  layout: Layout;
  measure?: MeasureText;
  onSettingChange: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  onLayoutChange: (layout: Layout) => void;
  onContentChange: (content: string) => void;
  onOpenMindmap: (id: string) => void;
  onRetry: () => void;
  onLoginRequest: () => void;
  onLoginClose: () => void;
  onLoginEmailChange: (email: string) => void;
  onLoginModeChange: (mode: AuthDialogMode) => void;
  onLoginSubmit: (email: string, password: string) => void;
  onSignUpSubmit: (email: string, password: string, confirmPassword: string) => void;
  onPasswordResetSubmit: (email: string) => void;
  onLogout: () => void;
  onNewMindmap: () => void;
  onDeleteRequest: () => void;
  onDeleteClose: () => void;
  onDeleteConfirm: () => void;
  onCalendarOpen: () => void;
  onCalendarClose: () => void;
  calendarToday?: CalendarDate;
  onNotify: (text: string) => void;
}

interface HistoryItemsProps {
  list: AppState['list'];
  query: string;
  openId: string | null;
  onSelect: (id: string) => void;
}

function HistoryItems({ list, query, openId, onSelect }: HistoryItemsProps) {
  if (list.kind === 'loaded' && list.items.length > 0) {
    const filtered = filterMindmaps(list.items, query);
    if (filtered.length === 0) {
      return <MenuHeading>{MSG.historyNoMatches}</MenuHeading>;
    }
    return (
      <>
        {filtered.map(({ id, content, created }) => (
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

const LAYOUT_LABELS: Record<LayoutPreset, string> = {
  focusMindmap: MSG.layoutFocusMindmap,
  focusText: MSG.layoutFocusText,
  mindmapOnly: MSG.layoutMindmapOnly,
  textOnly: MSG.layoutTextOnly,
};

function LayoutItems({
  active,
  onSelect,
}: {
  active: LayoutPreset | null;
  onSelect: (preset: LayoutPreset) => void;
}) {
  return (
    <>
      {LAYOUT_PRESETS.map(preset => (
        <MenuItem key={preset} selected={active === preset} onSelect={() => onSelect(preset)}>
          {LAYOUT_LABELS[preset]}
        </MenuItem>
      ))}
    </>
  );
}

function LayoutIcon({ preset }: { preset: LayoutPreset }) {
  return (
    <svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="14" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      {preset === 'focusMindmap' && (
        <>
          <line x1="6" y1="1" x2="6" y2="11" stroke="currentColor" strokeWidth="1.5" />
          <rect
            x="6.75"
            y="1.75"
            width="7.5"
            height="8.5"
            rx="1"
            fill="currentColor"
            opacity="0.35"
          />
        </>
      )}
      {preset === 'focusText' && (
        <>
          <line x1="10" y1="1" x2="10" y2="11" stroke="currentColor" strokeWidth="1.5" />
          <rect
            x="1.75"
            y="1.75"
            width="7.5"
            height="8.5"
            rx="1"
            fill="currentColor"
            opacity="0.35"
          />
        </>
      )}
      {preset === 'mindmapOnly' && (
        <>
          <circle cx="5" cy="6" r="1.4" fill="currentColor" />
          <circle cx="10.5" cy="4" r="1.3" fill="currentColor" />
          <circle cx="10.5" cy="8" r="1.3" fill="currentColor" />
          <line x1="6" y1="5.5" x2="9.5" y2="4.2" stroke="currentColor" strokeWidth="1.2" />
          <line x1="6" y1="6.5" x2="9.5" y2="7.8" stroke="currentColor" strokeWidth="1.2" />
        </>
      )}
      {preset === 'textOnly' && (
        <>
          <line
            x1="3.5"
            y1="4"
            x2="10.5"
            y2="4"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <line
            x1="3.5"
            y1="6"
            x2="12.5"
            y2="6"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <line
            x1="3.5"
            y1="8"
            x2="9"
            y2="8"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true">
      <rect x="1" y="2" width="14" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <line x1="1" y1="5" x2="15" y2="5" stroke="currentColor" strokeWidth="1.3" />
      <line x1="5" y1="1" x2="5" y2="3" stroke="currentColor" strokeWidth="1.5" />
      <line x1="11" y1="1" x2="11" y2="3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function LayoutButtons({
  active,
  onSelect,
}: {
  active: LayoutPreset | null;
  onSelect: (preset: LayoutPreset) => void;
}) {
  return (
    <div className={styles.layoutButtons} role="group" aria-label={MSG.layoutMenu}>
      {LAYOUT_PRESETS.map(preset => {
        const label = LAYOUT_LABELS[preset];
        return (
          <button
            key={preset}
            type="button"
            className={styles.layoutButton}
            aria-label={label}
            title={label}
            aria-pressed={active === preset}
            onClick={() => onSelect(preset)}
          >
            <LayoutIcon preset={preset} />
          </button>
        );
      })}
    </div>
  );
}

export function AppView({
  state,
  settings,
  layout,
  measure,
  onSettingChange,
  onLayoutChange,
  onContentChange,
  onOpenMindmap,
  onRetry,
  onLoginRequest,
  onLoginClose,
  onLoginEmailChange,
  onLoginModeChange,
  onLoginSubmit,
  onSignUpSubmit,
  onPasswordResetSubmit,
  onLogout,
  onNewMindmap,
  onDeleteRequest,
  onDeleteClose,
  onDeleteConfirm,
  onCalendarOpen,
  onCalendarClose,
  calendarToday,
  onNotify,
}: AppViewProps) {
  const { auth, list, openId, content, status, login, loginEmail, deleteDialog, calendarOpen } =
    state;
  const { autoOpens } = state;
  const editor = useRef<EditorHandle>(null);
  const mindmapRef = useRef<MindmapViewHandle>(null);
  const [selections, setSelections] = useState(0);
  const [focusRequests, setFocusRequests] = useState(0);
  const [hasSelection, setHasSelection] = useState(false);
  const panesRef = useRef<HTMLDivElement>(null);
  const editorCardRef = useRef<HTMLDivElement>(null);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const dragRatioRef = useRef<number | null>(null);
  const active = activePreset(layout);
  const isSplit = layout.kind === 'split';
  const mindmapVisible = layout.kind !== 'textOnly';
  const effectiveRatio = isSplit
    ? (dragRatio ?? layout.ratio)
    : DEFAULT_LAYOUT.kind === 'split'
      ? DEFAULT_LAYOUT.ratio
      : 1 / 3;

  useEffect(() => {
    if (!isSplit) {
      dragRatioRef.current = null;
      setDragRatio(null);
    }
  }, [isSplit]);

  const [jumpRequest, setJumpRequest] = useState<{ position: number; seq: number } | null>(null);
  useEffect(() => {
    if (jumpRequest) editor.current?.jumpTo(jumpRequest.position);
  }, [jumpRequest]);
  const handleSelectCalendarEvent = (position: number) => {
    onCalendarClose();
    if (layout.kind === 'mindmapOnly') onLayoutChange(presetLayout('focusMindmap'));
    setJumpRequest(current => ({ position, seq: (current?.seq ?? 0) + 1 }));
  };

  const mindmapElement = useMemo(
    () => (
      <MindmapView
        ref={mindmapRef}
        source={content}
        settings={settings}
        measure={measure}
        viewKey={openId ?? ''}
        visible={mindmapVisible}
        onNodeClick={position => editor.current?.jumpTo(position)}
      />
    ),
    [content, settings, measure, openId, mindmapVisible]
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !isSplit) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRatioRef.current = layout.ratio;
    setDragRatio(layout.ratio);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRatioRef.current === null || !panesRef.current) return;
    const box = paneContentBox(panesRef.current);
    const next = ratioFromPointer(
      event.clientX,
      box.left,
      box.width,
      event.currentTarget.getBoundingClientRect().width
    );
    if (next !== null) {
      dragRatioRef.current = next;
      setDragRatio(next);
    }
  };

  const handlePointerUp = () => {
    const final = dragRatioRef.current;
    if (final === null) return;
    dragRatioRef.current = null;
    setDragRatio(null);
    onLayoutChange({ kind: 'split', ratio: final });
  };

  const handlePointerCancel = () => {
    dragRatioRef.current = null;
    setDragRatio(null);
  };

  const handleResizerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const panesEl = panesRef.current;
    const availableWidth = panesEl
      ? paneContentBox(panesEl).width - event.currentTarget.getBoundingClientRect().width
      : undefined;
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        onLayoutChange({
          kind: 'split',
          ratio: stepRatio(effectiveRatio, -STEP_RATIO, availableWidth),
        });
        break;
      case 'ArrowRight':
        event.preventDefault();
        onLayoutChange({
          kind: 'split',
          ratio: stepRatio(effectiveRatio, STEP_RATIO, availableWidth),
        });
        break;
      case 'Home':
        event.preventDefault();
        onLayoutChange({ kind: 'split', ratio: clampRatio(MIN_RATIO, availableWidth) });
        break;
      case 'End':
        event.preventDefault();
        onLayoutChange({ kind: 'split', ratio: clampRatio(MAX_RATIO, availableWidth) });
        break;
      case 'Enter':
        event.preventDefault();
        onLayoutChange(presetLayout('focusMindmap'));
        break;
    }
  };
  const [historyQuery, setHistoryQuery] = useState('');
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
        <h1 className={styles.title}>{MSG.appName}</h1>
        <Menu
          label={MSG.historyMenu}
          onOpenChange={open => {
            if (!open) setHistoryQuery('');
          }}
        >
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
          {list.kind === 'loaded' && list.items.length > 0 && (
            <MenuSearch
              value={historyQuery}
              onChange={setHistoryQuery}
              placeholder={MSG.historySearchPlaceholder}
              label={MSG.historySearchLabel}
            />
          )}
          <HistoryItems
            list={list}
            query={historyQuery}
            openId={openId}
            onSelect={selectMindmap}
          />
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
        <Menu label={MSG.layoutMenu}>
          <LayoutItems active={active} onSelect={preset => onLayoutChange(presetLayout(preset))} />
          <MenuSeparator />
          <MenuItem onSelect={onCalendarOpen}>{MSG.calendarView}</MenuItem>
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
        <div
          ref={panesRef}
          className={[
            styles.panes,
            !isSplit && styles.panesSingle,
            dragRatio !== null && styles.panesDragging,
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <Card
            ref={editorCardRef}
            className={
              layout.kind === 'mindmapOnly' ? `${styles.pane} ${styles.hidden}` : styles.pane
            }
          >
            <Editor
              ref={editor}
              value={content}
              onChange={onContentChange}
              onSelectionChange={setHasSelection}
              placeholder={MSG.editorPlaceholder}
              ariaLabel={MSG.editorLabel}
            />
          </Card>
          <PaneFractions
            target={panesRef}
            anchor={editorCardRef}
            isSplit={isSplit}
            ratio={effectiveRatio}
          />
          {isSplit && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={MSG.layoutResize}
              tabIndex={0}
              aria-valuemin={Math.round(MIN_RATIO * 100)}
              aria-valuemax={Math.round(MAX_RATIO * 100)}
              aria-valuenow={Math.round(effectiveRatio * 100)}
              className={
                dragRatio !== null ? `${styles.resizer} ${styles.resizerActive}` : styles.resizer
              }
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onDoubleClick={() => onLayoutChange(presetLayout('focusMindmap'))}
              onKeyDown={handleResizerKeyDown}
            >
              <span className={styles.resizerGrip} aria-hidden="true" />
            </div>
          )}
          <Card
            className={layout.kind === 'textOnly' ? `${styles.pane} ${styles.hidden}` : styles.pane}
          >
            {mindmapElement}
          </Card>
        </div>
      </main>

      <footer className={styles.status}>
        <span role="status" className={styles.statusText}>
          {status.busy && <LoadingDots size="small" />}
          {status.text}
        </span>
        <div className={styles.statusRight}>
          <button
            type="button"
            className={styles.layoutButton}
            aria-label={MSG.calendarView}
            title={MSG.calendarView}
            onClick={onCalendarOpen}
          >
            <CalendarIcon />
          </button>
          <LayoutButtons
            active={active}
            onSelect={preset => onLayoutChange(presetLayout(preset))}
          />
        </div>
      </footer>

      <AuthDialog
        login={login}
        email={loginEmail}
        onEmailChange={onLoginEmailChange}
        onModeChange={onLoginModeChange}
        onClose={onLoginClose}
        onLoginSubmit={onLoginSubmit}
        onSignUpSubmit={onSignUpSubmit}
        onPasswordResetSubmit={onPasswordResetSubmit}
      />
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
      <CalendarDialog
        open={calendarOpen}
        root={parsedRoot}
        today={calendarToday ?? todayDate()}
        onClose={onCalendarClose}
        onSelectEvent={handleSelectCalendarEvent}
      />
    </div>
  );
}
