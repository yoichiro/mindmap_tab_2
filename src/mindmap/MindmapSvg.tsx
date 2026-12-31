// Draws a laid-out mindmap as a self-contained SVG: every look is an attribute, no page CSS.
import type { Ref } from 'react';
import { BRANCH_COLORS, colors, FONT_FAMILY, shape } from '../ui/tokens';
import {
  BASE_FONT_SIZE,
  CENTER_FONT_SIZE,
  type LaidOutLink,
  type LaidOutNode,
  type LaidOutSegment,
  type MindmapLayout,
} from './layout';

export interface MindmapSvgProps {
  layout: MindmapLayout;
  title: string;
  lineColorMode: boolean;
  onNodeClick?: (position: number) => void;
  svgRef?: Ref<SVGSVGElement>;
}

// Mockup pixel values, drawn at BASE_FONT_SIZE.
const MARKER_HEIGHT = 10;
const MARKER_RADIUS = 4;
/** How far above the vertical middle of the node the marker starts. */
const MARKER_RISE = 1;

/**
 * Distance from the middle of a line of text down to its alphabetic baseline, as
 * a share of the font size. dominant-baseline="central" would do this, but makes
 * Chromium draw underlines above the text when the page is lang="ja".
 */
const BASELINE_SHIFT = 0.44;

export const baselineOffset = (fontSizePx: number): number => fontSizePx * BASELINE_SHIFT;

const branchColor = (branch: number) => BRANCH_COLORS[branch % BRANCH_COLORS.length];

function linkPath({ x1, y1, x2, y2 }: LaidOutLink): string {
  const middle = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${middle} ${y1} ${middle} ${y2} ${x2} ${y2}`;
}

function boxFill(node: LaidOutNode): string {
  if (node.side === 'center') return colors.yellow;
  return node.level === 1 && node.branch !== null ? branchColor(node.branch) : colors.surface;
}

function decoration(segment: LaidOutSegment): string | undefined {
  const lines = [segment.href && 'underline', segment.strike && 'line-through'].filter(Boolean);
  return lines.length > 0 ? lines.join(' ') : undefined;
}

function textColor(segment: LaidOutSegment): string {
  if (segment.href) return colors.link;
  return segment.strike ? colors.mutedText : colors.ink;
}

function drawNode(node: LaidOutNode, onNodeClick: MindmapSvgProps['onNodeClick']) {
  const center = node.side === 'center';
  const scale = node.fontSize / (center ? CENTER_FONT_SIZE : BASE_FONT_SIZE);
  const middle = node.y + node.height / 2;
  const box = { width: node.width, height: node.height, rx: shape.radiusNode * scale };
  const click = () => onNodeClick?.(node.position);

  return (
    <g key={node.id}>
      <rect
        {...box}
        x={node.x + shape.shadowNode}
        y={node.y + shape.shadowNode}
        fill={node.allStrike ? colors.mutedLine : colors.ink}
      />
      <rect
        {...box}
        x={node.x}
        y={node.y}
        fill={boxFill(node)}
        stroke={node.allStrike ? colors.mutedLine : colors.ink}
        strokeWidth={shape.lineCard}
        onClick={click}
      />
      {node.segments.map((segment, index) => {
        const text = (
          <text
            x={node.x + segment.x}
            y={middle}
            dy={baselineOffset(node.fontSize)}
            fontFamily={FONT_FAMILY}
            fontSize={node.fontSize}
            fontWeight={center || segment.bold ? 700 : 500}
            fill={textColor(segment)}
            textDecoration={decoration(segment)}
            // Segments are positioned one by one, so their outer spaces must survive.
            xmlSpace="preserve"
            onClick={segment.href ? undefined : click}
          >
            {segment.text}
          </text>
        );
        return (
          <g key={index}>
            {/* The centre box is already yellow. */}
            {segment.bold && !center && (
              <rect
                x={node.x + segment.x}
                y={middle - MARKER_RISE * scale}
                width={segment.width}
                height={MARKER_HEIGHT * scale}
                rx={MARKER_RADIUS * scale}
                fill={colors.yellow}
                pointerEvents="none"
              />
            )}
            {segment.href ? (
              <a href={segment.href} target="_blank" rel="noopener noreferrer">
                {text}
              </a>
            ) : (
              text
            )}
          </g>
        );
      })}
    </g>
  );
}

export function MindmapSvg({ layout, title, lineColorMode, onNodeClick, svgRef }: MindmapSvgProps) {
  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      width={layout.width}
      height={layout.height}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
    >
      <title>{title}</title>
      {layout.links.map((link, index) => (
        <path
          key={index}
          d={linkPath(link)}
          fill="none"
          stroke={lineColorMode ? branchColor(link.branch) : colors.ink}
          strokeWidth={shape.lineCard}
          strokeLinecap="round"
        />
      ))}
      {layout.nodes.map(node => drawNode(node, onNodeClick))}
    </svg>
  );
}
