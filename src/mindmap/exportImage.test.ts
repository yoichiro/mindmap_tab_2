import { describe, expect, it } from 'vitest';
import { prepareExportSvg, sanitizeFilename } from './exportImage';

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
      /^<svg[^>]*><defs><style>@font-face \{ font-family: "Nunito"; \}<\/style><\/defs><g\/><\/svg>$/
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
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><defs><style>@font-face {}</style></defs><rect width="100" height="50" fill="#FFFBEF"/><g/></svg>'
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
});
