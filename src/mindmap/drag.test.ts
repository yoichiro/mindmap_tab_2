import { describe, expect, it } from 'vitest';
import { createPanner, DRAG_THRESHOLD, isDrag, isOnScrollbar, type PanPointer } from './drag';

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
