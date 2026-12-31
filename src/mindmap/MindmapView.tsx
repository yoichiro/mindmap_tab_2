// The map frame: parses and lays out the source, draws it, and lets the user drag it around.
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { MSG } from '../app/messages';
import { mindmapName } from '../data/mindmap';
import type { Settings } from '../settings/settings';
import { Face } from '../ui/Face';
import { useBrowserLayoutEffect } from '../ui/useBrowserLayoutEffect';
import { centerScroll, createCenterer } from './centering';
import { createPanner, isOnScrollbar } from './drag';
import { layoutMindmap, type MeasureText } from './layout';
import { createCanvasMeasurer, watchFonts } from './measure';
import { MindmapSvg } from './MindmapSvg';
import styles from './MindmapView.module.css';
import { parse } from './parser';

export interface MindmapViewHandle {
  getSvgElement(): SVGSVGElement | null;
}

export interface MindmapViewProps {
  source: string;
  settings: Settings;
  onNodeClick?: (position: number) => void;
  measure?: MeasureText;
  /** Identifies the open mindmap: a new value brings its centre node into view. */
  viewKey?: string;
  /** False while the pane is hidden, so centering waits until it has a real size. */
  visible?: boolean;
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

export const MindmapView = forwardRef<MindmapViewHandle, MindmapViewProps>(function MindmapView(
  { source, settings, onNodeClick, measure, viewKey, visible = true },
  ref
) {
  const [canvasMeasure, setCanvasMeasure] = useState<MeasureText | null>(null);
  // A new object for every load, so that the map is measured again with the loaded fonts.
  const [loadedFonts, setLoadedFonts] = useState<{ source: string } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useImperativeHandle(ref, () => ({ getSvgElement: () => svgRef.current }), []);
  const [centerer] = useState(createCenterer);
  const [panner] = useState(createPanner);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!measure) setCanvasMeasure(() => createCanvasMeasurer());
  }, [measure]);

  useEffect(() => watchFonts(source, () => setLoadedFonts({ source })), [source]);

  const measurer = measure ?? canvasMeasure;
  const root = measurer ? parse(source, settings) : null;
  const layout = measurer && root ? layoutMindmap(root, measurer, settings) : null;

  // Runs after every render; the centerer decides whether the view may move.
  useBrowserLayoutEffect(() => {
    const frame = frameRef.current!;
    const view = {
      drawable: layout !== null && visible,
      viewKey,
      content: JSON.stringify([source, settings]),
      fontsReady: loadedFonts?.source === source,
    };
    centerer.sync(view, frame, () =>
      // The centre node is always the first one.
      centerScroll(layout!.nodes[0], layout!, {
        width: frame.clientWidth,
        height: frame.clientHeight,
      })
    );
  });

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
      ref={frameRef}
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
          {layout ? (
            <MindmapSvg
              layout={layout}
              title={mindmapName(source)}
              lineColorMode={settings.lineColorMode}
              onNodeClick={onNodeClick}
              svgRef={svgRef}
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
});
