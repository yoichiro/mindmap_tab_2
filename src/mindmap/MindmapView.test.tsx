import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../settings/settings';
import type { MeasureText } from './layout';
import { MindmapView } from './MindmapView';

const measure: MeasureText = (t, size) => t.length * size;
const HINT = 'Type on the left and your mindmap will appear right here';

function html(source: string, extra: Partial<Settings> = {}) {
  return renderToStaticMarkup(
    <MindmapView source={source} settings={{ ...DEFAULT_SETTINGS, ...extra }} measure={measure} />
  );
}

describe('MindmapView', () => {
  it('shows the hint when there is nothing to draw', () => {
    expect(html('')).toContain(HINT);
    expect(html('\tindented first line')).toContain(HINT);
    // The mouth of the face is a path too, so the face is taken out first.
    const withoutFace = html('').replace(/<svg[^>]*data-face[\s\S]*?<\/svg>/, '');
    expect(withoutFace).not.toContain('<path');
  });

  it('shows the happy face with the hint', () => {
    expect(html('')).toContain('data-face="happy"');
    expect(html('')).toContain('width="54"');
  });

  it('draws the map and names it after the first line', () => {
    const out = html('Camp\n\tTent');
    expect(out).toContain('<title>Camp</title>');
    expect(out).toContain('Tent');
    expect(out).not.toContain('Type on the left');
  });

  it('applies the strike-through filter and font size from settings', () => {
    expect(html('a\n\t~~b~~', { filterStrikeThrough: true })).not.toContain('>b<');
    expect(html('a\n\t~~b~~')).toContain('>b<');
    expect(html('a\n\tb', { fontSize: 36 })).toContain('font-size="36"');
  });

  it('applies the wing mode and line colour mode from settings', () => {
    const source = 'a\n\tb\n\tc';
    expect(html(source, { wingMode: 'left' })).not.toBe(html(source, { wingMode: 'right' }));
    expect(html(source)).not.toBe(html(source, { lineColorMode: true }));
  });

  it('draws neither a map nor the hint before the canvas measurer exists', () => {
    const out = renderToStaticMarkup(<MindmapView source="" settings={DEFAULT_SETTINGS} />);
    expect(out).not.toContain(HINT);
    expect(out).not.toContain('<svg');
  });

  it('still renders the SVG while visible is false so image export works', () => {
    const out = renderToStaticMarkup(
      <MindmapView
        source={'Camp\n\tTent'}
        settings={DEFAULT_SETTINGS}
        measure={measure}
        visible={false}
      />
    );
    expect(out).toContain('<svg');
    expect(out).toContain('<title>Camp</title>');
  });
});
