import { describe, expect, it } from 'vitest';
import { centerScroll, createCenterer, type CenterView } from './centering';

describe('centerScroll', () => {
  const layout = { width: 1000, height: 800 };
  const frame = { width: 300, height: 200 };
  const node = (x: number, y: number) => ({ x, y, width: 100, height: 40 });

  it('puts the centre of the node at the centre of the frame', () => {
    expect(centerScroll(node(400, 500), layout, frame)).toEqual({
      scrollLeft: 300,
      scrollTop: 420,
    });
  });

  it('does not scroll before the start', () => {
    expect(centerScroll(node(10, 10), layout, frame)).toEqual({ scrollLeft: 0, scrollTop: 0 });
  });

  it('does not scroll past the end', () => {
    expect(centerScroll(node(890, 750), layout, frame)).toEqual({
      scrollLeft: 700,
      scrollTop: 600,
    });
  });

  it('leaves a map smaller than the frame at 0', () => {
    expect(centerScroll(node(100, 80), { width: 250, height: 150 }, frame)).toEqual({
      scrollLeft: 0,
      scrollTop: 0,
    });
  });
});

describe('createCenterer', () => {
  const view = (extra: Partial<CenterView> = {}): CenterView => ({
    drawable: true,
    viewKey: 'a',
    content: 'text',
    fontsReady: true,
    ...extra,
  });

  function setup() {
    const centerer = createCenterer();
    const frame = { scrollLeft: 0, scrollTop: 0 };
    let target = { scrollLeft: 30, scrollTop: 40 };
    return {
      frame,
      retarget: (scrollLeft: number, scrollTop: number) => (target = { scrollLeft, scrollTop }),
      sync: (extra: Partial<CenterView> = {}) => centerer.sync(view(extra), frame, () => target),
    };
  }

  it('centres the first drawable view', () => {
    const t = setup();
    t.sync();
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
  });

  it('centres only once when the fonts are already loaded', () => {
    const t = setup();
    t.sync();
    t.retarget(70, 80);
    t.sync();
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
  });

  it('is done after the fonts arrived, even if the position did not change', () => {
    const t = setup();
    t.sync({ fontsReady: false });
    t.sync();
    t.retarget(70, 80);
    t.sync();
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
  });

  it('does nothing while there is nothing to draw', () => {
    const t = setup();
    t.sync({ drawable: false });
    expect(t.frame).toEqual({ scrollLeft: 0, scrollTop: 0 });
  });

  it('never follows changes of the content', () => {
    const t = setup();
    t.sync();
    t.retarget(70, 80);
    t.sync({ content: 'more text' });
    t.sync();
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
  });

  it('centres again when the view key changes', () => {
    const t = setup();
    t.sync();
    t.retarget(70, 80);
    t.sync({ viewKey: 'b' });
    expect(t.frame).toEqual({ scrollLeft: 70, scrollTop: 80 });
  });

  it('centres again after the hint was shown', () => {
    const t = setup();
    t.sync();
    t.retarget(70, 80);
    t.sync({ drawable: false });
    t.sync();
    expect(t.frame).toEqual({ scrollLeft: 70, scrollTop: 80 });
  });

  it('centres again once the fonts of the first view have loaded, only once', () => {
    const t = setup();
    t.sync({ fontsReady: false });
    t.retarget(70, 80);
    t.sync({ fontsReady: false });
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
    t.sync();
    expect(t.frame).toEqual({ scrollLeft: 70, scrollTop: 80 });
    t.retarget(90, 95);
    t.sync();
    expect(t.frame).toEqual({ scrollLeft: 70, scrollTop: 80 });
  });

  it.each([
    ['left', { scrollLeft: 5, scrollTop: 40 }],
    ['top', { scrollLeft: 30, scrollTop: 5 }],
  ])('keeps a view the user has moved (%s) while the fonts were loading', (_, moved) => {
    const t = setup();
    t.sync({ fontsReady: false });
    Object.assign(t.frame, moved);
    t.retarget(70, 80);
    t.sync();
    expect(t.frame).toEqual(moved);
  });

  it('does not centre again if the content changed while the fonts were loading', () => {
    const t = setup();
    t.sync({ fontsReady: false });
    t.retarget(70, 80);
    t.sync({ fontsReady: false, content: 'typed' });
    t.sync({ content: 'typed' });
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
  });

  it('centres when a hidden frame becomes visible again', () => {
    const t = setup();
    t.sync({ drawable: false, viewKey: 'hidden-map' });
    expect(t.frame).toEqual({ scrollLeft: 0, scrollTop: 0 });
    t.sync({ drawable: true, viewKey: 'hidden-map' });
    expect(t.frame).toEqual({ scrollLeft: 30, scrollTop: 40 });
  });
});
