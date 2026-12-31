import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Editor } from './Editor';

const out = renderToStaticMarkup(
  <Editor value={'a\r\n\t\tb'} onChange={() => {}} ariaLabel="body" placeholder="write" />
);

describe('Editor markup', () => {
  it('is a labelled, unwrapped native textarea', () => {
    expect(out).toMatch(/<textarea[^>]*aria-label="body"/);
    expect(out).toMatch(/<textarea[^>]*wrap="off"/);
    expect(out).toMatch(/<textarea[^>]*spellCheck="false"/i);
    expect(out).toContain('placeholder="write"');
  });

  it('gives the textarea LF line ends only', () => expect(out).not.toContain('\r'));

  it('draws numbers, band and guides as hidden decoration', () => {
    expect(out.match(/aria-hidden="true"/g)).toHaveLength(3);
    expect(out.match(/class="[^"]*_number_/g)).toHaveLength(2);
    expect(out.match(/class="[^"]*_guide_/g)).toHaveLength(2);
  });

  it('uses no style attribute', () => expect(out).not.toContain('style='));
});
