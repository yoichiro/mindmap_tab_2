// A native <textarea> with line numbers, an active line band and indent guides behind it.
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  changesText,
  columnX,
  keyAction,
  LINE_HEIGHT,
  PADDING_TOP,
  revealCaret,
  selectionInsertion,
  toTextareaOffset,
  toTextareaText,
  type Scroll,
} from './editorLogic';
import {
  lineIndentLevels,
  newlineReplacement,
  offsetToLine,
  outdentReplacement,
  tabReplacement,
  type Replacement,
} from './textOps';
import styles from './Editor.module.css';

export interface EditorHandle {
  focus(): void;
  jumpTo(position: number): void;
  getSelectedText(): string;
  replaceSelection(text: string): void;
}

export interface EditorProps {
  value: string;
  onChange: (value: string) => void;
  onSelectionChange?: (hasSelection: boolean) => void;
  placeholder?: string;
  ariaLabel: string;
}

const OPERATIONS = {
  tab: tabReplacement,
  outdent: outdentReplacement,
  newline: newlineReplacement,
};

// The server renderer (used by the tests) warns about layout effects.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Width of a text in the textarea's font. */
function textMeasurer(element: HTMLTextAreaElement) {
  const context = document.createElement('canvas').getContext('2d');
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(element);
  const font = `${fontWeight} ${fontSize} ${fontFamily}`;
  if (context) {
    context.font = font;
  }
  return { font, measure: (text: string) => context?.measureText(text).width ?? 0 };
}

/** Where the caret is in the text, or null while a range is selected. */
function caretPosition(input: HTMLTextAreaElement) {
  const { value, selectionStart, selectionEnd } = input;
  if (selectionStart !== selectionEnd) {
    return null;
  }
  const lines = value.slice(0, selectionStart).split('\n');
  const { measure } = textMeasurer(input);
  const x = columnX(lines[lines.length - 1], measure, measure('    '));
  return { line: lines.length - 1, x };
}

/** Scrolls the textarea from the given position so that its caret shows. */
function showCaret(input: HTMLTextAreaElement, from: Scroll) {
  const view = { ...from, width: input.clientWidth, height: input.clientHeight };
  const { scrollTop, scrollLeft } = revealCaret(caretPosition(input), view);
  input.scrollTop = scrollTop;
  input.scrollLeft = scrollLeft;
}

export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(
  { value, onChange, onSelectionChange, placeholder, ariaLabel },
  ref
) {
  // A textarea turns every line end into LF; doing it here keeps React from rewriting the value.
  const text = useMemo(() => toTextareaText(value), [value]);
  const levels = useMemo(() => lineIndentLevels(text), [text]);
  const [activeLine, setActiveLine] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const numbersRef = useRef<HTMLDivElement>(null);
  const guidesRef = useRef<HTMLDivElement>(null);
  const escapedRef = useRef(false);
  const hasSelectionRef = useRef(false);

  /** Moves the decoration layers to where the textarea is scrolled. */
  const place = useCallback(() => {
    const input = inputRef.current;
    if (!input || !bandRef.current || !numbersRef.current || !guidesRef.current) {
      return;
    }
    const { scrollTop, scrollLeft, value: current, selectionStart } = input;
    const bandTop = PADDING_TOP + offsetToLine(current, selectionStart) * LINE_HEIGHT - scrollTop;
    bandRef.current.style.transform = `translateY(${bandTop}px)`;
    numbersRef.current.style.transform = `translateY(${-scrollTop}px)`;
    guidesRef.current.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
  }, []);

  /** Reads the caret and selection of the textarea into the decoration and the listener. */
  const sync = useCallback(() => {
    const input = inputRef.current;
    if (!input) {
      return;
    }
    setActiveLine(offsetToLine(input.value, input.selectionStart));
    place();
    const hasSelection = input.selectionStart !== input.selectionEnd;
    if (hasSelection !== hasSelectionRef.current) {
      hasSelectionRef.current = hasSelection;
      onSelectionChange?.(hasSelection);
    }
  }, [place, onSelectionChange]);

  useBrowserLayoutEffect(sync, [sync, text]);

  useEffect(() => {
    const handle = () => {
      if (document.activeElement === inputRef.current) {
        sync();
      }
    };
    document.addEventListener('selectionchange', handle);
    return () => document.removeEventListener('selectionchange', handle);
  }, [sync]);

  // One indent level is as wide as four spaces in the loaded font.
  useEffect(() => {
    const measureIndent = () => {
      const input = inputRef.current;
      if (input) {
        const width = textMeasurer(input).measure('    ');
        rootRef.current?.style.setProperty('--editor-indent', `${width}px`);
      }
    };
    measureIndent();
    const input = inputRef.current;
    if (input) {
      document.fonts.load(textMeasurer(input).font, ' ').then(measureIndent, measureIndent);
    }
    document.fonts.addEventListener('loadingdone', measureIndent);
    return () => document.fonts.removeEventListener('loadingdone', measureIndent);
  }, []);

  /** Edits through execCommand so that the change joins the native undo history. */
  const apply = useCallback(
    ({ from, to, text: insert, selectionStart, selectionEnd }: Replacement) => {
      const input = inputRef.current;
      if (!input || !changesText(input.value, { from, to, text: insert })) {
        return;
      }
      input.focus();
      const before = { scrollTop: input.scrollTop, scrollLeft: input.scrollLeft };
      input.setSelectionRange(from, to);
      // insertText with an empty string does nothing, so removing needs its own command.
      const done = insert
        ? document.execCommand('insertText', false, insert)
        : document.execCommand('delete');
      if (!done) {
        input.setRangeText(insert, from, to);
        onChange(input.value);
      }
      input.setSelectionRange(selectionStart, selectionEnd);
      // A command does not follow the caret the way a native key press does.
      showCaret(input, before);
      sync();
    },
    [onChange, sync]
  );

  useImperativeHandle(
    ref,
    () => ({
      focus: () => inputRef.current?.focus(),
      jumpTo(position) {
        const input = inputRef.current;
        if (!input) {
          return;
        }
        const offset = Math.min(toTextareaOffset(value, position), input.value.length);
        input.focus({ preventScroll: true });
        input.setSelectionRange(offset, offset);

        // Starting from the left edge keeps the line start visible whenever the caret fits.
        showCaret(input, { scrollTop: input.scrollTop, scrollLeft: 0 });
        sync();
      },
      getSelectedText() {
        const input = inputRef.current;
        return input ? input.value.slice(input.selectionStart, input.selectionEnd) : '';
      },
      replaceSelection(insert) {
        const input = inputRef.current;
        if (input) {
          apply(selectionInsertion(input.selectionStart, input.selectionEnd, insert));
        }
      },
    }),
    [value, apply, sync]
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const { key, keyCode, shiftKey, ctrlKey, altKey, metaKey } = event;
    const { action, escaped } = keyAction(
      {
        key,
        keyCode,
        shiftKey,
        ctrlKey,
        altKey,
        metaKey,
        isComposing: event.nativeEvent.isComposing,
      },
      escapedRef.current
    );
    escapedRef.current = escaped;
    if (!action) {
      return;
    }
    // Prevented even without an edit, so that Shift+Tab does not move the focus.
    event.preventDefault();
    const input = event.currentTarget;
    const replacement = OPERATIONS[action](input.value, input.selectionStart, input.selectionEnd);
    if (replacement) {
      apply(replacement);
    }
  };

  const forgetEscape = () => {
    escapedRef.current = false;
  };

  return (
    <div ref={rootRef} className={styles.editor}>
      <div ref={bandRef} className={styles.band} aria-hidden="true" />
      <div className={styles.gutter} aria-hidden="true">
        <div ref={numbersRef}>
          {levels.map((_, line) => (
            <div
              key={line}
              className={line === activeLine ? `${styles.number} ${styles.active}` : styles.number}
            >
              {line + 1}
            </div>
          ))}
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.guides} aria-hidden="true">
          <div ref={guidesRef}>
            {levels.map((level, line) => (
              <div key={line} className={styles.guideLine}>
                {Array.from({ length: level }, (_, i) => (
                  <span key={i} className={styles.guide} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <textarea
          ref={inputRef}
          className={styles.input}
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={text}
          wrap="off"
          spellCheck={false}
          onChange={event => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onMouseDown={forgetEscape}
          onBlur={forgetEscape}
          onScroll={place}
          onSelect={sync}
        />
      </div>
    </div>
  );
});
