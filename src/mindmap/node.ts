import Token from './token';

export default class Node {
  private _tokens: Token[];
  private _children: Node[];
  private _parent: Node | null;
  private _id: number | null;
  private _source: string;
  private _position: number;

  constructor(source: string, position: number) {
    this._tokens = [];
    this._children = [];
    this._parent = null;
    this._id = null;
    this._source = source ? source.trim() : '';
    this._parseText(this._source);
    this._position = position;
  }

  get position() {
    return this._position;
  }

  get id() {
    return this._id;
  }

  set id(id: number | null) {
    this._id = id;
  }

  get tokens() {
    return this._tokens;
  }

  get children() {
    return this._children;
  }

  get parent(): Node | null {
    return this._parent;
  }

  /** The original line with surrounding whitespace removed. */
  get source(): string {
    return this._source;
  }

  _parseText(source: string) {
    const tempTokens = this._parseUrl(source);
    tempTokens.forEach(token => {
      if (token.hasUrl()) {
        this._tokens.push(token);
      } else {
        this._parseStrikeThrough(token).forEach(x => {
          this._parseBold(x).forEach(y => {
            this._tokens.push(y);
          });
        });
      }
    });
  }

  _parseStrikeThrough(token: Token) {
    const source = token.text;
    const re = /~~(.+?)~~/g;
    let pos = 0;
    let rs = re.exec(source);
    const tempTokens = [];
    while (rs) {
      if (pos < rs.index) {
        tempTokens.push(new Token(source.substring(pos, rs.index), null, token.isBold(), false));
      }
      const text = rs[1];
      tempTokens.push(new Token(text, null, token.isBold(), true));
      pos = rs.index + rs[0].length;
      rs = re.exec(source);
    }
    if (pos < source.length) {
      tempTokens.push(new Token(source.substring(pos), null, token.isBold(), false));
    }
    return tempTokens;
  }

  _parseBold(token: Token) {
    const source = token.text;
    const re = /\*\*(.+?)\*\*/g;
    let pos = 0;
    let rs = re.exec(source);
    const tempTokens = [];
    while (rs) {
      if (pos < rs.index) {
        tempTokens.push(
          new Token(source.substring(pos, rs.index), null, false, token.isStrikeThrough())
        );
      }
      const text = rs[1];
      tempTokens.push(new Token(text, null, true, token.isStrikeThrough()));
      pos = rs.index + rs[0].length;
      rs = re.exec(source);
    }
    if (pos < source.length) {
      tempTokens.push(new Token(source.substring(pos), null, false, token.isStrikeThrough()));
    }
    return tempTokens;
  }

  _parseUrl(source: string) {
    const re = /\[(.+?)]\((.+?)\)/g;
    let pos = 0;
    let rs = re.exec(source);
    const tempTokens = [];
    while (rs) {
      if (pos < rs.index) {
        tempTokens.push(new Token(source.substring(pos, rs.index), null, false, false));
      }
      const text = rs[1];
      const url = rs[2];
      tempTokens.push(new Token(text, url, false, false));
      pos = rs.index + rs[0].length;
      rs = re.exec(source);
    }
    if (pos < source.length) {
      tempTokens.push(new Token(source.substring(pos), null, false, false));
    }
    return tempTokens;
  }

  get text() {
    return this._tokens
      .map(token => {
        return token.text;
      })
      .join('');
  }

  get html() {
    return this._tokens
      .map(token => {
        return token.toHtml();
      })
      .join('');
  }

  static root(text: string) {
    return new Node(text, 0);
  }

  add(text: string, position: number, callback: (node: Node) => void) {
    const child = new Node(text, position);
    child.setParent(this);
    this._children.push(child);
    if (callback) {
      callback(child);
    }
    return this;
  }

  setParent(parent: Node | null) {
    this._parent = parent;
  }

  isRoot() {
    return this._parent == null;
  }

  isLeaf() {
    return this._children.length === 0;
  }

  static visit(node: Node, callback: (node: Node) => void) {
    callback(node);
    node._children.forEach(child => {
      Node.visit(child, callback);
    });
  }
}
