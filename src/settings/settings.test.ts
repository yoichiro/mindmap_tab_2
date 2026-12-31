import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, FONT_SIZES, readSettings } from './settings';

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
    }));

  it('has the documented defaults and font sizes', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      fontSize: 14,
      wingMode: 'both',
      lineColorMode: false,
      filterStrikeThrough: false,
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
