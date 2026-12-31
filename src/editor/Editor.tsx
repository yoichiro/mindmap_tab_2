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
  revealScroll,
  selectionInsertion,
  toTextareaOffset,
  toTextareaText,
} from './editorLogic';
import {
  lineIndentLevels,
  newlineReplacement,
  offsetToLine,
  outdentReplacement,
  Replacement,
  tabReplacement,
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

// Must match the line height and top padding in Editor.module.css.
const LINE_HEIGHT = 25;
const PADDING_TOP = 10;
// Room kept around the caret when jumping to a position.
const REVEAL_MARGIN = 20;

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

        const lines = input.value.slice(0, offset).split('\n');
        const { measure } = textMeasurer(input);
        const x = columnX(lines[lines.length - 1], measure, measure('    '));
        input.scrollTop = revealScroll(
          (lines.length - 1) * LINE_HEIGHT,
          LINE_HEIGHT + 2 * PADDING_TOP,
          input.scrollTop,
          input.clientHeight
        );
        // Measured from the left edge, so the line start stays visible whenever the caret fits.
        input.scrollLeft = revealScroll(
          Math.max(0, x - REVEAL_MARGIN),
          2 * REVEAL_MARGIN,
          0,
          input.clientWidth
        );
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
