export default class Token {
  private _text: string;
  private _url: string | null;
  private _bold: boolean;
  private _strikeThrough: boolean;

  constructor(text: string, url: string | null, bold: boolean, strikeThrough: boolean) {
    this._text = text;
    this._url = url;
    this._bold = bold;
    this._strikeThrough = strikeThrough;
  }

  hasUrl() {
    return this._url && this._url.length > 0;
  }

  isBold() {
    return this._bold;
  }

  isStrikeThrough() {
    return this._strikeThrough;
  }

  get text() {
    return this._text;
  }

  get url() {
    return this._url;
  }
}
