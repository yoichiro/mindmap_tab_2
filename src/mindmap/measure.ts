// Text measurement on an offscreen canvas, and loading of the bundled font.
import { FONT_FAMILY } from '../ui/tokens';
import type { MeasureText } from './layout';

const REGULAR = 500;
const BOLD = 700;
// The size does not influence which font files are loaded.
const LOAD_SIZE = 16;

const font = (weight: number, size: number) => `${weight} ${size}px ${FONT_FAMILY}`;

export function createCanvasMeasurer(): MeasureText {
  const context = document.createElement('canvas').getContext('2d')!;
  return (text, fontSizePx, bold) => {
    context.font = font(bold ? BOLD : REGULAR, fontSizePx);
    return context.measureText(text).width;
  };
}

/** Loads the font files that cover the text. A failure leaves the fallback font in place. */
export async function loadFontsFor(text: string): Promise<void> {
  try {
    await Promise.all(
      [REGULAR, BOLD].map(weight => document.fonts.load(font(weight, LOAD_SIZE), text))
    );
  } catch {
    // Nothing to do: the map stays usable with the fallback font.
  }
}

/** Calls onLoaded once the fonts for the source are ready, unless cancelled first. */
export function watchFonts(
  source: string,
  onLoaded: () => void,
  load: (text: string) => Promise<void> = loadFontsFor
): () => void {
  let current = true;
  void load(source).then(() => {
    if (current) onLoaded();
  });
  return () => {
    current = false;
  };
}
