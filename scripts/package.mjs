// Zips dist/ into package/mindmap-tab-<version>.zip for the Chrome Web Store.
// Run through `npm run package`, which builds first.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const manifestPath = resolve(dist, 'manifest.json');

if (!existsSync(manifestPath)) {
  throw new Error('dist/manifest.json is missing: run `npm run build` first');
}

const { version } = JSON.parse(readFileSync(manifestPath, 'utf8'));
const outDir = resolve(root, 'package');
const zipPath = resolve(outDir, `mindmap-tab-${version}.zip`);

mkdirSync(outDir, { recursive: true });
// zip adds to an existing archive, so start from nothing.
rmSync(zipPath, { force: true });
// Source maps are left out: they triple the size and the store does not need them.
execFileSync('zip', ['-qr', zipPath, '.', '-x', '*.map'], { cwd: dist, stdio: 'inherit' });

console.log(`Wrote ${zipPath}`);
