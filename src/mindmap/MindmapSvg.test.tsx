import { isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { layoutMindmap, type LayoutSettings, type MeasureText } from './layout';
import { baselineOffset, MindmapSvg, type MindmapSvgProps } from './MindmapSvg';
import { parse } from './parser';

const measure: MeasureText = (text, size) => text.length * size;
const settings: LayoutSettings = { fontSize: 13, wingMode: 'both', lineColorMode: false };

function layout(source: string, extra: Partial<LayoutSettings> = {}) {
  return layoutMindmap(parse(source)!, measure, { ...settings, ...extra });
}

function svg(source: string, extra: Partial<MindmapSvgProps> = {}) {
  return renderToStaticMarkup(
    <MindmapSvg layout={layout(source)} title="r" lineColorMode={false} {...extra} />
  );
}

interface HostElement {
  type: string;
  props: Record<string, unknown> & { onClick: () => void };
}

/** Flattens the element tree into its host elements, in paint order. */
function elements(node: ReactNode): HostElement[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  if (typeof node.type === 'function') {
    return elements((node.type as (props: unknown) => ReactNode)(node.props));
  }
  const own =
    typeof node.type === 'string'
      ? [{ type: node.type, props: node.props as HostElement['props'] }]
      : [];
  return [...own, ...elements(node.props.children as ReactNode)];
}

function draw(source: string, fontSize = 14, extra: Partial<MindmapSvgProps> = {}) {
  const laid = layout(source, { fontSize });
  const all = elements(<MindmapSvg layout={laid} title="t" lineColorMode={false} {...extra} />);
  const of = (type: string) => all.filter(e => e.type === type);
  const rects = of('rect');
  return {
    laid,
    all,
    of,
    boxes: rects.filter(r => r.props.stroke !== undefined),
    shadows: rects.filter(r => r.props.stroke === undefined && r.props.pointerEvents !== 'none'),
    markers: rects.filter(r => r.props.pointerEvents === 'none'),
    texts: of('text'),
  };
}

describe('MindmapSvg markup', () => {
  it('sizes the svg to the layout and names it', () => {
    const html = svg('r\n\ta');
    expect(html).toMatch(/<svg[^>]* width="\d+(\.\d+)?"[^>]* height="\d+(\.\d+)?"/);
    expect(html).toContain('<title>r</title>');
    expect(html).not.toContain('role="img"');
    expect(html).not.toContain('class=');
  });

  it('paints the centre yellow, level-1 nodes by branch colour and deeper nodes white', () => {
    const html = svg('r\n\ta\n\t\tx\n\tb');
    expect(html).toContain('fill="#FFD84D"');
    expect(html).toContain('fill="#6BCB77"'); // branch 0
    expect(html).toContain('fill="#FF7B7B"'); // branch 1
    expect(html).toContain('fill="#FFFFFF"');
  });

  it('draws links in ink, or in the branch colour when line colour mode is on', () => {
    expect(svg('r\n\ta')).toMatch(/<path[^>]* stroke="#2D2A32"[^>]* stroke-width="2.5"/);
    expect(svg('r\n\ta', { lineColorMode: true })).toMatch(/<path[^>]* stroke="#6BCB77"/);
  });

  it('renders links only for http(s) urls, opening in a new tab', () => {
    const html = svg('r\n\t[ok](https://example.com) [bad](javascript:alert(1))');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('bad');
  });

  it('mutes the box only when the whole node is struck through', () => {
    expect(svg('r\n\t~~a~~')).toContain('stroke="#B9B5AE"');
    expect(svg('r\n\tb ~~c~~')).not.toContain('stroke="#B9B5AE"');
    expect(svg('r\n\tb ~~c~~')).toContain('text-decoration="line-through"');
  });

  it('puts a yellow marker behind bold text', () => {
    const html = svg('r\n\t**a**');
    expect(html).toContain('font-weight="700"');
    expect(html.match(/fill="#FFD84D"/g)!.length).toBeGreaterThanOrEqual(2); // centre box + marker
  });
});

describe('MindmapSvg frame', () => {
  it('is a self-contained svg of the layout size', () => {
    const { laid, of } = draw('r\n\ta');
    expect(of('svg')[0].props).toMatchObject({
      xmlns: 'http://www.w3.org/2000/svg',
      width: laid.width,
      height: laid.height,
      viewBox: `0 0 ${laid.width} ${laid.height}`,
    });
    expect(of('title')[0].props.children).toBe('t');
    const html = svg('r\n\t**a** ~~b~~ [c](http://x.test)');
    expect(html).not.toContain('class=');
    expect(html).not.toContain('style=');
    expect(html).not.toContain('var(');
  });

  it('paints links first, then shadow, box and text of each node', () => {
    const { all } = draw('r\n\ta');
    const order = all.map(e => e.type).filter(t => ['path', 'rect', 'text'].includes(t));
    expect(order).toEqual(['path', 'rect', 'rect', 'text', 'rect', 'rect', 'text']);
  });
});

describe('MindmapSvg links between nodes', () => {
  it('draws a round-capped cubic bezier through the horizontal middle', () => {
    const { laid, of } = draw('r\n\ta\n\tb\n\tc');
    expect(of('path')).toHaveLength(3);
    const { x1, y1, x2, y2 } = laid.links[1];
    const mx = (x1 + x2) / 2;
    // A slanted link, so that swapping the y coordinates would show.
    expect(y1).not.toBe(y2);
    expect(of('path')[1].props).toMatchObject({
      d: `M ${x1} ${y1} C ${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`,
      fill: 'none',
      stroke: '#2D2A32',
      strokeWidth: 2.5,
      strokeLinecap: 'round',
    });
  });

  it('cycles the branch colours for lines and level-1 nodes, keeping them down the branch', () => {
    const source = 'r\n\ta\n\t\tx\n\tb\n\tc\n\td\n\te';
    const { laid, of, boxes } = draw(source, 14, { lineColorMode: true });
    const colorOf = ['#6BCB77', '#FF7B7B', '#4D96FF', '#C79BFF', '#6BCB77'];
    expect(of('path').map(p => p.props.stroke)).toEqual(
      laid.links.map(link => colorOf[link.branch])
    );
    expect(boxes.map(b => b.props.fill)).toEqual(
      laid.nodes.map(n =>
        n.level === 0 ? '#FFD84D' : n.level === 1 ? colorOf[n.branch!] : '#FFFFFF'
      )
    );
  });
});

describe('MindmapSvg boxes', () => {
  it('outlines each box and offsets its shadow by 3px at any font size', () => {
    for (const fontSize of [14, 36]) {
      const { laid, boxes, shadows } = draw('r\n\ta', fontSize);
      laid.nodes.forEach((node, i) => {
        const geometry = { width: node.width, height: node.height };
        expect(boxes[i].props).toMatchObject({
          ...geometry,
          x: node.x,
          y: node.y,
          stroke: '#2D2A32',
          strokeWidth: 2.5,
        });
        expect(shadows[i].props).toMatchObject({
          ...geometry,
          x: node.x + 3,
          y: node.y + 3,
          fill: '#2D2A32',
          rx: boxes[i].props.rx,
        });
      });
    }
  });

  it('scales the corner radius with the font size, the same for every node', () => {
    const { boxes } = draw('r\n\ta', 14);
    boxes.forEach(box => expect(box.props.rx).toBeCloseTo((10 * 14) / 13, 8));
  });

  it('mutes outline and shadow, not the fill, of a wholly struck node', () => {
    const { boxes, shadows, texts } = draw('r\n\t~~a~~');
    expect(boxes[1].props).toMatchObject({ stroke: '#B9B5AE', fill: '#6BCB77' });
    expect(shadows[1].props.fill).toBe('#B9B5AE');
    expect(boxes[0].props.stroke).toBe('#2D2A32');
    expect(texts[1].props).toMatchObject({ fill: '#A9A59E', textDecoration: 'line-through' });
  });

  it('keeps outline and shadow in ink when only a part is struck', () => {
    const { boxes, shadows } = draw('r\n\tb ~~c~~');
    expect(boxes[1].props.stroke).toBe('#2D2A32');
    expect(shadows[1].props.fill).toBe('#2D2A32');
  });

  it('draws box and shadow without text for an empty node', () => {
    const root = parse('r\n\ta')!;
    const laid = layoutMindmap(root, measure, settings);
    laid.nodes[1].segments = [];
    const html = renderToStaticMarkup(<MindmapSvg layout={laid} title="r" lineColorMode={false} />);
    expect(html.match(/<rect/g)).toHaveLength(4);
    expect(html.match(/<text/g)).toHaveLength(1);
  });
});

describe('MindmapSvg text', () => {
  it('places each segment at its offset, vertically centred, preserving spaces', () => {
    const { laid, texts } = draw('r\n\tb ~~c~~');
    const node = laid.nodes[1];
    node.segments.forEach((segment, i) => {
      expect(texts[i + 1].props).toMatchObject({
        x: node.x + segment.x,
        y: node.y + node.height / 2,
        dy: baselineOffset(14),
        fontFamily: "'Nunito', 'Hiragino Maru Gothic ProN', 'Yu Gothic UI', 'Meiryo', sans-serif",
        fontSize: 14,
        fontWeight: 500,
        fill: segment.strike ? '#A9A59E' : '#2D2A32',
        xmlSpace: 'preserve',
        children: segment.text,
      });
    });
    expect(texts[1].props.textDecoration).toBeUndefined();
  });

  it('draws all centre text bold at the centre size, without a marker', () => {
    const { texts, markers } = draw('**r** s');
    expect(texts.map(t => t.props.fontWeight)).toEqual([700, 700]);
    expect(texts[0].props.fontSize).toBeCloseTo((14.5 * 14) / 13, 8);
    expect(markers).toHaveLength(0);
  });

  it('marks only the bold segment with a scaled band behind its lower half', () => {
    const { laid, all, texts, markers } = draw('r\n\ta **b**');
    const node = laid.nodes[1];
    const bold = node.segments.find(s => s.bold)!;
    expect(texts.slice(1).map(t => t.props.fontWeight)).toEqual([500, 700]);
    expect(markers).toHaveLength(1);
    const marker = markers[0].props;
    expect(marker).toMatchObject({ x: node.x + bold.x, width: bold.width, fill: '#FFD84D' });
    expect(marker.y).toBeCloseTo(node.y + node.height / 2 - 14 / 13, 8);
    expect(marker.height).toBeCloseTo((10 * 14) / 13, 8);
    expect(marker.rx).toBeCloseTo((4 * 14) / 13, 8);
    expect(all.indexOf(markers[0])).toBeLessThan(all.indexOf(texts[2]));
  });
});

describe('MindmapSvg combined styles', () => {
  it('keeps the marker and the bold weight on a bold segment that is struck through', () => {
    const { texts, markers } = draw('r\n\t~~**a**~~');
    expect(markers).toHaveLength(1);
    expect(texts[1].props).toMatchObject({
      fontWeight: 700,
      fill: '#A9A59E',
      textDecoration: 'line-through',
    });
  });
});

describe('MindmapSvg hyperlinks', () => {
  it('wraps only the safe link in an anchor and underlines it in link colour', () => {
    const { of, texts } = draw('r\n\tx [ok](https://example.com) [bad](javascript:alert(1))');
    expect(of('a')).toHaveLength(1);
    expect(of('a')[0].props).toMatchObject({
      href: 'https://example.com',
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    const ok = texts.find(t => t.props.children === 'ok')!;
    expect(ok.props).toMatchObject({ fill: '#2F6FE0', textDecoration: 'underline' });
    const bad = texts.find(t => t.props.children === 'bad')!;
    expect(bad.props.fill).toBe('#2D2A32');
    expect(bad.props.textDecoration).toBeUndefined();
  });

  it('keeps the link colour and both decorations on a struck link', () => {
    const laid = layout('r\n\t[a](http://x.test)');
    laid.nodes[1].segments[0].strike = true;
    const text = elements(<MindmapSvg layout={laid} title="t" lineColorMode={false} />).filter(
      e => e.type === 'text'
    )[1];
    expect(text.props).toMatchObject({ fill: '#2F6FE0', textDecoration: 'underline line-through' });
  });
});

describe('MindmapSvg clicks', () => {
  it('reports the node position for its box and plain text, never for a link', () => {
    const onNodeClick = vi.fn();
    const source = 'r\n\ta [l](http://x.test)';
    const { laid, all, boxes, texts } = draw(source, 14, { onNodeClick });
    // Clicks bubble, so no other element (link, group, shadow) may have a handler.
    expect(all.filter(e => e.props.onClick !== undefined)).toEqual([
      boxes[0],
      texts[0],
      boxes[1],
      texts[1],
    ]);
    const position = laid.nodes[1].position;
    expect(position).toBe(3);

    boxes[1].props.onClick();
    texts[1].props.onClick();
    expect(onNodeClick.mock.calls).toEqual([[position], [position]]);
    expect(texts.find(t => t.props.children === 'l')!.props.onClick).toBeUndefined();

    boxes[0].props.onClick();
    expect(onNodeClick).toHaveBeenLastCalledWith(0);
  });

  it('does not fail on a click without a handler', () => {
    const { boxes } = draw('r');
    expect(() => boxes[0].props.onClick()).not.toThrow();
  });
});

describe('text baseline', () => {
  // dominant-baseline="central" makes Chromium draw underlines above lang="ja" text.
  it('never uses dominant-baseline', () => {
    expect(svg('r\n\t[x](https://example.com)')).not.toContain('dominant-baseline');
  });

  it('offsets the alphabetic baseline by a share of the font size', () => {
    expect(baselineOffset(10)).toBeCloseTo(4.4);
    expect(baselineOffset(24)).toBeCloseTo(10.56);
  });

  it.each([10, 14, 24])('moves every text of a %ipx map down from the middle', fontSize => {
    const { texts } = draw('r\n\ta **b**', fontSize);
    expect(texts).toHaveLength(3);
    texts.forEach(text => {
      expect(text.props.dy).toBeCloseTo(baselineOffset(text.props.fontSize as number));
    });
  });
});
