import { afterEach, describe, expect, it, vi } from 'vitest';
import { FONT_FAMILY } from '../ui/tokens';
import { createCanvasMeasurer, loadFontsFor, watchFonts } from './measure';

afterEach(() => vi.unstubAllGlobals());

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
