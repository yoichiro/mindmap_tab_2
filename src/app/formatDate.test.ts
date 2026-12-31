import { describe, expect, it } from 'vitest';
import { formatDateTime } from './formatDate';

describe('formatDateTime', () => {
  it('pads and omits seconds', () => {
    expect(formatDateTime(new Date(2026, 10, 3, 21, 5, 59).getTime())).toBe('2026/11/03 21:05');
    expect(formatDateTime(new Date(2026, 0, 9, 8, 0).getTime())).toBe('2026/01/09 08:00');
  });

  it('keeps two digit fields as they are and uses a 24 hour clock at both ends of the day', () => {
    expect(formatDateTime(new Date(2026, 11, 31, 23, 59).getTime())).toBe('2026/12/31 23:59');
    expect(formatDateTime(new Date(2026, 9, 10, 0, 10).getTime())).toBe('2026/10/10 00:10');
  });
});
