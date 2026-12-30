export default class Bounds {
  private _x: number;
  private _y: number;
  private _width: number;
  private _height: number;
  private _x1: number;
  private _y1: number;
  private _x2: number;
  private _y2: number;

  constructor(x: number, y: number, width: number, height: number) {
    this._x = x;
    this._x1 = x;
    this._y = y;
    this._y1 = y;
    this._width = width;
    this._height = height;
    this._x2 = x + width;
    this._y2 = y + height;
  }

  get x(): number {
    return this._x;
  }

  get y(): number {
    return this._y;
  }

  get width(): number {
    return this._width;
  }

  get height(): number {
    return this._height;
  }

  get x1(): number {
    return this._x1;
  }

  get y1(): number {
    return this._y1;
  }

  get x2(): number {
    return this._x2;
  }

  get y2(): number {
    return this._y2;
  }
}
