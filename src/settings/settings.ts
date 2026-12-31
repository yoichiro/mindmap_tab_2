// Read-only access to the user settings, stored under the same localStorage keys
// and formats as the original extension.
import type { WingMode } from '../mindmap/layout';

export interface Settings {
  fontSize: number;
  wingMode: WingMode;
  lineColorMode: boolean;
  filterStrikeThrough: boolean;
}

export const FONT_SIZES = [10, 12, 14, 16, 18, 24, 36] as const;

export const DEFAULT_SETTINGS: Settings = {
  fontSize: 14,
  wingMode: 'both',
  lineColorMode: false,
  filterStrikeThrough: false,
};

export function readSettings(storage: Pick<Storage, 'getItem'>): Settings {
  // Storage access may throw (blocked storage); treat that like a missing key.
  const read = (key: keyof Settings): string | null => {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };

  const fontSize = Number(read('fontSize'));
  const wingMode = read('wingMode');

  return {
    fontSize: (FONT_SIZES as readonly number[]).includes(fontSize)
      ? fontSize
      : DEFAULT_SETTINGS.fontSize,
    wingMode: wingMode === 'left' || wingMode === 'right' ? wingMode : DEFAULT_SETTINGS.wingMode,
    // Both flags are off by default, so only the exact string 'true' changes anything.
    lineColorMode: read('lineColorMode') === 'true',
    filterStrikeThrough: read('filterStrikeThrough') === 'true',
  };
}
