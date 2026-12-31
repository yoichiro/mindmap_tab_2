// The map frame: parses and lays out the source, draws it, and lets the user drag it around.
import { useEffect, useState, type MouseEvent, type PointerEvent } from 'react';
import { MSG } from '../app/messages';
import { mindmapName } from '../data/mindmap';
import type { Settings } from '../settings/settings';
import { Face } from '../ui/Face';
import { createPanner, isOnScrollbar } from './drag';
import { layoutMindmap, type MeasureText } from './layout';
import { createCanvasMeasurer, watchFonts } from './measure';
import { MindmapSvg } from './MindmapSvg';
import styles from './MindmapView.module.css';
import { parse } from './parser';

export interface MindmapViewProps {
  source: string;
  settings: Settings;
  onNodeClick?: (position: number) => void;
  measure?: MeasureText;
}

/** True when the pointer is on a scrollbar of the frame, which scrolls by itself. */
function onScrollbar(event: PointerEvent<HTMLDivElement>): boolean {
  const frame = event.currentTarget;
  if (event.target !== frame) return false;
  const { left, top } = frame.getBoundingClientRect();
  const { clientLeft, clientTop, clientWidth, clientHeight } = frame;
  return isOnScrollbar(event.clientX, event.clientY, {
    left,
    top,
    clientLeft,
    clientTop,
    clientWidth,
    clientHeight,
  });
}

export function MindmapView({ source, settings, onNodeClick, measure }: MindmapViewProps) {
  const [canvasMeasure, setCanvasMeasure] = useState<MeasureText | null>(null);
  // Only triggers a new render, which measures again with the loaded fonts.
  const [, setFontLoads] = useState(0);
  const [panner] = useState(createPanner);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!measure) setCanvasMeasure(() => createCanvasMeasurer());
  }, [measure]);

  useEffect(() => watchFonts(source, () => setFontLoads(count => count + 1)), [source]);

  const measurer = measure ?? canvasMeasure;
  const root = measurer ? parse(source, settings) : null;

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (onScrollbar(event)) return;
    const onLink = (event.target as Element).closest('a') !== null;
    panner.down(event, event.currentTarget, onLink);
  };
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!panner.move(event, event.currentTarget)) return;
    // Captured only now: capturing on press would take the click away from the node.
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const pointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    panner.end(event);
    setDragging(false);
  };
  const clickCapture = (event: MouseEvent) => {
    if (!panner.swallowClick(event.detail)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      className={dragging ? `${styles.frame} ${styles.dragging}` : styles.frame}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerEnd}
      onPointerCancel={pointerEnd}
      onClickCapture={clickCapture}
      // A native drag of a link would cancel the pointer events.
      onDragStart={event => event.preventDefault()}
    >
      {measurer && (
        <div className={styles.content}>
          {root ? (
            <MindmapSvg
              layout={layoutMindmap(root, measurer, settings)}
              title={mindmapName(source)}
              lineColorMode={settings.lineColorMode}
              onNodeClick={onNodeClick}
            />
          ) : (
            <div className={styles.empty}>
              <Face kind="happy" size={54} />
              <p className={styles.hint}>{MSG.mapHint}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
