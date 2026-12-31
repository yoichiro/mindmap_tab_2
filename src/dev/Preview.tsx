// Development-only page that shows every component in every state (npm run ui).
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Editor, type EditorHandle } from '../editor/Editor';
import { MindmapView } from '../mindmap/MindmapView';
import { DEFAULT_SETTINGS, type Settings } from '../settings/settings';
import '../ui/base.css';
import { AlertBanner } from '../ui/AlertBanner';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Dialog } from '../ui/Dialog';
import { Face } from '../ui/Face';
import { LoadingDots } from '../ui/LoadingDots';
import { Menu, MenuHeading, MenuItem, MenuSeparator } from '../ui/Menu';
import { TextField } from '../ui/TextField';
import { applyTokens } from '../ui/tokens';
import { AppSamples } from './AppSamples';
import styles from './Preview.module.css';

const NAMES = [
  'Weekend Trip',
  'Reading List',
  'A very very long mindmap title that gets truncated with an ellipsis at the end',
];
const MANY = Array.from({ length: 30 }, (_, i) => `Mindmap ${i + 1}`);
const FACES = ['logo', 'happy', 'sad', 'status'] as const;

const SAMPLE = [
  'Weekend Trip',
  '\tGear',
  '\t\tTent',
  '\t\t**Sleeping bag**',
  '\t\t~~Lantern~~',
  '\tDestination',
  '\t\t[Lakeside](https://example.com)',
  '    Food',
  '        Curry',
  '        Roasted marshmallows',
].join('\n');

function EditorSample() {
  const editor = useRef<EditorHandle>(null);
  const [value, setValue] = useState(SAMPLE);
  const [hasSelection, setHasSelection] = useState(false);

  return (
    <>
      <Card className={styles.editor}>
        <Editor
          ref={editor}
          value={value}
          onChange={setValue}
          onSelectionChange={setHasSelection}
          placeholder="Start typing here"
          ariaLabel="Mindmap content"
        />
      </Card>
      <Button onClick={() => editor.current?.jumpTo(20)}>jumpTo(20)</Button>
      <Button
        onClick={() => editor.current?.replaceSelection(`**${editor.current.getSelectedText()}**`)}
      >
        Wrap selection with **...**
      </Button>
      <span>Selection: {hasSelection ? 'yes' : 'none'}</span>
    </>
  );
}

const LARGE = [
  'Large Diagram',
  ...Array.from({ length: 60 }, (_, i) =>
    i % 3 === 0 ? `\tItem ${i + 1}` : `${'\t'.repeat(1 + (i % 3))}Very long description line ${i + 1}`
  ),
].join('\n');

const FORMATTED = [
  'Formatting **bold**',
  '\t**Bold-only branch**',
  '\t\tbuy **milk** and bread',
  '\t~~Strikethrough branch~~',
  '\t\tabc ~~def~~ ghi',
  '\t[Link](https://example.com)',
  '\t\t漢字とかなと ABC gjpqy [example](https://example.com) の混在',
].join('\n');

const MAPS: { name: string; source: string; settings?: Partial<Settings> }[] = [
  { name: 'Small diagram', source: 'Trip\n\tHotel\n\tTrain' },
  { name: 'Large diagram (60 lines)', source: LARGE },
  { name: 'Formatted', source: FORMATTED },
  { name: 'Line colors', source: SAMPLE, settings: { lineColorMode: true } },
  { name: 'Font size 10', source: FORMATTED, settings: { fontSize: 10 } },
  { name: 'Font size 24', source: FORMATTED, settings: { fontSize: 24 } },
  { name: 'Left only', source: SAMPLE, settings: { wingMode: 'left' } },
  { name: 'Right only', source: SAMPLE, settings: { wingMode: 'right' } },
  { name: 'Empty', source: '' },
];

function MapSamples() {
  const [clicked, setClicked] = useState('none');

  return (
    <>
      <p data-testid="clicked">Clicked node position: {clicked}</p>
      {MAPS.map(({ name, source, settings }) => (
        <figure key={name} className={styles.map} data-map={name}>
          <figcaption>{name}</figcaption>
          <Card className={styles.mapCard}>
            <MindmapView
              source={source}
              settings={{ ...DEFAULT_SETTINGS, ...settings }}
              onNodeClick={position => setClicked(`${name}: ${position}`)}
            />
          </Card>
        </figure>
      ))}
    </>
  );
}

const OTHER_LARGE = LARGE.replace('Large Diagram', 'Another Large Diagram');

/** Two large maps that can be switched and edited, to watch where the view goes. */
function CenteringSample() {
  const [sources, setSources] = useState({ first: LARGE, second: OTHER_LARGE });
  const [key, setKey] = useState<'first' | 'second'>('first');

  return (
    <figure className={styles.map} data-map="Centering">
      <figcaption>Centering (showing: {key})</figcaption>
      <Button onClick={() => setKey(key === 'first' ? 'second' : 'first')}>Switch diagram</Button>
      <textarea
        className={styles.source}
        aria-label="Centering diagram source"
        value={sources[key]}
        onChange={event => setSources({ ...sources, [key]: event.target.value })}
      />
      <Card className={styles.mapCard}>
        <MindmapView source={sources[key]} settings={DEFAULT_SETTINGS} viewKey={key} />
      </Card>
    </figure>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className={styles.title}>{title}</h2>
      <Card className={styles.row}>{children}</Card>
    </section>
  );
}

function Preview() {
  const [log, setLog] = useState('The last action will appear here');
  const [email, setEmail] = useState('taro@example.com');
  const [password, setPassword] = useState('secret');
  const [selected, setSelected] = useState(NAMES[0]);
  const [retries, setRetries] = useState(0);
  const [dialog, setDialog] = useState<'closed' | 'dismissible' | 'locked'>('closed');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLog(`Submitted: ${email} (password ${password.length} chars)`);
  };

  const items = (names: string[]) =>
    names.map(name => (
      <MenuItem
        key={name}
        selected={name === selected}
        onSelect={() => {
          setSelected(name);
          setLog(`Selected: ${name}`);
        }}
      >
        <span>{name}</span>
        <small>2026/11/03 21:05</small>
      </MenuItem>
    ));

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Face kind="logo" size={30} />
        <strong>Mindmap Tab</strong>
        <Menu label="History">{items(NAMES)}</Menu>
        <Menu label="30 items">{items(MANY)}</Menu>
        <Menu label="Empty">
          <MenuHeading>No mindmaps yet</MenuHeading>
        </Menu>
        <span className={styles.grow} />
        <Menu label="Session" align="end">
          <MenuHeading>taro@example.com</MenuHeading>
          <MenuSeparator />
          <MenuItem onSelect={() => setDialog('dismissible')}>Sign in...</MenuItem>
          <MenuItem onSelect={() => setLog('Selected sign out')}>Sign out</MenuItem>
        </Menu>
      </header>

      <p role="status">{log}</p>

      <Section title="Full Screen">
        <AppSamples />
      </Section>

      <Section title="Editor">
        <EditorSample />
      </Section>

      <Section title="Mindmap">
        <MapSamples />
        <CenteringSample />
      </Section>

      <Section title="Buttons">
        <Button onClick={() => setLog('Default button')}>Default</Button>
        <Button variant="primary" onClick={() => setLog('Primary button')}>
          Primary
        </Button>
        <Button disabled>Disabled</Button>
        <Button variant="primary" disabled>
          Disabled Primary
        </Button>
      </Section>

      <Section title="Text Fields">
        <form className={styles.form} onSubmit={submit}>
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={setEmail}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
          />
          <TextField
            label="Disabled field"
            type="text"
            value={email}
            onChange={setEmail}
            disabled
          />
          <p>
            <Button variant="primary" type="submit" block>
              Sign in
            </Button>
          </p>
        </form>
      </Section>

      <Section title="Alert Banners">
        <AlertBanner>Incorrect email or password.</AlertBanner>
        <AlertBanner action={<Button onClick={() => setRetries(retries + 1)}>Try again</Button>}>
          Could not load your mindmaps. Please check your connection. ({retries} retries)
        </AlertBanner>
      </Section>

      <Section title="Dialog">
        <Button onClick={() => setDialog('dismissible')}>Open dismissible dialog</Button>
        <Button onClick={() => setDialog('locked')}>Open locked dialog</Button>
      </Section>

      <Section title="Loading Dots">
        <LoadingDots />
        <LoadingDots size="large" />
      </Section>

      <Section title="Faces">
        {FACES.map(kind => (
          <Face key={kind} kind={kind} size={kind === 'status' ? 18 : 54} />
        ))}
      </Section>

      <Dialog
        open={dialog !== 'closed'}
        dismissible={dialog === 'dismissible'}
        onClose={() => {
          setDialog('closed');
          setLog('Closed dialog');
        }}
        label="Sign in"
      >
        <Face kind="happy" size={54} />
        <p>
          {dialog === 'locked'
            ? 'Cannot be dismissed with Esc or outside click'
            : 'Dismiss with Esc or outside click'}
        </p>
        <TextField label="Email" type="email" value={email} onChange={setEmail} />
        <p>
          <Button variant="primary" block onClick={() => setDialog('closed')}>
            Close
          </Button>
        </p>
      </Dialog>
    </main>
  );
}

applyTokens(document.documentElement);
createRoot(document.getElementById('root')!).render(<Preview />);
