import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AlertBanner } from './AlertBanner';
import { Button } from './Button';
import { Card } from './Card';
import { Dialog } from './Dialog';
import { Face } from './Face';
import { LoadingDots } from './LoadingDots';
import { Menu, MenuHeading, MenuItem, MenuSeparator } from './Menu';
import { TextField } from './TextField';
import { colors } from './tokens';

const noop = () => {};
const html = renderToStaticMarkup;

describe('Button', () => {
  it('does not submit forms unless asked to', () => {
    expect(html(<Button>go</Button>)).toContain('type="button"');
    expect(html(<Button type="submit">go</Button>)).toContain('type="submit"');
  });

  it('marks the primary variant', () => {
    expect(html(<Button variant="primary">go</Button>)).toMatch(/class="[^"]*primary/);
    expect(html(<Button>go</Button>)).not.toContain('primary');
  });

  it('marks the danger variant', () => {
    expect(html(<Button variant="danger">go</Button>)).toMatch(/class="[^"]*danger/);
    expect(html(<Button>go</Button>)).not.toContain('danger');
  });

  it('marks a block button', () => {
    expect(html(<Button block>go</Button>)).toMatch(/class="[^"]*block/);
    expect(html(<Button>go</Button>)).not.toContain('block');
  });

  it('can be disabled', () => {
    expect(html(<Button disabled>go</Button>)).toContain('disabled=""');
    expect(html(<Button>go</Button>)).not.toContain('disabled');
  });
});

describe('TextField', () => {
  it('ties the label to the input and passes the input attributes', () => {
    const out = html(
      <TextField label="Mail" type="email" value="a@b.c" onChange={noop} autoComplete="username" />
    );
    const id = /<label[^>]*for="([^"]+)"/.exec(out)?.[1];
    expect(id).toBeTruthy();
    expect(out).toContain(`id="${id}"`);
    expect(out).toContain('type="email"');
    expect(out).toContain('value="a@b.c"');
    expect(out.toLowerCase()).toContain('autocomplete="username"');
    expect(out).not.toContain('disabled');
  });

  it('can be disabled', () => {
    expect(
      html(<TextField label="p" type="password" value="" onChange={noop} disabled />)
    ).toContain('disabled=""');
  });
});

describe('Card', () => {
  it('keeps the extra class name', () => {
    expect(html(<Card className="extra">x</Card>)).toMatch(/class="[^"]*card[^"]* extra"/);
  });
});

describe('AlertBanner', () => {
  it('announces itself, shows a sad face and the action', () => {
    const out = html(<AlertBanner action={<b>retry</b>}>broken</AlertBanner>);
    expect(out).toContain('role="alert"');
    expect(out).toContain('data-face="sad"');
    expect(out).toContain('broken');
    expect(out).toContain('<b>retry</b>');
  });
});

describe('Face', () => {
  it.each(['logo', 'happy', 'sad', 'status'] as const)('draws %s as decorative svg', kind => {
    const out = html(<Face kind={kind} size={20} />);
    expect(out).toContain('<svg');
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain('width="20"');
    expect(out).toContain('height="20"');
    expect(out).toContain(`stroke="${colors.ink}"`);
  });

  it('gives each kind its own face colour', () => {
    expect(html(<Face kind="logo" size={30} />)).toContain(`fill="${colors.surface}"`);
    expect(html(<Face kind="happy" size={54} />)).toContain(`fill="${colors.yellow}"`);
    expect(html(<Face kind="sad" size={20} />)).toContain(`fill="${colors.alertBg}"`);
    expect(html(<Face kind="status" size={16} />)).toContain(`fill="${colors.yellow}"`);
  });
});

describe('LoadingDots', () => {
  it('draws three decorative dots in two sizes', () => {
    const small = html(<LoadingDots />);
    expect(small).toContain('aria-hidden="true"');
    expect(small.match(/<i\b/g)).toHaveLength(3);
    expect(small).toContain('data-size="small"');
    expect(html(<LoadingDots size="large" />)).toContain('data-size="large"');
  });
});

describe('Menu', () => {
  const out = html(
    <Menu label="History">
      <MenuHeading>head</MenuHeading>
      <MenuItem onSelect={noop}>plain</MenuItem>
      <MenuSeparator />
      <MenuItem selected onSelect={noop}>
        on
      </MenuItem>
      <MenuItem selected={false} onSelect={noop}>
        off
      </MenuItem>
    </Menu>
  );

  it('wires the trigger to a popover menu', () => {
    const id = /commandfor="([^"]+)"/.exec(out)?.[1];
    expect(id).toBeTruthy();
    expect(out).toContain('command="toggle-popover"');
    expect(out).toContain('aria-haspopup="menu"');
    expect(out).toContain('aria-expanded="false"');
    expect(out).toContain(`id="${id}"`);
    expect(out).toContain('popover="auto"');
    expect(out).toContain('role="menu"');
    const triggerId = /aria-labelledby="([^"]+)"/.exec(out)?.[1];
    expect(out).toMatch(new RegExp(`<button[^>]*id="${triggerId}"`));
  });

  it('gives items menu roles and marks the selected one', () => {
    expect(out).toMatch(/role="menuitem"[^>]*>plain</);
    expect(out).toMatch(/role="menuitemradio"[^>]*aria-checked="true"[^>]*>on</);
    expect(out).toMatch(/role="menuitemradio"[^>]*aria-checked="false"[^>]*>off</);
    expect(out).not.toMatch(/aria-checked="[^"]*"[^>]*>plain</);
  });

  it('aligns an end menu to the end of its trigger', () => {
    const end = html(
      <Menu label="Session" align="end">
        x
      </Menu>
    );
    expect(end).toContain('data-align="end"');
    expect(out).toContain('data-align="start"');
  });

  it('keeps items out of the tab order, and headings unfocusable', () => {
    expect(out.match(/tabindex="-1"[^>]*role="menuitem/g)).toHaveLength(3);
    expect(out).toMatch(/<div[^>]*role="presentation"[^>]*>head</);
    expect(out).not.toMatch(/<div[^>]*tabindex[^>]*>head</);
    expect(out).toContain('<hr');
  });

  it('can disable a menu item', () => {
    const disabledOut = html(
      <Menu label="Edit">
        <MenuItem disabled onSelect={noop}>
          Delete…
        </MenuItem>
      </Menu>
    );
    expect(disabledOut).toContain('disabled=""');
  });
});

describe('Dialog', () => {
  const dialog = (dismissible: boolean) =>
    html(
      <Dialog open={false} dismissible={dismissible} onClose={noop} label="Log in">
        body
      </Dialog>
    );

  it('is a named native dialog', () => {
    expect(dialog(true)).toMatch(/<dialog[^>]*aria-label="Log in"/);
    expect(dialog(true)).toContain('body');
  });

  it('allows light dismiss only when dismissible', () => {
    expect(dialog(true)).toContain('closedby="any"');
    expect(dialog(false)).toContain('closedby="none"');
  });

  it('applies panelWide only when size is wide, with zero style attributes', () => {
    expect(dialog(true)).not.toContain('panelWide');

    const wide = html(
      <Dialog open={false} dismissible onClose={noop} label="Calendar" size="wide">
        body
      </Dialog>
    );
    expect(wide).toMatch(/class="[^"]*panel[^"]*panelWide/);
    expect(wide).not.toContain('style=');
  });
});
