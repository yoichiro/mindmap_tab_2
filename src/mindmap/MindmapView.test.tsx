import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../settings/settings';
import { FONT_FAMILY } from '../ui/tokens';
import { createPanner, DRAG_THRESHOLD, isDrag, isOnScrollbar, type PanPointer } from './drag';
import type { MeasureText } from './layout';
import { createCanvasMeasurer, loadFontsFor, watchFonts } from './measure';
import { MindmapView } from './MindmapView';

const measure: MeasureText = (t, size) => t.length * size;
const HINT = '左に文字を書くと、ここにマインドマップがあらわれます';

function html(source: string, extra: Partial<Settings> = {}) {
  return renderToStaticMarkup(
    <MindmapView source={source} settings={{ ...DEFAULT_SETTINGS, ...extra }} measure={measure} />
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('MindmapView', () => {
  it('shows the hint when there is nothing to draw', () => {
    expect(html('')).toContain(HINT);
    expect(html('\tindented first line')).toContain(HINT);
    // The mouth of the face is a path too, so the face is taken out first.
    const withoutFace = html('').replace(/<svg[^>]*data-face[\s\S]*?<\/svg>/, '');
    expect(withoutFace).not.toContain('<path');
  });

  it('shows the happy face with the hint', () => {
    expect(html('')).toContain('data-face="happy"');
    expect(html('')).toContain('width="54"');
  });

  it('draws the map and names it after the first line', () => {
    const out = html('Camp\n\tTent');
    expect(out).toContain('<title>Camp</title>');
    expect(out).toContain('Tent');
    expect(out).not.toContain('左に文字を書くと');
  });

  it('applies the strike-through filter and font size from settings', () => {
    expect(html('a\n\t~~b~~', { filterStrikeThrough: true })).not.toContain('>b<');
    expect(html('a\n\t~~b~~')).toContain('>b<');
    expect(html('a\n\tb', { fontSize: 36 })).toContain('font-size="36"');
  });

  it('applies the wing mode and line colour mode from settings', () => {
    const source = 'a\n\tb\n\tc';
    expect(html(source, { wingMode: 'left' })).not.toBe(html(source, { wingMode: 'right' }));
    expect(html(source)).not.toBe(html(source, { lineColorMode: true }));
  });

  it('draws neither a map nor the hint before the canvas measurer exists', () => {
    const out = renderToStaticMarkup(<MindmapView source="" settings={DEFAULT_SETTINGS} />);
    expect(out).not.toContain(HINT);
    expect(out).not.toContain('<svg');
  });
});

describe('createCanvasMeasurer', () => {
  it('measures with the bundled font in weight 500, or 700 for bold', () => {
    const fonts: string[] = [];
    const context = {
      font: '',
      measureText(text: string) {
        fonts.push(this.font);
        return { width: text.length * 2 };
      },
    };
    const createElement = vi.fn(() => ({ getContext: () => context }));
    vi.stubGlobal('document', { createElement });
    const measurer = createCanvasMeasurer();
    expect(measurer('abc', 14, false)).toBe(6);
    expect(measurer('a', 24, true)).toBe(2);
    expect(fonts).toEqual([`500 14px ${FONT_FAMILY}`, `700 24px ${FONT_FAMILY}`]);
    expect(createElement).toHaveBeenCalledWith('canvas');
  });
});

describe('loadFontsFor', () => {
  it('loads both weights for the text', async () => {
    const load = vi.fn(() => Promise.resolve([]));
    vi.stubGlobal('document', { fonts: { load } });
    await loadFontsFor('キャンプ');
    expect(load.mock.calls).toEqual([
      [`500 16px ${FONT_FAMILY}`, 'キャンプ'],
      [`700 16px ${FONT_FAMILY}`, 'キャンプ'],
    ]);
  });

  it('waits until both weights have loaded', async () => {
    const finish: Array<() => void> = [];
    const load = () => new Promise<void>(resolve => finish.push(resolve));
    vi.stubGlobal('document', { fonts: { load } });
    let done = false;
    const pending = loadFontsFor('a').then(() => (done = true));
    finish[0]();
    await new Promise(resolve => setTimeout(resolve));
    expect(done).toBe(false);
    finish[1]();
    await pending;
    expect(done).toBe(true);
  });

  it('never rejects', async () => {
    vi.stubGlobal('document', { fonts: { load: () => Promise.reject(new Error('offline')) } });
    await expect(loadFontsFor('a')).resolves.toBeUndefined();
    vi.stubGlobal('document', {});
    await expect(loadFontsFor('a')).resolves.toBeUndefined();
  });
});

describe('watchFonts', () => {
  const tick = () => new Promise(resolve => setTimeout(resolve));

  it('reports when the fonts of the source have loaded', async () => {
    const onLoaded = vi.fn();
    const load = vi.fn(() => Promise.resolve());
    watchFonts('abc', onLoaded, load);
    expect(onLoaded).not.toHaveBeenCalled();
    await tick();
    expect(load).toHaveBeenCalledWith('abc');
    expect(onLoaded).toHaveBeenCalledTimes(1);
  });

  it('drops the result for a source that has been replaced', async () => {
    const onLoaded = vi.fn();
    const cancel = watchFonts('old', onLoaded, () => Promise.resolve());
    cancel();
    await tick();
    expect(onLoaded).not.toHaveBeenCalled();
  });
});

describe('isDrag', () => {
  it('needs a move of more than the threshold, in any direction', () => {
    expect(isDrag(0, 0)).toBe(false);
    expect(isDrag(DRAG_THRESHOLD, 0)).toBe(false);
    expect(isDrag(DRAG_THRESHOLD + 1, 0)).toBe(true);
    expect(isDrag(0, -DRAG_THRESHOLD - 1)).toBe(true);
    expect(isDrag(3, 3)).toBe(true); // diagonal distance counts
  });
});

describe('isOnScrollbar', () => {
  // A frame at (10, 20) with a 2px border and a 300 x 200 area inside the scrollbars.
  const box = {
    left: 10,
    top: 20,
    clientLeft: 2,
    clientTop: 2,
    clientWidth: 300,
    clientHeight: 200,
  };

  it('is false up to the last pixel of the scrolled area', () => {
    expect(isOnScrollbar(311, 221, box)).toBe(false);
  });

  it('is true from the vertical or the horizontal scrollbar on', () => {
    expect(isOnScrollbar(312, 100, box)).toBe(true);
    expect(isOnScrollbar(100, 222, box)).toBe(true);
  });
});

describe('createPanner', () => {
  const pointer = (extra: Partial<PanPointer> = {}): PanPointer => ({
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    buttons: 1,
    clientX: 100,
    clientY: 100,
    ...extra,
  });
  const frame = () => ({ scrollLeft: 50, scrollTop: 60 });
  const moved = pointer({ clientX: 80, clientY: 130 });

  it('swallows nothing before any press', () => {
    expect(createPanner().swallowClick(1)).toBe(false);
  });

  it('drops an unfinished press when another button goes down', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    panner.down(pointer({ button: 2, buttons: 3 }), box, false);
    expect(panner.move(moved, box)).toBe(false);
    expect(box).toEqual(frame());
  });

  it('scrolls against the pointer movement', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    expect(panner.move(moved, box)).toBe(true);
    expect(box).toEqual({ scrollLeft: 70, scrollTop: 30 });
  });

  it('keeps a small wobble a click', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    expect(panner.move(pointer({ clientX: 102 }), box)).toBe(false);
    expect(box).toEqual(frame());
    expect(panner.swallowClick(1)).toBe(false);
  });

  it('swallows only the one click that follows a drag', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    panner.move(moved, box);
    panner.end(pointer());
    expect(panner.swallowClick(1)).toBe(true);
    expect(panner.swallowClick(1)).toBe(false);
  });

  it('stays a drag when the pointer returns to where it started', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    panner.move(moved, box);
    expect(panner.move(pointer(), box)).toBe(true);
    expect(box).toEqual(frame());
    expect(panner.swallowClick(1)).toBe(true);
  });

  it('lets a keyboard click through after a drag that had no click', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    panner.move(moved, box);
    expect(panner.swallowClick(0)).toBe(false);
  });

  it('forgets an earlier drag on the next press', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    panner.move(moved, box);
    panner.down(pointer({ button: 2 }), box, false);
    expect(panner.swallowClick(1)).toBe(false);
  });

  it('does not scroll for a drag that starts on a link, but swallows its click', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, true);
    expect(panner.move(moved, box)).toBe(false);
    expect(box).toEqual(frame());
    expect(panner.swallowClick(1)).toBe(true);
  });

  it.each([
    ['another button', pointer({ button: 1 })],
    ['touch, which scrolls natively', pointer({ pointerType: 'touch' })],
  ])('ignores %s', (_, down) => {
    const panner = createPanner();
    const box = frame();
    panner.down(down, box, false);
    expect(panner.move(moved, box)).toBe(false);
    expect(box).toEqual(frame());
  });

  it('ignores moves of another pointer', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    expect(panner.move({ ...moved, pointerId: 2 }, box)).toBe(false);
    panner.end(pointer({ pointerId: 2 }));
    expect(panner.move(moved, box)).toBe(true);
  });

  it('stops at the release of the pointer', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    panner.end(pointer());
    expect(panner.move(moved, box)).toBe(false);
  });

  it('stops when the button was released where no event reached it', () => {
    const panner = createPanner();
    const box = frame();
    panner.down(pointer(), box, false);
    expect(panner.move({ ...moved, buttons: 0 }, box)).toBe(false);
    expect(panner.move(moved, box)).toBe(false);
    expect(box).toEqual(frame());
  });
});
