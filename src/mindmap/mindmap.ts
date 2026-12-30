import Bounds from './bounds';
import Node from './node';
import $ from 'jquery';
import 'jcanvas';

const DEFAULT_TEXT_FONT_SIZE = 14;
const TEXT_FONT_FAMILY = 'sans-serif';
const NODE_MARGIN_WIDTH = 25;
const NODE_MARGIN_HEIGHT = 15;
const NODE_LINE_MARGIN = 5;
const CENTER_NODE_MARGIN = 5;
const LINE_COLORS = ['#0000AA', '#00AA00', '#00AAAA', '#AA0000', '#AA00AA', '#AAAA00'];
const DEFAULT_LINE_COLOR = 'gray';

type CanvasSize = {
  width: number;
  height: number;
  leftNodesWidth: number;
  rightNodesWidth: number;
  centerNodeWidth: number;
  leftHeight: number;
  rightHeight: number;
};

type MindMapCallback = {
  jumpCaretTo: (position: number) => void;
};

export default class MindMap {
  private canvasDom_: HTMLCanvasElement;
  private canvas_: JQuery<HTMLCanvasElement>;
  private lineColorIndex: number = 0;
  private newtab: MindMapCallback;

  constructor(newtab: MindMapCallback, targetElementId: string) {
    this.newtab = newtab;
    $.jCanvas.defaults.fromCenter = false;
    $.jCanvas.defaults.layer = true;
    const e = document.querySelector<HTMLCanvasElement>(targetElementId);
    if (e === null) {
      throw new Error(`Element with id ${targetElementId} not found.`);
    }
    this.canvasDom_ = e;
    this._setupCanvasMoving();
    this.canvas_ = $(this.canvasDom_);
    this._initializeCanvas();
  }

  // Public functions

  draw(root: Node) {
    this.clear();

    this._adjustFontSize();

    this._setNodeId(root);

    let leftChildren = null,
      rightChildren = null;
    [leftChildren, rightChildren] = this._divideBalancedNodes(root);

    const leftMaxTextLengthNodes = this._getMaxTextLengthNodes(leftChildren);
    const rightMaxTextLengthNodes = this._getMaxTextLengthNodes(rightChildren);

    const leftLeafCount = this._getAllLeafCount(leftChildren);
    const rightLeafCount = this._getAllLeafCount(rightChildren);

    const canvasSize = this._getCanvasSize(
      root,
      leftLeafCount,
      rightLeafCount,
      leftMaxTextLengthNodes,
      rightMaxTextLengthNodes
    );
    this._drawBackgroundColor(canvasSize);

    if (root.id === null) {
      throw new Error('Root node id is null.');
    }

    const centerNodeBounds = this._drawCenterNode(
      canvasSize.leftNodesWidth,
      Math.max(canvasSize.height / 2 - this._getFontSize() - CENTER_NODE_MARGIN, 0),
      String(root.id),
      root.text,
      root.position
    );

    let leftHeightMargin = 0;
    let rightHeightMargin = 0;
    if (canvasSize.leftHeight < canvasSize.rightHeight) {
      leftHeightMargin = (canvasSize.rightHeight - canvasSize.leftHeight) / 2;
    } else {
      rightHeightMargin = (canvasSize.leftHeight - canvasSize.rightHeight) / 2;
    }
    this._drawLeftNodeChildrenFromCenterNode(leftChildren, centerNodeBounds, leftHeightMargin);
    this._drawRightNodeChildrenFromCenterNode(rightChildren, centerNodeBounds, rightHeightMargin);

    this._adjustCanvasSize(canvasSize);
  }

  clear() {
    this.canvas_.removeLayers();
    this.canvas_.drawLayers();
    this._resetLineColorIndex();
  }

  saveAsImage(title: string, format: string) {
    this.canvasDom_.toBlob(blob => {
      if (blob === null) {
        throw new Error('Failed to create image blob.');
      }
      const anchor = document.createElement('a');
      const url = window.URL.createObjectURL(blob);
      anchor.href = url;
      anchor.target = '_blank';
      anchor.download = title + '.' + format;
      anchor.click();
    }, 'image/' + format);
  }

  changeLineColorMode(state: boolean) {
    localStorage.lineColorMode = state;
  }

  // Private functions

  private _getFontSize() {
    return Number(localStorage.fontSize || DEFAULT_TEXT_FONT_SIZE);
  }

  private _adjustFontSize() {
    this.canvasDom_.style.fontSize = this._getFontSize() + 'px';
    const graphic2d = this.canvasDom_.getContext('2d');
    if (graphic2d === null) {
      throw new Error('Failed to get 2D context from canvas.');
    }
    graphic2d.font = this._getFontSize() + 'px ' + TEXT_FONT_FAMILY;
  }

  private _getNodeHeight() {
    return this._getFontSize() + NODE_LINE_MARGIN + 1;
  }

  private _getNodeHeightWithMargin() {
    return this._getNodeHeight() + NODE_MARGIN_HEIGHT;
  }

  private _resetLineColorIndex() {
    this.lineColorIndex = 0;
  }

  private _changeLineColorIndex() {
    this.lineColorIndex += 1;
    if (LINE_COLORS.length <= this.lineColorIndex) {
      this.lineColorIndex = 0;
    }
  }

  private _getLineColor() {
    const lineColorMode = JSON.parse(localStorage.lineColorMode || 'false');
    if (lineColorMode) {
      return LINE_COLORS[this.lineColorIndex];
    } else {
      return DEFAULT_LINE_COLOR;
    }
  }

  private _setupCanvasMoving() {
    let x: number, y: number, sx: number, sy: number, dragging: boolean;
    this.canvasDom_.addEventListener('mousedown', e => {
      x = e.pageX;
      y = e.pageY;
      if (this.canvasDom_.parentNode === null) {
        throw new Error('Canvas parent node is null.');
      }
      sx = (this.canvasDom_.parentNode as Element).scrollLeft;
      sy = (this.canvasDom_.parentNode as Element).scrollTop;
      dragging = true;
      this.canvasDom_.style.cursor = 'move';
    });
    this.canvasDom_.addEventListener('mousemove', e => {
      if (dragging) {
        if (this.canvasDom_.parentNode === null) {
          throw new Error('Canvas parent node is null.');
        }
        (this.canvasDom_.parentNode as Element).scrollLeft = sx - (e.pageX - x);
        (this.canvasDom_.parentNode as Element).scrollTop = sy - (e.pageY - y);
      }
    });
    this.canvasDom_.addEventListener('mouseup', () => {
      dragging = false;
      this.canvasDom_.style.cursor = 'default';
    });
    this.canvasDom_.addEventListener('mouseleave', () => {
      dragging = false;
      this.canvasDom_.style.cursor = 'default';
    });
    this.canvasDom_.addEventListener('touchstart', e => {
      x = e.changedTouches[0].pageX;
      y = e.changedTouches[0].pageY;
      if (this.canvasDom_.parentNode === null) {
        throw new Error('Canvas parent node is null.');
      }
      sx = (this.canvasDom_.parentNode as Element).scrollLeft;
      sy = (this.canvasDom_.parentNode as Element).scrollTop;
      dragging = true;
      this.canvasDom_.style.cursor = 'move';
    });
    this.canvasDom_.addEventListener('touchmove', e => {
      if (dragging) {
        if (this.canvasDom_.parentNode === null) {
          throw new Error('Canvas parent node is null.');
        }
        (this.canvasDom_.parentNode as Element).scrollLeft = sx - (e.changedTouches[0].pageX - x);
        (this.canvasDom_.parentNode as Element).scrollTop = sy - (e.changedTouches[0].pageY - y);
      }
    });
    this.canvasDom_.addEventListener('touchend', () => {
      dragging = false;
      this.canvasDom_.style.cursor = 'default';
    });
  }

  private _setNodeId(node: Node) {
    let id = 0;
    Node.visit(node, x => {
      x.id = id;
      id += 1;
    });
  }

  private _adjustCanvasSize(canvasSize: CanvasSize) {
    this.canvas_.attr('width', canvasSize.width);
    this.canvas_.attr('height', canvasSize.height);
    this.canvas_.drawLayers();
  }

  private _sum(x: number[]) {
    if (x.length > 0) {
      return x.reduce((p: number, c: number) => {
        return p + c;
      }, 0);
    } else {
      return 0;
    }
  }

  private _measureText(text: string) {
    const context = this.canvasDom_.getContext('2d');
    if (context === null) {
      throw new Error('Failed to get 2D context from canvas.');
    }
    return context.measureText(text).width;
  }

  private _drawText(
    x: number,
    y: number,
    name: string,
    text: string,
    position: number,
    bold: boolean,
    strikeThrough: boolean
  ) {
    this.canvas_.drawText({
      fillStyle: strikeThrough ? 'lightgray' : bold ? 'red' : 'black',
      // strokeStyle: 'black',
      strokeWidth: 0,
      x: x,
      y: y,
      fontSize: this._getFontSize(),
      fontFamily: TEXT_FONT_FAMILY,
      text: text,
      name: name + '-text',
      click: (position => {
        return () => {
          this.newtab.jumpCaretTo(position);
        };
      })(position),
    });
    return this.canvas_.getLayer(name + '-text');
  }

  private _drawLink(x: number, y: number, name: string, text: string, url: string) {
    this.canvas_.drawText({
      fillStyle: 'blue',
      // strokeStyle: 'black',
      strokeWidth: 0,
      x: x,
      y: y,
      fontSize: this._getFontSize(),
      fontFamily: TEXT_FONT_FAMILY,
      text: text,
      name: name + '-text',
      click: (url => {
        return () => {
          window.open(url);
        };
      })(url),
      cursors: {
        mouseover: 'pointer',
      },
    });
    return this.canvas_.getLayer(name + '-text');
  }

  private _initializeCanvas() {
    const dummyTextLayer = this._drawText(0, 0, 'dummy', '', 0, false, false);
    if (dummyTextLayer === null) {
      throw new Error('Failed to create dummy text layer.');
    }
    this.canvas_.removeLayer(dummyTextLayer.name).drawLayers();
  }

  private _drawRect(x: number, y: number, width: number, height: number, name: string) {
    this.canvas_.drawRect({
      strokeStyle: 'gray',
      strokeWidth: 1,
      x: x,
      y: y,
      width: width,
      height: height,
      cornerRadius: 5,
      name: name + '-rect',
      intangible: true,
    });
    return this.canvas_.getLayer(name + '-rect');
  }

  private _drawLine(x1: number, y1: number, x2: number, y2: number, name: string) {
    this.canvas_.drawLine({
      strokeStyle: this._getLineColor(),
      strokeWidth: 1,
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      name: name + '-line',
    });
    return this.canvas_.getLayer(name + '-line');
  }

  private _drawCenterNode(x: number, y: number, name: string, text: string, position: number) {
    const textLayer = this._drawText(
      x + CENTER_NODE_MARGIN,
      y + CENTER_NODE_MARGIN,
      name,
      text,
      position,
      false,
      false
    );
    if (textLayer === null) {
      throw new Error('Failed to create center node text layer.');
    }
    if (textLayer.width === undefined) {
      throw new Error('Text layer width is undefined.');
    }
    if (textLayer.height === undefined) {
      throw new Error('Text layer height is undefined.');
    }
    const width = textLayer.width + CENTER_NODE_MARGIN * 2;
    const height = textLayer.height + CENTER_NODE_MARGIN * 2;
    this._drawRect(x, y, width, height, name);
    return new Bounds(x, y, width, height);
  }

  private _drawNode(x: number, y: number, isLeftBase: boolean, node: Node) {
    if (node.id === null) {
      throw new Error('Node id is null.');
    }
    const textWidth = this._measureText(node.text);
    if (isLeftBase) {
      // this._drawText(x, y, node.id, node.text);
      this._drawTokens(x, y, node);
      this._drawLine(
        x,
        y + this._getFontSize() + NODE_LINE_MARGIN,
        x + textWidth,
        y + this._getFontSize() + NODE_LINE_MARGIN,
        String(node.id)
      );
      return new Bounds(x, y, textWidth, this._getFontSize() + NODE_LINE_MARGIN);
    } else {
      // this._drawText(x - textWidth, y, node.id, node.text);
      this._drawTokens(x - textWidth, y, node);
      this._drawLine(
        x - textWidth,
        y + this._getFontSize() + NODE_LINE_MARGIN,
        x,
        y + this._getFontSize() + NODE_LINE_MARGIN,
        String(node.id)
      );
      return new Bounds(x - textWidth, y, textWidth, this._getFontSize() + NODE_LINE_MARGIN);
    }
  }

  private _drawTokens(x: number, y: number, node: Node) {
    let cx = x;
    node.tokens.forEach((token, index) => {
      let layer;
      if (token.hasUrl()) {
        if (token.url === null) {
          throw new Error('Token URL is null.');
        }
        layer = this._drawLink(cx, y, node.id + '-' + index, token.text, token.url);
      } else {
        layer = this._drawText(
          cx,
          y,
          node.id + '-' + index,
          token.text,
          node.position,
          token.isBold(),
          token.isStrikeThrough()
        );
      }
      if (layer === null) {
        throw new Error('Failed to create token layer.');
      }
      if (layer.width === undefined) {
        throw new Error('Layer width is undefined.');
      }
      cx = cx + layer.width;
    });
  }

  private _connectNodeToCenterNode(nodeBounds: Bounds, centerNodeBounds: Bounds, name: string) {
    const isLeft = nodeBounds.x2 < centerNodeBounds.x1;
    const x1 = isLeft ? nodeBounds.x2 : nodeBounds.x1;
    const y1 = nodeBounds.y1 + nodeBounds.height;
    const cx1 = isLeft ? centerNodeBounds.x1 : centerNodeBounds.x1 + centerNodeBounds.width;
    const cy1 = nodeBounds.y1 + nodeBounds.height;
    const cx2 = isLeft ? nodeBounds.x2 : nodeBounds.x1;
    const cy2 = centerNodeBounds.y1 + centerNodeBounds.height / 2;
    const x2 = isLeft ? centerNodeBounds.x1 : centerNodeBounds.x2;
    const y2 = centerNodeBounds.y1 + centerNodeBounds.height / 2;
    this.canvas_.drawBezier({
      strokeStyle: this._getLineColor(),
      strokeWidth: 1,
      x1: x1,
      y1: y1,
      cx1: cx1,
      cy1: cy1,
      cx2: cx2,
      cy2: cy2,
      x2: x2,
      y2: y2,
      name: name + '-bezier',
    });
  }

  private _connectNodes(parentBounds: Bounds, childBounds: Bounds, name: string) {
    const isLeft = childBounds.x2 < parentBounds.x1;
    const x1 = isLeft ? childBounds.x2 : childBounds.x1;
    const y1 = childBounds.y1 + childBounds.height;
    const cx1 = isLeft ? parentBounds.x1 : parentBounds.x1 + parentBounds.width;
    const cy1 = childBounds.y1 + childBounds.height;
    const cx2 = isLeft ? childBounds.x2 : childBounds.x1;
    const cy2 = parentBounds.y2;
    const x2 = isLeft ? parentBounds.x1 : parentBounds.x2;
    const y2 = parentBounds.y2;
    this.canvas_.drawBezier({
      strokeStyle: this._getLineColor(),
      strokeWidth: 1,
      x1: x1,
      y1: y1,
      cx1: cx1,
      cy1: cy1,
      cx2: cx2,
      cy2: cy2,
      x2: x2,
      y2: y2,
      name: name + '-bezier',
    });
  }

  private _getLeafCount(node: Node) {
    let leafCount = 0;
    Node.visit(node, x => {
      if (x.isLeaf()) {
        leafCount += 1;
      }
    });
    return leafCount;
  }

  private _getDivideIndex(root: Node) {
    const leafCountList = root.children.map(child => {
      return this._getLeafCount(child);
    });
    let minDelta: number | null = null;
    let divideIndex = null;
    leafCountList.forEach((leafCount, index) => {
      if (index < leafCountList.length - 1) {
        const sum = (prev: number, current: number) => {
          return prev + current;
        };
        const leftSum = leafCountList.slice(0, index + 1).reduce(sum);
        const rightSum = leafCountList.slice(index + 1).reduce(sum);
        const delta = Math.abs(leftSum - rightSum);
        if (minDelta !== null) {
          if (delta < minDelta) {
            minDelta = delta;
            divideIndex = index;
          }
        } else {
          minDelta = delta;
          divideIndex = index;
        }
      }
    });
    return divideIndex;
  }

  private _divideBalancedNodes(root: Node) {
    const wingMode = localStorage.wingMode || 'both';
    if (wingMode === 'both') {
      const divideIndex = this._getDivideIndex(root);
      if (divideIndex === null) {
        throw new Error('Divide index is null.');
      }
      const left = root.children.slice(0, divideIndex + 1);
      const right = root.children.slice(divideIndex + 1);
      return [left, right];
    } else if (wingMode === 'right') {
      return [[], root.children];
    } else {
      return [root.children, []];
    }
  }

  private _getAllTextLength(nodes: Node[]) {
    if (nodes.length > 0) {
      const sizes = nodes.map(x => {
        return this._measureText(x.text);
      });
      sizes.push((sizes.length - 1) * NODE_MARGIN_WIDTH);
      return this._sum(sizes);
    } else {
      return 0;
    }
  }

  private _getMaxTextLengthNodes(children: Node[]) {
    let maxLengthNodes: Node[] = [];
    const traverse = (children: Node[], prev: Node[]) => {
      children.forEach(node => {
        const nodes = prev.slice();
        nodes.push(node);
        if (node.isLeaf()) {
          if (this._getAllTextLength(maxLengthNodes) < this._getAllTextLength(nodes)) {
            maxLengthNodes = nodes;
          }
        } else {
          traverse(node.children, nodes);
        }
      });
    };
    traverse(children, []);
    return maxLengthNodes;
  }

  private _getAllLeafCount(nodes: Node[]) {
    return this._sum(
      nodes.map(node => {
        return this._getLeafCount(node);
      })
    );
  }

  private _getCanvasSize(
    root: Node,
    leftLeafCount: number,
    rightLeafCount: number,
    leftMaxTextLengthNodes: Node[],
    rightMaxTextLengthNodes: Node[]
  ) {
    const getWidth = (nodes: Node[]) => {
      return this._sum(
        nodes.map(node => {
          return this._measureText(node.text) + NODE_MARGIN_WIDTH;
        })
      );
    };
    const leftNodesWidth = getWidth(leftMaxTextLengthNodes);
    const rightNodesWidth = getWidth(rightMaxTextLengthNodes);
    const centerNodeWidth = this._measureText(root.text) + CENTER_NODE_MARGIN * 2 + 1;
    const width = leftNodesWidth + rightNodesWidth + centerNodeWidth;
    const height = Math.max(
      this._getNodeHeightWithMargin() * Math.max(leftLeafCount, rightLeafCount),
      this._getFontSize() + CENTER_NODE_MARGIN * 2
    );
    const leftHeight = this._getNodeHeightWithMargin() * leftLeafCount;
    const rightHeight = this._getNodeHeightWithMargin() * rightLeafCount;
    return {
      width: width,
      height: height,
      leftNodesWidth: leftNodesWidth,
      rightNodesWidth: rightNodesWidth,
      centerNodeWidth: centerNodeWidth,
      leftHeight: leftHeight,
      rightHeight: rightHeight,
    };
  }

  private _drawLeftNodeChildrenFromNode(
    children: Node[],
    parentNodeBounds: Bounds,
    baseHeight: number
  ) {
    let currentHeight = baseHeight;
    children.forEach(node => {
      const allNodesHeight = this._getLeafCount(node) * this._getNodeHeightWithMargin();
      const y = currentHeight + allNodesHeight / 2 - this._getNodeHeight() / 2;
      const x = parentNodeBounds.x - NODE_MARGIN_WIDTH;
      const nodeBounds = this._drawNode(x, y, false, node);
      this._connectNodes(parentNodeBounds, nodeBounds, String(node.id));
      this._drawLeftNodeChildrenFromNode(node.children, nodeBounds, currentHeight);
      currentHeight += allNodesHeight;
    });
  }

  private _drawLeftNodeChildrenFromCenterNode(
    children: Node[],
    centerNodeBounds: Bounds,
    topMargin: number
  ) {
    let currentHeight = topMargin;
    children.forEach(node => {
      const allNodesHeight = this._getLeafCount(node) * this._getNodeHeightWithMargin();
      const y = currentHeight + allNodesHeight / 2 - this._getNodeHeight() / 2;
      const x = centerNodeBounds.x - NODE_MARGIN_WIDTH;
      const nodeBounds = this._drawNode(x, y, false, node);
      this._connectNodeToCenterNode(nodeBounds, centerNodeBounds, String(node.id));
      this._drawLeftNodeChildrenFromNode(node.children, nodeBounds, currentHeight);
      currentHeight += allNodesHeight;
      this._changeLineColorIndex();
    });
  }

  private _drawRightNodeChildrenFromNode(
    children: Node[],
    parentNodeBounds: Bounds,
    baseHeight: number
  ) {
    let currentHeight = baseHeight;
    children.forEach(node => {
      const allNodesHeight = this._getLeafCount(node) * this._getNodeHeightWithMargin();
      const y = currentHeight + allNodesHeight / 2 - this._getNodeHeight() / 2;
      const x = parentNodeBounds.x2 + NODE_MARGIN_WIDTH;
      const nodeBounds = this._drawNode(x, y, true, node);
      this._connectNodes(parentNodeBounds, nodeBounds, String(node.id));
      this._drawRightNodeChildrenFromNode(node.children, nodeBounds, currentHeight);
      currentHeight += allNodesHeight;
    });
  }

  private _drawRightNodeChildrenFromCenterNode(
    children: Node[],
    centerNodeBounds: Bounds,
    topMargin: number
  ) {
    let currentHeight = topMargin;
    children.forEach(node => {
      const allNodesHeight = this._getLeafCount(node) * this._getNodeHeightWithMargin();
      const y = currentHeight + allNodesHeight / 2 - this._getNodeHeight() / 2;
      const x = centerNodeBounds.x2 + NODE_MARGIN_WIDTH;
      const nodeBounds = this._drawNode(x, y, true, node);
      this._connectNodeToCenterNode(nodeBounds, centerNodeBounds, String(node.id));
      this._drawRightNodeChildrenFromNode(node.children, nodeBounds, currentHeight);
      currentHeight += allNodesHeight;
      this._changeLineColorIndex();
    });
  }

  _drawBackgroundColor(canvasSize: CanvasSize) {
    this.canvas_.drawRect({
      fillStyle: 'white',
      x: 0,
      y: 0,
      width: canvasSize.width,
      height: canvasSize.height,
    });
  }
}
