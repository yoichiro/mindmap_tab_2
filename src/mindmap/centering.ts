// Decides when the map frame scrolls to the centre node, kept free of React and the DOM.
import type { Scrollable } from './drag';

interface Size {
  width: number;
  height: number;
}

export interface Scroll {
  scrollLeft: number;
  scrollTop: number;
}

const clamp = (value: number, max: number): number => Math.max(0, Math.min(value, max));

/** The scroll position that puts the node at the centre of the frame, as far as it can go. */
export function centerScroll(
  node: Size & { x: number; y: number },
  layout: Size,
  frame: Size
): Scroll {
  return {
    scrollLeft: clamp(node.x + node.width / 2 - frame.width / 2, layout.width - frame.width),
    scrollTop: clamp(node.y + node.height / 2 - frame.height / 2, layout.height - frame.height),
  };
}

export interface CenterView {
  /** Whether a map is on screen. */
  drawable: boolean;
  viewKey: string | undefined;
  /** Everything typed or set that shapes the map. */
  content: string;
  /** Whether the map has been measured with the loaded fonts. */
  fontsReady: boolean;
}

export function createCenterer() {
  let shown: { viewKey: string | undefined } | null = null;
  // Set while a view centred with fallback fonts waits for the real ones.
  let pending: (Scroll & { content: string }) | null = null;

  return {
    sync(view: CenterView, frame: Scrollable, target: () => Scroll): void {
      if (!view.drawable) {
        shown = null;
        return;
      }
      if (!shown || shown.viewKey !== view.viewKey) {
        shown = { viewKey: view.viewKey };
        Object.assign(frame, target());
        // Read back: the browser may round the position.
        const { scrollLeft, scrollTop } = frame;
        pending = view.fontsReady ? null : { content: view.content, scrollLeft, scrollTop };
        return;
      }
      if (!pending) return;
      const untouched =
        pending.content === view.content &&
        pending.scrollLeft === frame.scrollLeft &&
        pending.scrollTop === frame.scrollTop;
      if (untouched && !view.fontsReady) return;
      if (untouched) Object.assign(frame, target());
      pending = null;
    },
  };
}
