// Pure placement of a mindmap tree: node boxes, links and the overall size.
import type Node from './node';

export type WingMode = 'both' | 'left' | 'right';

export interface LayoutSettings {
  fontSize: number;
  wingMode: WingMode;
  lineColorMode: boolean;
}

export type MeasureText = (text: string, fontSizePx: number, bold: boolean) => number;

export interface LaidOutSegment {
  text: string;
  /** Relative to the node's left edge. */
  x: number;
  width: number;
  bold: boolean;
  strike: boolean;
  href: string | null;
}

export interface LaidOutNode {
  id: number;
  level: number;
  side: 'center' | 'left' | 'right';
  /** Top-left corner and box size. */
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  /** Index of the level-1 ancestor among root.children; null for the center. */
  branch: number | null;
  position: number;
  allStrike: boolean;
  segments: LaidOutSegment[];
}

/** Runs from the parent side to the child side. */
export interface LaidOutLink {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  branch: number;
}

export interface MindmapLayout {
  width: number;
  height: number;
  nodes: LaidOutNode[];
  links: LaidOutLink[];
}

export const CANVAS_PADDING = 16;

// Sizes taken from the mockup, which is drawn with this font size.
export const BASE_FONT_SIZE = 13;
const NODE_HEIGHT = 28;
const ROW_HEIGHT = 44;
const LEVEL_GAP = 26;
const NODE_PADDING = 24; // left and right together
export const CENTER_FONT_SIZE = 14.5;
const CENTER_HEIGHT = 38;
const CENTER_PADDING = 34; // left and right together

type Side = 'left' | 'right';

export function safeHref(url: string | null): string | null {
  const trimmed = url?.trim() ?? '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const leafCount = (node: Node): number =>
  node.isLeaf() ? 1 : sum(node.children.map(child => leafCount(child)));

/** Number of the root's children that go to the left wing. */
function leftChildCount(root: Node, wingMode: WingMode): number {
  const count = root.children.length;
  if (wingMode === 'right') {
    return 0;
  }
  if (wingMode === 'left' || count < 2) {
    return count;
  }
  // Keep the order and pick the first split with the smallest leaf count difference.
  const leaves = root.children.map(child => leafCount(child));
  let best = 1;
  let bestDelta = Infinity;
  for (let split = 1; split < count; split += 1) {
    const delta = Math.abs(sum(leaves.slice(0, split)) - sum(leaves.slice(split)));
    if (delta < bestDelta) {
      best = split;
      bestDelta = delta;
    }
  }
  return best;
}

export function layoutMindmap(
  root: Node,
  measure: MeasureText,
  settings: LayoutSettings
): MindmapLayout {
  const scale = settings.fontSize / BASE_FONT_SIZE;
  const scaled = (value: number) => Math.round(value * scale);
  const rowHeight = scaled(ROW_HEIGHT);
  const levelGap = scaled(LEVEL_GAP);

  const nodes: LaidOutNode[] = [];
  const links: LaidOutLink[] = [];

  /** Measures a node and appends it in pre-order; x and y are set by the caller. */
  function createNode(
    node: Node,
    level: number,
    side: LaidOutNode['side'],
    branch: number | null
  ): LaidOutNode {
    const center = side === 'center';
    const fontSize = center ? CENTER_FONT_SIZE * scale : settings.fontSize;
    const padding = scaled(center ? CENTER_PADDING : NODE_PADDING);
    let textWidth = 0;
    const segments = node.tokens.map(token => {
      // The whole center node is drawn bold, so it has to be measured as bold.
      const width = measure(token.text, fontSize, center || token.isBold());
      const segment: LaidOutSegment = {
        text: token.text,
        x: padding / 2 + textWidth,
        width,
        bold: token.isBold(),
        strike: token.isStrikeThrough(),
        href: safeHref(token.url),
      };
      textWidth += width;
      return segment;
    });
    const laidOut: LaidOutNode = {
      id: nodes.length,
      level,
      side,
      x: 0,
      y: 0,
      width: textWidth + padding,
      height: scaled(center ? CENTER_HEIGHT : NODE_HEIGHT),
      fontSize,
      branch,
      position: node.position,
      allStrike: segments.length > 0 && segments.every(segment => segment.strike),
      segments,
    };
    nodes.push(laidOut);
    return laidOut;
  }

  /**
   * Places a subtree in the band of rows starting at bandTop, next to its parent.
   * The center node sits at x = 0 at this stage.
   */
  function placeSubtree(
    node: Node,
    parent: LaidOutNode,
    side: Side,
    branch: number,
    bandTop: number
  ): void {
    const box = createNode(node, parent.level + 1, side, branch);
    const toLeft = side === 'left';
    box.x = toLeft ? parent.x - levelGap - box.width : parent.x + parent.width + levelGap;
    box.y = bandTop + (leafCount(node) * rowHeight) / 2 - box.height / 2;
    links.push({
      x1: toLeft ? parent.x : parent.x + parent.width,
      y1: parent.y + parent.height / 2,
      x2: toLeft ? box.x + box.width : box.x,
      y2: box.y + box.height / 2,
      branch,
    });
    let childTop = bandTop;
    node.children.forEach(child => {
      placeSubtree(child, box, side, branch, childTop);
      childTop += leafCount(child) * rowHeight;
    });
  }

  const split = leftChildCount(root, settings.wingMode);
  const sideHeight = (children: Node[]) => sum(children.map(child => leafCount(child))) * rowHeight;
  const leftHeight = sideHeight(root.children.slice(0, split));
  const rightHeight = sideHeight(root.children.slice(split));

  const center = createNode(root, 0, 'center', null);
  const contentHeight = Math.max(leftHeight, rightHeight, center.height);
  center.y = CANVAS_PADDING + (contentHeight - center.height) / 2;

  // The shorter side is centred vertically.
  let leftTop = CANVAS_PADDING + (contentHeight - leftHeight) / 2;
  let rightTop = CANVAS_PADDING + (contentHeight - rightHeight) / 2;
  root.children.forEach((child, index) => {
    const height = leafCount(child) * rowHeight;
    if (index < split) {
      placeSubtree(child, center, 'left', index, leftTop);
      leftTop += height;
    } else {
      placeSubtree(child, center, 'right', index, rightTop);
      rightTop += height;
    }
  });

  // Shift everything right so that the leftmost box starts at the padding.
  const shift = CANVAS_PADDING - Math.min(...nodes.map(node => node.x));
  nodes.forEach(node => {
    node.x += shift;
  });
  links.forEach(link => {
    link.x1 += shift;
    link.x2 += shift;
  });

  return {
    width: Math.max(...nodes.map(node => node.x + node.width)) + CANVAS_PADDING,
    height: contentHeight + 2 * CANVAS_PADDING,
    nodes,
    links,
  };
}
