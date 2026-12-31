import { describe, expect, it, vi } from 'vitest';
import {
  applySetting,
  DEFAULT_SETTINGS,
  FONT_SIZES,
  lazyStorage,
  pickStartupMindmap,
  readLastLoaded,
  readSettings,
  SETTING_KEYS,
  writeLastLoaded,
  writeSetting,
} from './settings';

const fake = (map: Record<string, string>): Pick<Storage, 'getItem'> => ({
  getItem: k => map[k] ?? null,
});

describe('readSettings', () => {
  it('returns defaults for empty storage', () =>
    expect(readSettings(fake({}))).toEqual(DEFAULT_SETTINGS));

  it('reads the keys the original extension wrote', () =>
    expect(
      readSettings(
        fake({
          fontSize: '18',
          wingMode: 'left',
          lineColorMode: 'true',
          filterStrikeThrough: 'true',
        })
      )
    ).toEqual({
      fontSize: 18,
      wingMode: 'left',
      lineColorMode: true,
      filterStrikeThrough: true,
      showLastMindmap: false,
    }));

  it('falls back per key on broken or out-of-range values', () =>
    expect(
      readSettings(
        fake({ fontSize: '13', wingMode: 'up', lineColorMode: '{', filterStrikeThrough: '1' })
      )
    ).toEqual(DEFAULT_SETTINGS));

  it('returns defaults when storage throws', () =>
    expect(
      readSettings({
        getItem: () => {
          throw new Error('denied');
        },
      })
    ).toEqual(DEFAULT_SETTINGS));

  it('keeps the other keys when reading one key throws', () =>
    expect(
      readSettings({
        getItem: k => {
          if (k === 'fontSize') throw new Error('denied');
          return k === 'wingMode' ? 'right' : 'true';
        },
      })
    ).toEqual({
      fontSize: 14,
      wingMode: 'right',
      lineColorMode: true,
      filterStrikeThrough: true,
      showLastMindmap: true,
    }));

  it('has the documented defaults and font sizes', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      fontSize: 14,
      wingMode: 'both',
      lineColorMode: false,
      filterStrikeThrough: false,
      showLastMindmap: false,
    });
    expect([...FONT_SIZES]).toEqual([10, 12, 14, 16, 18, 24, 36]);
  });

  it.each([10, 12, 14, 16, 18, 24, 36])('accepts font size %i', size =>
    expect(readSettings(fake({ fontSize: String(size) })).fontSize).toBe(size)
  );

  it.each([
    '9',
    '11',
    '13',
    '15',
    '17',
    '19',
    '23',
    '25',
    '35',
    '37',
    '0',
    '-18',
    '18px',
    '18.5',
    '',
  ])('rejects font size %j', raw =>
    expect(readSettings(fake({ fontSize: raw })).fontSize).toBe(14)
  );

  it.each(['both', 'left', 'right'])('accepts wing mode %s', mode =>
    expect(readSettings(fake({ wingMode: mode })).wingMode).toBe(mode)
  );

  it.each(['LEFT', 'Right', ' left', ''])('rejects wing mode %j', raw =>
    expect(readSettings(fake({ wingMode: raw })).wingMode).toBe('both')
  );

  it.each(['lineColorMode', 'filterStrikeThrough'] as const)(
    'turns %s on only for the exact string "true"',
    key => {
      expect(readSettings(fake({ [key]: 'true' }))).toEqual({ ...DEFAULT_SETTINGS, [key]: true });
      for (const raw of ['false', 'TRUE', ' true', '1', 'yes', '']) {
        expect(readSettings(fake({ [key]: raw }))[key]).toBe(false);
      }
    }
  );
});

const memory = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

const denied = (): never => {
  throw new Error('denied');
};

describe('showLastMindmap', () => {
  it('is read from the showLastMindmapMode key', () =>
    expect(readSettings(fake({ showLastMindmapMode: 'true' })).showLastMindmap).toBe(true));

  it.each<Record<string, string>>([
    { showLastMindmapMode: 'false' },
    { showLastMindmapMode: '1' },
    { showLastMindmap: 'true' },
    {},
  ])('stays off for %j', map => expect(readSettings(fake(map)).showLastMindmap).toBe(false));

  it('maps every setting to its storage key', () =>
    expect(SETTING_KEYS).toEqual({
      fontSize: 'fontSize',
      wingMode: 'wingMode',
      lineColorMode: 'lineColorMode',
      filterStrikeThrough: 'filterStrikeThrough',
      showLastMindmap: 'showLastMindmapMode',
    }));
});

describe('writeSetting', () => {
  it.each([
    ['fontSize', 24, 'fontSize', '24'],
    ['wingMode', 'left', 'wingMode', 'left'],
    ['lineColorMode', true, 'lineColorMode', 'true'],
    ['filterStrikeThrough', false, 'filterStrikeThrough', 'false'],
    ['showLastMindmap', true, 'showLastMindmapMode', 'true'],
  ] as const)('writes %s = %s', (key, value, storageKey, raw) => {
    const setItem = vi.fn();
    expect(writeSetting({ setItem }, key, value)).toBe(true);
    expect(setItem.mock.calls).toEqual([[storageKey, raw]]);
  });

  it('returns false when storage throws', () =>
    expect(writeSetting({ setItem: denied }, 'fontSize', 18)).toBe(false));

  it('round-trips through readSettings', () => {
    const storage = memory();
    writeSetting(storage, 'fontSize', 36);
    writeSetting(storage, 'wingMode', 'right');
    writeSetting(storage, 'lineColorMode', true);
    writeSetting(storage, 'filterStrikeThrough', true);
    writeSetting(storage, 'showLastMindmap', true);
    expect(readSettings(storage)).toEqual({
      fontSize: 36,
      wingMode: 'right',
      lineColorMode: true,
      filterStrikeThrough: true,
      showLastMindmap: true,
    });
  });
});

describe('applySetting', () => {
  it('returns the same object when the value is unchanged', () =>
    expect(applySetting(DEFAULT_SETTINGS, 'fontSize', 14)).toBe(DEFAULT_SETTINGS));

  it('returns a new object without touching the original', () => {
    const before = { ...DEFAULT_SETTINGS };
    const next = applySetting(before, 'fontSize', 18);
    expect(next).not.toBe(before);
    expect(next).toEqual({ ...DEFAULT_SETTINGS, fontSize: 18 });
    expect(before).toEqual(DEFAULT_SETTINGS);
  });
});

describe('readLastLoaded', () => {
  it('reads the lastLoaded key', () =>
    expect(readLastLoaded(fake({ lastLoaded: '1700000000000' }))).toBe(1700000000000));

  it.each(['', 'abc', '0', '-5', 'Infinity', 'NaN'])('returns null for %j', raw =>
    expect(readLastLoaded(fake({ lastLoaded: raw }))).toBeNull()
  );

  it('returns null when unset or when storage throws', () => {
    expect(readLastLoaded(fake({}))).toBeNull();
    expect(readLastLoaded({ getItem: denied })).toBeNull();
  });
});

describe('writeLastLoaded', () => {
  it('writes the creation time', () => {
    const setItem = vi.fn();
    writeLastLoaded({ setItem }, 1700000000000);
    expect(setItem.mock.calls).toEqual([['lastLoaded', '1700000000000']]);
  });

  it.each([0, -1, NaN])('does not write %s', created => {
    const setItem = vi.fn();
    writeLastLoaded({ setItem }, created);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('swallows storage errors', () =>
    expect(() => writeLastLoaded({ setItem: denied }, 5)).not.toThrow());
});

describe('pickStartupMindmap', () => {
  const item = (id: string, created: number) => ({ id, content: '', created, updated: 0 });
  const items = [item('a', 10), item('b', 20)];

  it('picks the mindmap created at lastLoaded', () =>
    expect(pickStartupMindmap(items, 20, true)).toBe('b'));

  it('picks nothing when disabled, unset, unmatched or empty', () => {
    expect(pickStartupMindmap(items, 20, false)).toBeNull();
    expect(pickStartupMindmap(items, null, true)).toBeNull();
    expect(pickStartupMindmap(items, 30, true)).toBeNull();
    expect(pickStartupMindmap([], 20, true)).toBeNull();
  });

  it('picks the first of several matches', () =>
    expect(pickStartupMindmap([item('a', 20), item('b', 20)], 20, true)).toBe('a'));
});

describe('lazyStorage', () => {
  it('does not resolve until used', () => {
    const resolve = vi.fn(denied);
    lazyStorage(resolve);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('lets the readers and writers absorb a throwing resolve', () => {
    const storage = lazyStorage(denied);
    expect(readSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(readLastLoaded(storage)).toBeNull();
    expect(writeSetting(storage, 'fontSize', 18)).toBe(false);
    expect(() => writeLastLoaded(storage, 5)).not.toThrow();
  });

  it('delegates to the resolved storage', () => {
    const real = memory();
    const storage = lazyStorage(() => real as unknown as Storage);
    storage.setItem('k', 'v');
    expect(real.getItem('k')).toBe('v');
    expect(storage.getItem('k')).toBe('v');
  });
});
