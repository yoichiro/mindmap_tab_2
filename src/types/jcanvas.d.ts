// jCanvas type definitions for TypeScript

declare module 'jcanvas' {
  // This module declaration allows importing jcanvas as a module
}

interface JCanvasDrawOptions {
  // Common properties
  fillStyle?: string;
  strokeStyle?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowX?: number;
  shadowY?: number;
  opacity?: number;
  composite?: string;

  // Layer properties
  layer?: boolean;
  name?: string;
  group?: string;
  index?: number;

  // Position and size
  x?: number;
  y?: number;
  width?: number;
  height?: number;

  // Events
  click?: (layer: JCanvasLayer) => void;
  mouseover?: (layer: JCanvasLayer) => void;
  mouseout?: (layer: JCanvasLayer) => void;
  mousedown?: (layer: JCanvasLayer) => void;
  mouseup?: (layer: JCanvasLayer) => void;
  mousemove?: (layer: JCanvasLayer) => void;
}

interface JCanvasTextOptions extends JCanvasDrawOptions {
  text?: string;
  fontSize?: number | string;
  fontFamily?: string;
  fontStyle?: string;
  fontWeight?: string;
  textAlign?: string;
  textBaseline?: string;
  maxWidth?: number;
  lineHeight?: number;
  cursors?: {
    mouseover?: string;
    mousedown?: string;
    mouseup?: string;
  };
}

interface JCanvasRectOptions extends JCanvasDrawOptions {
  fromCenter?: boolean;
  cornerRadius?: number;
}

interface JCanvasLineOptions extends JCanvasDrawOptions {
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cap?: string;
  join?: string;
  miterLimit?: number;
}

interface JCanvasBezierOptions extends JCanvasDrawOptions {
  x1?: number;
  y1?: number;
  cx1?: number;
  cy1?: number;
  cx2?: number;
  cy2?: number;
  x2?: number;
  y2?: number;
}

interface JCanvasArcOptions extends JCanvasDrawOptions {
  radius?: number;
  start?: number;
  end?: number;
  ccw?: boolean;
}

interface JCanvasLayer {
  name?: string;
  group?: string;
  index?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  [key: string]: unknown;
}

interface JCanvasDefaults {
  fromCenter: boolean;
  layer: boolean;
  strokeWidth: number;
  strokeCap: string;
  strokeJoin: string;
  fillStyle: string;
  strokeStyle: string;
  shadowColor: string;
  shadowBlur: number;
  shadowX: number;
  shadowY: number;
  opacity: number;
  composite: string;
}

declare global {
  interface JQuery {
    // Drawing methods
    drawText(options: JCanvasTextOptions): JQuery;
    drawRect(options: JCanvasRectOptions): JQuery;
    drawLine(options: JCanvasLineOptions): JQuery;
    drawBezier(options: JCanvasBezierOptions): JQuery;
    drawArc(options: JCanvasArcOptions): JQuery;
    drawEllipse(options: JCanvasDrawOptions): JQuery;
    drawPolygon(options: JCanvasDrawOptions): JQuery;
    drawSlice(options: JCanvasDrawOptions): JQuery;
    drawImage(options: JCanvasDrawOptions): JQuery;

    // Layer management
    addLayer(options: JCanvasDrawOptions): JQuery;
    removeLayer(name: string): JQuery;
    removeLayers(name?: string): JQuery;
    removeLayerGroup(group: string): JQuery;
    drawLayer(name: string): JQuery;
    drawLayers(): JQuery;

    // Canvas management
    clearCanvas(options?: { x?: number; y?: number; width?: number; height?: number }): JQuery;
    saveCanvas(): JQuery;
    restoreCanvas(): JQuery;
    rotateCanvas(options: { rotate: number }): JQuery;
    scaleCanvas(options: { scaleX?: number; scaleY?: number }): JQuery;
    translateCanvas(options: { translateX?: number; translateY?: number }): JQuery;

    // Layer querying
    getLayer(name: string | number): JCanvasLayer | null;
    getLayers(callback?: (layer: JCanvasLayer, index: number) => void): JCanvasLayer[];
    getLayerGroup(group: string): JCanvasLayer[];
    getLayerIndex(name: string): number;

    // Layer manipulation
    setLayer(name: string | number, properties: Partial<JCanvasLayer>): JQuery;
    setLayers(
      properties: Partial<JCanvasLayer>,
      callback?: (layer: JCanvasLayer, index: number) => boolean
    ): JQuery;
    setLayerGroup(group: string, properties: Partial<JCanvasLayer>): JQuery;
    moveLayer(name: string | number, index: number): JQuery;

    // Animation
    animateLayer(
      name: string | number,
      properties: Partial<JCanvasLayer>,
      duration?: number,
      easing?: string,
      callback?: () => void
    ): JQuery;
    animateLayerGroup(
      group: string,
      properties: Partial<JCanvasLayer>,
      duration?: number,
      easing?: string,
      callback?: () => void
    ): JQuery;
    stopLayer(name: string | number, clearQueue?: boolean): JQuery;
    stopLayerGroup(group: string, clearQueue?: boolean): JQuery;

    // Event handling
    triggerLayerEvent(name: string | number, event: string): JQuery;
  }

  interface JQueryStatic {
    jCanvas: {
      defaults: JCanvasDefaults;
      detectEvents(canvas: HTMLCanvasElement): void;
      extendObject<T>(object: T, extension: Partial<T>): T;
    };
  }
}

export {};
