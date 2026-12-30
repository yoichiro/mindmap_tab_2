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

  toHtml() {
    if (this.hasUrl()) {
      return "<a href='" + this._url + "'>" + this.escapeHTML(this._text) + '</a>';
    } else if (this.isBold()) {
      return '<span><b>' + this.escapeHTML(this._text) + '</b></span>';
    } else if (this.isStrikeThrough()) {
      return '<span><s>' + this.escapeHTML(this._text) + '</s></span>';
    } else {
      return '<span>' + this.escapeHTML(this._text) + '</span>';
    }
  }

  escapeHTML(html: string) {
    const e = document.createElement('div');
    e.appendChild(document.createTextNode(html));
    return e.innerHTML;
  }

  get text() {
    return this._text;
  }

  get url() {
    return this._url;
  }
}
