import { describe, expect, it } from 'vitest';
import { exportScale, prepareExportSvg, sanitizeFilename } from './exportImage';

describe('sanitizeFilename', () => {
  it('replaces invalid filename characters and control characters with underscores', () => {
    expect(sanitizeFilename('a/b\\c:d*e?f"g<h>i|j\u0000k\u001fl')).toBe('a_b_c_d_e_f_g_h_i_j_k_l');
  });

  it('trims surrounding whitespace and trailing dots', () => {
    expect(sanitizeFilename('  my mindmap...  ')).toBe('my mindmap');
  });

  it('falls back to "mindmap" when empty after sanitization', () => {
    expect(sanitizeFilename('   ...   ')).toBe('mindmap');
    expect(sanitizeFilename('')).toBe('mindmap');
  });
});

describe('prepareExportSvg', () => {
  it('adds xmlns when missing', () => {
    const result = prepareExportSvg('<svg width="100" height="50"><g/></svg>', {
      width: 100,
      height: 50,
    });
    expect(result).toContain('xmlns="http://www.w3.org/2000/svg"');
  });

  it('does not duplicate xmlns when already present', () => {
    const result = prepareExportSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><g/></svg>',
      { width: 100, height: 50 }
    );
    expect(result.match(/xmlns=/g)?.length).toBe(1);
  });

  it('inserts <defs><style>...</style></defs> right after opening <svg> when fontFaceCss is provided', () => {
    const result = prepareExportSvg('<svg width="100" height="50"><g/></svg>', {
      width: 100,
      height: 50,
      fontFaceCss: '@font-face { font-family: "Nunito"; }',
    });
    expect(result).toMatch(
      /^<svg[^>]*><defs><style><!\[CDATA\[@font-face \{ font-family: "Nunito"; \}\]\]><\/style><\/defs><g\/><\/svg>$/
    );
  });

  it('inserts background <rect> as the backmost graphic element when background is provided', () => {
    const result = prepareExportSvg('<svg width="100" height="50"><g/></svg>', {
      width: 100,
      height: 50,
      background: '#FFFBEF',
      fontFaceCss: '@font-face {}',
    });
    expect(result).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><defs><style><![CDATA[@font-face {}]]></style></defs><rect width="100" height="50" fill="#FFFBEF"/><g/></svg>'
    );
  });

  it('omits background <rect> when background is undefined', () => {
    const result = prepareExportSvg('<svg width="100" height="50"><g/></svg>', {
      width: 100,
      height: 50,
    });
    expect(result).not.toContain('<rect');
  });

  it('preserves $& and $1 replacement patterns inside fontFaceCss verbatim', () => {
    const result = prepareExportSvg('<svg width="100" height="50"><g/></svg>', {
      width: 100,
      height: 50,
      fontFaceCss: '@font-face { src: url("data:font/woff2;base64,$&/$1"); }',
    });
    expect(result).toContain('url("data:font/woff2;base64,$&/$1")');
  });

  it('keeps the SVG well-formed when the CSS holds markup characters or "]]>"', () => {
    const result = prepareExportSvg('<svg width="100" height="50"><g/></svg>', {
      width: 100,
      height: 50,
      fontFaceCss: 'a<b&c]]>d]]>e',
    });
    expect(result).toContain('<style><![CDATA[a<b&c]]]]><![CDATA[>d]]]]><![CDATA[>e]]></style>');
  });
});

describe('exportScale', () => {
  const MAX_SIDE = 32767;
  const MAX_AREA = 268435456;
  const canvas = (width: number, height: number) => {
    const scale = exportScale(width, height);
    return [Math.floor(width * scale), Math.floor(height * scale)];
  };

  it('is 2 for a normal size', () => {
    expect(exportScale(800, 600)).toBe(2);
    expect(exportScale(MAX_SIDE / 2, 100)).toBe(2);
    expect(exportScale(8192, 8192)).toBe(2);
  });

  it.each([
    ['width', 20000, 100],
    ['height', 100, 40000],
  ])('shrinks to fit a %s over the side limit', (_, width, height) => {
    const [w, h] = canvas(width, height);
    expect(Math.max(w, h)).toBeLessThanOrEqual(MAX_SIDE);
    expect(Math.max(w, h)).toBeGreaterThanOrEqual(MAX_SIDE - 1);
  });

  it('shrinks to fit an area over the limit', () => {
    expect(exportScale(10000, 10000)).toBeLessThan(2);
    const [w, h] = canvas(10000, 10000);
    expect(w * h).toBeLessThanOrEqual(MAX_AREA);
    expect(w * h).toBeGreaterThan(MAX_AREA * 0.999);
  });
});
