import { describe, expect, it } from 'vitest';
import { parse } from './parser';
import { formatHtml, formatMarkdown, formatPlainText } from './exportText';

describe('formatPlainText', () => {
  it('returns the source text as-is', () => {
    const source = 'Root\n    Child 1\n    Child 2';
    expect(formatPlainText(source)).toBe(source);
  });
});

describe('formatMarkdown', () => {
  it('formats a single root node as a top-level bullet', () => {
    const root = parse('Root')!;
    expect(formatMarkdown(root)).toBe('* Root\n');
  });

  it('formats nested nodes with 2-space indentation', () => {
    const root = parse('Root\n    Child A\n        Grandchild\n    Child B')!;
    expect(formatMarkdown(root)).toBe('* Root\n  * Child A\n    * Grandchild\n  * Child B\n');
  });
});

describe('formatHtml', () => {
  it('formats nested nodes as <ul><li> lists', () => {
    const root = parse('Root\n    Child A\n        Grandchild\n    Child B')!;
    expect(formatHtml(root)).toBe(
      '<ul><li>Root<ul><li>Child A<ul><li>Grandchild</li></ul></li><li>Child B</li></ul></li></ul>'
    );
  });

  it('escapes HTML special characters in text', () => {
    const root = parse('A & B <script>"alert"</script> \'x\'')!;
    expect(formatHtml(root)).toBe(
      '<ul><li>A &amp; B &lt;script&gt;&quot;alert&quot;&lt;/script&gt; &#39;x&#39;</li></ul>'
    );
  });

  it('renders http and https URLs as links and escapes href/text', () => {
    const root = parse(
      'Visit [Docs & Guide](https://example.com/?a=1&b=2) and [Local](http://localhost:3000)'
    )!;
    expect(formatHtml(root)).toBe(
      '<ul><li>Visit <a href="https://example.com/?a=1&amp;b=2">Docs &amp; Guide</a> and <a href="http://localhost:3000">Local</a></li></ul>'
    );
  });

  it('renders non-http/https URLs as escaped plain text without <a>', () => {
    const root = parse('Click [<b>"xss"</b>](javascript:alert) or [FTP](ftp://example.com)')!;
    expect(formatHtml(root)).toBe(
      '<ul><li>Click &lt;b&gt;&quot;xss&quot;&lt;/b&gt; or FTP</li></ul>'
    );
  });

  it('wraps bold and strikethrough tokens in <strong> and <del>', () => {
    const root = parse('**bold** ~~strike~~ ~~**both**~~')!;
    expect(formatHtml(root)).toBe(
      '<ul><li><strong>bold</strong> <del>strike</del> <del><strong>both</strong></del></li></ul>'
    );
  });

  it('omits struck-through lines when parsed with filterStrikeThrough: true', () => {
    const root = parse('Root\n    Keep\n    ~~Drop~~', {
      filterStrikeThrough: true,
    })!;
    expect(formatMarkdown(root)).toBe('* Root\n  * Keep\n');
    expect(formatHtml(root)).toBe('<ul><li>Root<ul><li>Keep</li></ul></li></ul>');
  });
});
