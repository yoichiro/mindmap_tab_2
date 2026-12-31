// Reads and writes the user settings and the last opened mindmap, stored under the
// same localStorage keys and formats as the original extension.
import type { Mindmap } from '../data/mindmap';
import type { WingMode } from '../mindmap/layout';

export interface Settings {
  fontSize: number;
  wingMode: WingMode;
  lineColorMode: boolean;
  filterStrikeThrough: boolean;
  showLastMindmap: boolean;
}

export const FONT_SIZES = [10, 12, 14, 16, 18, 24, 36] as const;

export const DEFAULT_SETTINGS: Settings = {
  fontSize: 14,
  wingMode: 'both',
  lineColorMode: false,
  filterStrikeThrough: false,
  showLastMindmap: false,
};

export const SETTING_KEYS: Record<keyof Settings, string> = {
  fontSize: 'fontSize',
  wingMode: 'wingMode',
  lineColorMode: 'lineColorMode',
  filterStrikeThrough: 'filterStrikeThrough',
  showLastMindmap: 'showLastMindmapMode',
};

// Holds the `created` time of the last opened mindmap. Not a setting.
const LAST_LOADED_KEY = 'lastLoaded';

// Storage access may throw (blocked storage); treat that like a missing key.
function readItem(storage: Pick<Storage, 'getItem'>, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(storage: Pick<Storage, 'setItem'>, key: string, value: string): boolean {
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readSettings(storage: Pick<Storage, 'getItem'>): Settings {
  const read = (key: keyof Settings): string | null => readItem(storage, SETTING_KEYS[key]);

  const fontSize = Number(read('fontSize'));
  const wingMode = read('wingMode');

  return {
    fontSize: (FONT_SIZES as readonly number[]).includes(fontSize)
      ? fontSize
      : DEFAULT_SETTINGS.fontSize,
    wingMode: wingMode === 'left' || wingMode === 'right' ? wingMode : DEFAULT_SETTINGS.wingMode,
    // All flags are off by default, so only the exact string 'true' changes anything.
    lineColorMode: read('lineColorMode') === 'true',
    filterStrikeThrough: read('filterStrikeThrough') === 'true',
    showLastMindmap: read('showLastMindmap') === 'true',
  };
}

/** Returns false when the value could not be stored. */
export function writeSetting<K extends keyof Settings>(
  storage: Pick<Storage, 'setItem'>,
  key: K,
  value: Settings[K]
): boolean {
  return writeItem(storage, SETTING_KEYS[key], String(value));
}

/** Returns the same object when the value does not change. */
export function applySetting<K extends keyof Settings>(
  settings: Settings,
  key: K,
  value: Settings[K]
): Settings {
  return settings[key] === value ? settings : { ...settings, [key]: value };
}

export function readLastLoaded(storage: Pick<Storage, 'getItem'>): number | null {
  // Number(null) and Number('') are 0, which the range check rejects.
  const created = Number(readItem(storage, LAST_LOADED_KEY));
  return Number.isFinite(created) && created > 0 ? created : null;
}

export function writeLastLoaded(storage: Pick<Storage, 'setItem'>, created: number): void {
  if (Number.isFinite(created) && created > 0) {
    writeItem(storage, LAST_LOADED_KEY, String(created));
  }
}

/** The id of the mindmap to open at startup, or null to open nothing. */
export function pickStartupMindmap(
  items: readonly Mindmap[],
  lastLoaded: number | null,
  enabled: boolean
): string | null {
  if (!enabled || lastLoaded === null) return null;
  return items.find(item => item.created === lastLoaded)?.id ?? null;
}

/**
 * Defers resolving the storage to each access, because even reading
 * `window.localStorage` may throw. The callers absorb the error.
 */
export function lazyStorage(resolve: () => Storage): Pick<Storage, 'getItem' | 'setItem'> {
  return {
    getItem: key => resolve().getItem(key),
    setItem: (key, value) => resolve().setItem(key, value),
  };
}
