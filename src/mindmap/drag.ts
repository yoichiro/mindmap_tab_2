// Drag-to-pan rules for the map frame, kept free of React and the DOM.

/** A pointer that moved no further than this is still a click. */
export const DRAG_THRESHOLD = 4;

export const isDrag = (dx: number, dy: number): boolean => Math.hypot(dx, dy) > DRAG_THRESHOLD;

export interface FrameBox {
  left: number;
  top: number;
  clientLeft: number;
  clientTop: number;
  clientWidth: number;
  clientHeight: number;
}

/** Whether a viewport point inside the frame lies on one of its scrollbars. */
export const isOnScrollbar = (x: number, y: number, box: FrameBox): boolean =>
  x - box.left - box.clientLeft >= box.clientWidth ||
  y - box.top - box.clientTop >= box.clientHeight;

export interface PanPointer {
  pointerId: number;
  pointerType: string;
  button: number;
  buttons: number;
  clientX: number;
  clientY: number;
}

export interface Scrollable {
  scrollLeft: number;
  scrollTop: number;
}

interface Press {
  pointerId: number;
  x: number;
  y: number;
  left: number;
  top: number;
  onLink: boolean;
}

export function createPanner() {
  let press: Press | null = null;
  let dragged = false;

  return {
    down(pointer: PanPointer, frame: Scrollable, onLink: boolean): void {
      dragged = false;
      press = null;
      // Touch already scrolls the frame natively.
      if (pointer.button !== 0 || pointer.pointerType === 'touch') return;
      press = {
        pointerId: pointer.pointerId,
        x: pointer.clientX,
        y: pointer.clientY,
        left: frame.scrollLeft,
        top: frame.scrollTop,
        onLink,
      };
    },

    /** Scrolls the frame and returns true while the pointer is panning it. */
    move(pointer: PanPointer, frame: Scrollable): boolean {
      if (!press || pointer.pointerId !== press.pointerId) return false;
      // The primary button can be released where no event reaches the frame.
      if ((pointer.buttons & 1) === 0) {
        press = null;
        return false;
      }
      const dx = pointer.clientX - press.x;
      const dy = pointer.clientY - press.y;
      dragged = dragged || isDrag(dx, dy);
      if (!dragged || press.onLink) return false;
      frame.scrollLeft = press.left - dx;
      frame.scrollTop = press.top - dy;
      return true;
    },

    end(pointer: PanPointer): void {
      if (press?.pointerId === pointer.pointerId) press = null;
    },

    /**
     * Whether the click being handled ends a drag. detail is the click count of
     * the event, which is 0 for a click made with the keyboard.
     */
    swallowClick(detail: number): boolean {
      const swallow = dragged && detail > 0;
      dragged = false;
      return swallow;
    },
  };
}
