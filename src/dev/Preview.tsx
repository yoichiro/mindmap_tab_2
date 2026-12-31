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
  '週末キャンプ',
  '読みたい本リスト',
  'とてもとても長い名前のマインドマップは末尾が省略されて表示されます',
];
const MANY = Array.from({ length: 30 }, (_, i) => `マインドマップ ${i + 1}`);
const FACES = ['logo', 'happy', 'sad', 'status'] as const;

const SAMPLE = [
  '週末キャンプ',
  '\t持ち物',
  '\t\tテント',
  '\t\t**寝袋**',
  '\t\t~~ランタン~~',
  '\t行き先',
  '\t\t[湖のほとり](https://example.com)',
  '    ごはん',
  '        カレー',
  '        焼きマシュマロ',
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
          placeholder="ここに書いてみましょう"
          ariaLabel="マインドマップの本文"
        />
      </Card>
      <Button onClick={() => editor.current?.jumpTo(20)}>jumpTo(20)</Button>
      <Button
        onClick={() => editor.current?.replaceSelection(`**${editor.current.getSelectedText()}**`)}
      >
        選択を **…** で囲む
      </Button>
      <span>選択: {hasSelection ? 'あり' : 'なし'}</span>
    </>
  );
}

const LARGE = [
  '大きい図',
  ...Array.from({ length: 60 }, (_, i) =>
    i % 3 === 0 ? `\t項目 ${i + 1}` : `${'\t'.repeat(1 + (i % 3))}とても長い説明の文章その ${i + 1}`
  ),
].join('\n');

const FORMATTED = [
  '書式いろいろ **太字**',
  '\t**太字だけの枝**',
  '\t\tbuy **milk** and bread',
  '\t~~取り消し線の枝~~',
  '\t\tabc ~~def~~ ghi',
  '\t[リンク](https://example.com)',
  '\t\t漢字とかなと ABC gjpqy [example](https://example.com) の混在',
].join('\n');

const MAPS: { name: string; source: string; settings?: Partial<Settings> }[] = [
  { name: '小さい図', source: '旅行\n\t宿\n\t電車' },
  { name: '大きい図（60 行）', source: LARGE },
  { name: '書式入り', source: FORMATTED },
  { name: '線の色分け', source: SAMPLE, settings: { lineColorMode: true } },
  { name: '文字サイズ 10', source: FORMATTED, settings: { fontSize: 10 } },
  { name: '文字サイズ 24', source: FORMATTED, settings: { fontSize: 24 } },
  { name: '左だけ', source: SAMPLE, settings: { wingMode: 'left' } },
  { name: '右だけ', source: SAMPLE, settings: { wingMode: 'right' } },
  { name: '空', source: '' },
];

function MapSamples() {
  const [clicked, setClicked] = useState('なし');

  return (
    <>
      <p data-testid="clicked">クリックしたノードの位置: {clicked}</p>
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

const OTHER_LARGE = LARGE.replace('大きい図', 'もうひとつの大きい図');

/** Two large maps that can be switched and edited, to watch where the view goes. */
function CenteringSample() {
  const [sources, setSources] = useState({ first: LARGE, second: OTHER_LARGE });
  const [key, setKey] = useState<'first' | 'second'>('first');

  return (
    <figure className={styles.map} data-map="中央表示">
      <figcaption>中央表示（表示中: {key}）</figcaption>
      <Button onClick={() => setKey(key === 'first' ? 'second' : 'first')}>図を切り替える</Button>
      <textarea
        className={styles.source}
        aria-label="中央表示の本文"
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
  const [log, setLog] = useState('ここに、最後の操作が表示されます');
  const [email, setEmail] = useState('taro@example.com');
  const [password, setPassword] = useState('secret');
  const [selected, setSelected] = useState(NAMES[0]);
  const [retries, setRetries] = useState(0);
  const [dialog, setDialog] = useState<'closed' | 'dismissible' | 'locked'>('closed');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLog(`送信: ${email}（パスワード ${password.length} 文字）`);
  };

  const items = (names: string[]) =>
    names.map(name => (
      <MenuItem
        key={name}
        selected={name === selected}
        onSelect={() => {
          setSelected(name);
          setLog(`選択: ${name}`);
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
        <Menu label="30 行">{items(MANY)}</Menu>
        <Menu label="空">
          <MenuHeading>まだマインドマップがありません</MenuHeading>
        </Menu>
        <span className={styles.grow} />
        <Menu label="Session" align="end">
          <MenuHeading>taro@example.com</MenuHeading>
          <MenuSeparator />
          <MenuItem onSelect={() => setDialog('dismissible')}>ログイン…</MenuItem>
          <MenuItem onSelect={() => setLog('ログアウトを選びました')}>ログアウト</MenuItem>
        </Menu>
      </header>

      <p role="status">{log}</p>

      <Section title="画面全体">
        <AppSamples />
      </Section>

      <Section title="エディタ">
        <EditorSample />
      </Section>

      <Section title="図">
        <MapSamples />
        <CenteringSample />
      </Section>

      <Section title="ボタン">
        <Button onClick={() => setLog('通常ボタン')}>通常</Button>
        <Button variant="primary" onClick={() => setLog('主ボタン')}>
          主ボタン
        </Button>
        <Button disabled>押せない</Button>
        <Button variant="primary" disabled>
          押せない主ボタン
        </Button>
      </Section>

      <Section title="入力欄">
        <form className={styles.form} onSubmit={submit}>
          <TextField
            label="メールアドレス"
            type="email"
            autoComplete="username"
            value={email}
            onChange={setEmail}
          />
          <TextField
            label="パスワード"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
          />
          <TextField
            label="押せない入力欄"
            type="text"
            value={email}
            onChange={setEmail}
            disabled
          />
          <p>
            <Button variant="primary" type="submit" block>
              ログイン
            </Button>
          </p>
        </form>
      </Section>

      <Section title="エラーの帯">
        <AlertBanner>メールアドレスかパスワードが違うみたいです</AlertBanner>
        <AlertBanner action={<Button onClick={() => setRetries(retries + 1)}>もう一度試す</Button>}>
          うまく読み込めませんでした。通信の状態を確かめてください。（再試行 {retries} 回）
        </AlertBanner>
      </Section>

      <Section title="ダイアログ">
        <Button onClick={() => setDialog('dismissible')}>閉じられるダイアログを開く</Button>
        <Button onClick={() => setDialog('locked')}>閉じられないダイアログを開く</Button>
      </Section>

      <Section title="読み込み中">
        <LoadingDots />
        <LoadingDots size="large" />
      </Section>

      <Section title="顔">
        {FACES.map(kind => (
          <Face key={kind} kind={kind} size={kind === 'status' ? 18 : 54} />
        ))}
      </Section>

      <Dialog
        open={dialog !== 'closed'}
        dismissible={dialog === 'dismissible'}
        onClose={() => {
          setDialog('closed');
          setLog('ダイアログを閉じました');
        }}
        label="ログイン"
      >
        <Face kind="happy" size={54} />
        <p>
          {dialog === 'locked'
            ? 'Esc や外側のクリックでは閉じません'
            : 'Esc か外側のクリックで閉じます'}
        </p>
        <TextField label="メールアドレス" type="email" value={email} onChange={setEmail} />
        <p>
          <Button variant="primary" block onClick={() => setDialog('closed')}>
            閉じる
          </Button>
        </p>
      </Dialog>
    </main>
  );
}

applyTokens(document.documentElement);
createRoot(document.getElementById('root')!).render(<Preview />);
