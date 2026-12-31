import { describe, expect, it } from 'vitest';
import {
  CANVAS_PADDING,
  layoutMindmap,
  safeHref,
  type LayoutSettings,
  type MeasureText,
  type MindmapLayout,
} from './layout';
import { parse } from './parser';

const m: MeasureText = (t, size) => t.length * size;
const s: LayoutSettings = { fontSize: 13, wingMode: 'both', lineColorMode: false };

function byText(layout: MindmapLayout, text: string) {
  const node = layout.nodes.find(n => n.segments.map(g => g.text).join('') === text);
  if (!node) {
    throw new Error(`No node with text "${text}"`);
  }
  return node;
}

function expectSeparatedAndContained(l: MindmapLayout) {
  // every pair of nodes: rectangles do not intersect
  l.nodes.forEach((a, i) => {
    l.nodes.slice(i + 1).forEach(b => {
      const apart =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      expect(apart, `nodes ${a.id} and ${b.id} overlap`).toBe(true);
    });
  });
  // every node stays inside the canvas padding
  l.nodes.forEach(n => {
    expect(n.x).toBeGreaterThanOrEqual(CANVAS_PADDING);
    expect(n.y).toBeGreaterThanOrEqual(CANVAS_PADDING);
    expect(n.x + n.width).toBeLessThanOrEqual(l.width - CANVAS_PADDING);
    expect(n.y + n.height).toBeLessThanOrEqual(l.height - CANVAS_PADDING);
  });
}

describe('layoutMindmap', () => {
  it('lays out a lone root without throwing', () => {
    const l = layoutMindmap(parse('ab')!, m, s);
    expect(l.nodes).toHaveLength(1);
    expect(l.nodes[0]).toMatchObject({
      side: 'center',
      height: 38,
      width: 2 * 14.5 + 34,
      x: 16,
      y: 16,
      branch: null,
    });
    expect(l).toMatchObject({ width: 2 * 14.5 + 34 + 32, height: 38 + 32, links: [] });
    expect(l.nodes[0].segments[0].x).toBe(17);
  });

  it('puts a single child on the left', () => {
    expect(byText(layoutMindmap(parse('a\n\tb')!, m, s), 'b').side).toBe('left');
  });

  it('splits children where the leaf counts balance best, keeping order', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\ta1\n\t\ta2\n\t\ta3\n\tb\n\tc\n\td')!, m, s);
    expect(['a', 'b', 'c', 'd'].map(t => byText(l, t).side)).toEqual([
      'left',
      'right',
      'right',
      'right',
    ]);
  });

  it('takes the first of two equally balanced split points', () => {
    const l = layoutMindmap(parse('r\n\ta\n\tb\n\tc')!, m, s);
    expect(['a', 'b', 'c'].map(t => byText(l, t).side)).toEqual(['left', 'right', 'right']);
  });

  it('honours left-only and right-only modes', () => {
    const src = 'r\n\ta\n\tb';
    expect(
      layoutMindmap(parse(src)!, m, { ...s, wingMode: 'left' })
        .nodes.slice(1)
        .every(n => n.side === 'left')
    ).toBe(true);
    expect(
      layoutMindmap(parse(src)!, m, { ...s, wingMode: 'right' })
        .nodes.slice(1)
        .every(n => n.side === 'right')
    ).toBe(true);
  });

  it('spaces rows by 44 and keeps a 26 gap between parent and child', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\tx\n\t\ty')!, m, { ...s, wingMode: 'right' });
    const [a, x, y] = ['a', 'x', 'y'].map(t => byText(l, t));
    expect(y.y - x.y).toBe(44);
    expect(a.y + a.height / 2).toBe((x.y + x.height / 2 + y.y + y.height / 2) / 2); // parent centred on its leaves
    expect(x.x - (a.x + a.width)).toBe(26);
    expect(x.x).toBe(y.x); // near edges aligned
    expect(a.height).toBe(28);
    expect(a.width).toBe(13 + 24);
  });

  it('mirrors the gap on the left side', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\tx')!, m, { ...s, wingMode: 'left' });
    const [r, a, x] = ['r', 'a', 'x'].map(t => byText(l, t));
    expect(r.x - (a.x + a.width)).toBe(26);
    expect(a.x - (x.x + x.width)).toBe(26);
  });

  it('never overlaps boxes and contains them all with padding', () => {
    const src = 'root\n\ta\n\t\tb\n\t\tc\n\td\n\t\te\n\t\t\tf\n\t\t\tg\n\th';
    [10, 13, 36].forEach(fontSize => {
      expectSeparatedAndContained(layoutMindmap(parse(src)!, m, { ...s, fontSize }));
    });
  });

  it('centres the shorter side vertically', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\ta1\n\t\ta2\n\t\ta3\n\tb')!, m, s); // left has 3 leaves, right 1
    const [r, b] = ['r', 'b'].map(t => byText(l, t));
    expect(b.y + b.height / 2).toBe(r.y + r.height / 2);
  });

  it('links run from the parent side centre to the child side centre', () => {
    const l = layoutMindmap(parse('r\n\ta')!, m, { ...s, wingMode: 'right' });
    const [r, a] = ['r', 'a'].map(t => byText(l, t));
    expect(l.links).toEqual([
      { x1: r.x + r.width, y1: r.y + r.height / 2, x2: a.x, y2: a.y + a.height / 2, branch: 0 },
    ]);
  });

  it('mirrors the link ends on the left side', () => {
    const l = layoutMindmap(parse('r\n\ta')!, m, { ...s, wingMode: 'left' });
    const [r, a] = ['r', 'a'].map(t => byText(l, t));
    expect(l.links).toEqual([
      { x1: r.x, y1: r.y + r.height / 2, x2: a.x + a.width, y2: a.y + a.height / 2, branch: 0 },
    ]);
  });

  it('assigns branch indexes by level-1 order', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\tx\n\tb')!, m, s);
    expect(['a', 'x', 'b'].map(t => byText(l, t).branch)).toEqual([0, 0, 1]);
  });

  it('numbers nodes in pre-order and keeps their source positions and levels', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\tx\n\tb')!, m, s);
    expect(l.nodes.map(n => [n.id, n.level, n.position])).toEqual([
      [0, 0, 0],
      [1, 1, 3],
      [2, 2, 7],
      [3, 1, 10],
    ]);
  });

  it('scales with the font size', () => {
    const l = layoutMindmap(parse('r\n\ta')!, m, { ...s, fontSize: 26 });
    expect(byText(l, 'a')).toMatchObject({ height: 56, fontSize: 26 });
    expect(byText(l, 'r').height).toBe(76);
  });

  it('splits mixed formatting into segments and measures bold as bold', () => {
    const calls: boolean[] = [];
    const mm: MeasureText = (t, size, bold) => {
      calls.push(bold);
      return t.length * size;
    };
    const n = byText(
      layoutMindmap(parse('r\n\tbuy **milk** and [bread](https://example.com)')!, mm, s),
      'buy milk and bread'
    );
    expect(n.segments.map(g => [g.text, g.bold, g.href])).toEqual([
      ['buy ', false, null],
      ['milk', true, null],
      [' and ', false, null],
      ['bread', false, 'https://example.com'],
    ]);
    expect(n.segments[1].x).toBe(12 + 4 * 13); // left padding 12 + width of 'buy '
    expect(n.allStrike).toBe(false);
    // calls: the bold center node first, then the four segments of the child
    expect(calls).toEqual([true, false, true, false, false]);
  });

  it('turns a link with a rejected url into plain text', () => {
    const l = layoutMindmap(parse('r\n\t[x](javascript:void)')!, m, s);
    expect(byText(l, 'x').segments).toMatchObject([{ text: 'x', href: null }]);
  });

  it('marks a node as fully struck only when every segment is struck', () => {
    const l = layoutMindmap(parse('r\n\t~~a~~\n\tb ~~c~~')!, m, s);
    expect(byText(l, 'a').allStrike).toBe(true);
    expect(byText(l, 'b c').allStrike).toBe(false);
  });

  it('lays out a node whose text is empty', () => {
    const l = layoutMindmap(parse('r\n\t****')!, m, s); // Node keeps '****' as text or yields nothing; either way no throw
    expect(l.nodes).toHaveLength(2);
    expect(l.nodes[1].width).toBeGreaterThanOrEqual(24);
  });

  it('lays out nodes made only of full-width spaces', () => {
    const l = layoutMindmap(parse('\u3000\n\t\u3000')!, m, s);
    expect(l.nodes).toHaveLength(2);
    expect(l.nodes.map(n => n.segments)).toEqual([[], []]);
    expect(l.nodes.map(n => n.width)).toEqual([34, 24]);
    expect(l.nodes.map(n => n.allStrike)).toEqual([false, false]);
    const numbers = [
      l.width,
      l.height,
      ...l.nodes.flatMap(n => [n.x, n.y, n.width, n.height]),
      ...l.links.flatMap(k => [k.x1, k.y1, k.x2, k.y2]),
    ];
    expect(numbers.every(Number.isFinite)).toBe(true);
  });

  it('stacks nested siblings by their leaf counts', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\tb\n\t\t\tb1\n\t\t\tb2\n\t\tc')!, m, {
      ...s,
      wingMode: 'right',
    });
    const [b1, b2, c] = ['b1', 'b2', 'c'].map(t => byText(l, t));
    expect([b2.y - b1.y, c.y - b2.y]).toEqual([44, 44]);
    expectSeparatedAndContained(l);
  });

  it('scales widths and gaps, rounding box sizes, at 14px', () => {
    const l = layoutMindmap(parse('r\n\ta')!, m, { ...s, fontSize: 14, wingMode: 'right' });
    const [r, a] = ['r', 'a'].map(t => byText(l, t));
    expect(r.fontSize).toBeCloseTo((14.5 * 14) / 13);
    expect(r.width).toBeCloseTo((14.5 * 14) / 13 + 37);
    expect(r.height).toBe(41);
    expect(a.width).toBeCloseTo(14 + 26);
    expect(a.height).toBe(30);
    expect(a.x - (r.x + r.width)).toBeCloseTo(28);
  });

  it('centres a shorter left side', () => {
    const l = layoutMindmap(parse('r\n\ta\n\tb\n\t\tb1\n\t\tb2\n\t\tb3')!, m, s);
    const [r, a] = ['r', 'a'].map(t => byText(l, t));
    expect(a.side).toBe('left');
    expect(a.y + a.height / 2).toBe(r.y + r.height / 2);
  });

  it('reports segment widths', () => {
    const l = layoutMindmap(parse('r\n\tbuy **milk**')!, m, s);
    expect(byText(l, 'buy milk').segments.map(g => g.width)).toEqual([52, 52]);
  });

  it('stacks left-side branches by their leaf counts', () => {
    const l = layoutMindmap(parse('r\n\ta\n\t\ta1\n\t\ta2\n\tb')!, m, { ...s, wingMode: 'left' });
    const [a1, a2, b] = ['a1', 'a2', 'b'].map(t => byText(l, t));
    expect([a2.y - a1.y, b.y - a2.y]).toEqual([44, 44]);
    expect([a1.branch, b.branch]).toEqual([0, 1]);
    expectSeparatedAndContained(l);
  });

  it('measures the center as bold without flagging its plain segments as bold', () => {
    const l = layoutMindmap(parse('r **b**')!, m, s);
    expect(l.nodes[0].segments.map(g => g.bold)).toEqual([false, true]);
  });

  it('picks a later split point when it balances the leaves better', () => {
    const l = layoutMindmap(parse('r\n\ta\n\tb\n\tc\n\t\tc1\n\t\tc2\n\t\tc3')!, m, s);
    expect(['a', 'b', 'c'].map(t => byText(l, t).side)).toEqual(['left', 'left', 'right']);
  });

  it('adds up the widths of all preceding segments', () => {
    const l = layoutMindmap(parse('r\n\ta **bb** ccc')!, m, s);
    const n = byText(l, 'a bb ccc');
    expect(n.segments.map(g => g.x)).toEqual([12, 12 + 2 * 13, 12 + 4 * 13]);
    expect(n.width).toBe(8 * 13 + 24);
  });

  it('keeps the branch index on nodes and links below level 1', () => {
    const l = layoutMindmap(parse('r\n\ta\n\tb\n\t\ty')!, m, { ...s, wingMode: 'right' });
    expect(byText(l, 'y').branch).toBe(1);
    expect(l.links.map(k => k.branch)).toEqual([0, 1, 1]);
  });
});

describe('safeHref', () => {
  it('accepts only http and https links', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('  HTTPS://Example.com ')).toBe('HTTPS://Example.com');
    expect(safeHref('http://x')).toBe('http://x');
    expect(safeHref('JavaScript:alert(1)')).toBeNull();
    expect(safeHref('data:text/html,x')).toBeNull();
    expect(safeHref('//example.com')).toBeNull();
    expect(safeHref('example.com')).toBeNull();
    expect(safeHref(null)).toBeNull();
  });

  it('requires the http or https scheme, followed by //, at the start', () => {
    expect(safeHref('javascript:alert("http://x")')).toBeNull();
    expect(safeHref('ftp://example.com')).toBeNull();
    expect(safeHref('http:x')).toBeNull();
    expect(safeHref('https:alert(1)')).toBeNull();
  });
});
