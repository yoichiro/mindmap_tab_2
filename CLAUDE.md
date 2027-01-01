# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Mindmap Tab** — a Chrome extension (Manifest V3) that turns indented text into a mindmap diagram. React 18 + TypeScript + Vite; SVG diagram, own UI parts, Firebase for sign-in and Firestore CRUD/auto-save, plus `chrome.storage.local` CRUD/auto-save when signed out.

The original Manifest V2 extension lives in `../mindmap_tab`. It is a read-only reference, not a specification to reproduce.

- Design spec: `docs/superpowers/specs/2026-12-31-sticker-ui-design.md`, `docs/superpowers/specs/2026-12-31-english-ui-and-fonts-design.md`, `docs/superpowers/specs/2026-12-31-crud-local-storage-and-node-jump-design.md`, `docs/superpowers/specs/2026-12-31-edit-menu-copy-and-export-design.md`, `docs/superpowers/specs/2026-12-31-settings-menu-design.md`, `docs/superpowers/specs/2026-12-31-layout-menu-design.md`, `docs/superpowers/specs/2027-01-01-auth-signup-and-reset-design.md`, `docs/superpowers/specs/2027-01-01-calendar-view-design.md`, `docs/superpowers/specs/2027-01-01-remove-face-marks-design.md`, `docs/superpowers/specs/2027-01-01-icon-palette-design.md`
- Plan: `docs/superpowers/plans/2026-12-31-sticker-ui-foundation.md`, `docs/superpowers/plans/2026-12-31-english-ui-and-fonts.md`, `docs/superpowers/plans/2026-12-31-crud-local-storage-and-node-jump.md`, `docs/superpowers/plans/2026-12-31-edit-menu-copy-and-export.md`, `docs/superpowers/plans/2026-12-31-settings-menu.md`, `docs/superpowers/plans/2026-12-31-layout-menu.md`, `docs/superpowers/plans/2027-01-01-auth-signup-and-reset.md`, `docs/superpowers/plans/2027-01-01-calendar-view.md`, `docs/superpowers/plans/2027-01-01-remove-face-marks.md`, `docs/superpowers/plans/2027-01-01-icon-palette.md`
- How to add a feature: see section 10.3 of the spec.
- Chrome Web Store listing text: `docs/store/listing.md`

## Commands

```sh
npm test             # vitest run
npm run ui           # preview page with UI samples (preview/index.html, not shipped)
npm run build        # vite build -> dist/ (load dist/ as an unpacked extension)
npm run package      # build, then zip dist/ -> package/mindmap-tab-<version>.zip (store upload)
npm run dev          # vite build --watch
npm run type-check   # tsc --noEmit
npm run lint         # eslint src --ext .ts,.tsx
npm run format       # prettier --write on src
```

## Layout of `src/`

- `ui/` — UI parts and `tokens.ts`
- `mindmap/` — parsing, layout and SVG drawing, plus copy formatters (`exportText.ts`) and PNG/JPEG export (`exportImage.ts`)
- `editor/` — the textarea editor and its text operations
- `data/` — the mindmap type and store implementations (Firestore and `chrome.storage.local`)
- `settings/` — reads and writes user settings in `localStorage`
- `layout/` — pane layout state, split ratio math, and `localStorage` persistence
- `app/` — the screen (`AppView`), its state and the wiring (`App`)
- `calendar/` — date extraction and monthly calendar grid calculations
- `contexts/`, `firebase/` — authentication and Firebase setup
- `background/` — service worker: opens the app tab
- `dev/` — samples for the preview page
- `scripts/` — one-off Firestore migration script (Node, not part of the extension; it reads the service account key)

## Existing user data

Real user data already exists, so changes to storage need a migration path.

- Firestore database ID is **`mindmap-tab`** (a named database, not `(default)`).
- Documents: `users/{uid}/mindmaps/{autoId}` with `content` (string), `created`, `updated`.
- Signed-out local storage: `chrome.storage.local` uses the v2 `contentMap` key (`Record<string, { content: string; created: number; updated: number }>`), preserving compatibility with existing v2 local data.
- Pane layout is stored in `localStorage` under the v3 `layout` key (`'split:<ratio>'`, `'mindmapOnly'`, or `'textOnly'`).
- The mindmap title is the first line of `content`.
- Settings are stored in `localStorage` under the v2 keys as strings: `fontSize`, `wingMode`, `lineColorMode`, `filterStrikeThrough`, `showLastMindmapMode`, and `lastLoaded` (the `created` time of the last opened mindmap).

## Manifest V3 constraints

- No remotely hosted code: every library must be bundled. Do not add CDN `<script>` tags.
- Auth values come from `firebase/auth/web-extension`, never `firebase/auth` (whose entry point bundles remote script loaders); type-only imports from `firebase/auth` are fine.
- Network hosts must be allowed by `content_security_policy.extension_pages` in `manifest.json`.
- Do not add `host_permissions`: Firebase works over CORS without them, and new host permissions disable the extension for existing users on update until they accept.
- The CSP has `style-src 'self'; font-src 'self'`: no `<style>` elements or `style` attributes in HTML, and no `data:` fonts (hence `assetsInlineLimit: 0` in `vite.config.ts`).
- `minimum_chrome_version` is 135 (command invokers). Raise it when a newer feature is used.
- Clipboard and image export can be exercised on the built `dist/` served with the manifest's CSP header, but that is not a `chrome-extension://` page: load `dist/` as an unpacked extension for the final check.

## Sensitive files — never commit, never print contents

- `mindmap-tab-firebase-adminsdk-fbsvc-*.json` — Firebase service account private key.
- `.channels_cache_v2.json`, `.users_cache.json` — unrelated Slack cache data.

`.gitignore` covers the files above. Check `git status` before committing so none of them is ever staged.

## Conventions

- Code comments, commit messages and pull requests are written in English. Commit messages are one line.
- Colours and shapes are defined only in `ui/tokens.ts`; CSS Modules use them as `var(--mm-…)`.
- The diagram SVG carries its look in attributes, not in page CSS.
- `AppView` gets everything through props; state transitions live in `app/appState.ts`; UI copy is English-only and lives in `app/messages.ts` and `app/authErrors.ts`.
- Bundled fonts are `Nunito` (UI & mindmap SVG, `--mm-font`) and `JetBrains Mono` (editor, `--mm-font-mono`).
- There is no DOM test environment, so UI checks need a browser: the wiring of `Editor.tsx`, `MindmapView.tsx` and `AppView` is verified on the preview page.
- Because of that, logic lives in pure functions outside components (`editor/textOps.ts`, `mindmap/exportText.ts`, `mindmap/exportImage.ts`) so it can be unit-tested in node.
- `npm run lint` reports 23 known `no-console` warnings; the bar is 0 errors and no new warnings.
- `.superpowers/` is git-ignored scratch for plan execution; nothing there is a source of truth.

## Gotchas

- The mindmap text is parsed per line: indentation is read from the first characters of a line and `**` / `~~` markers must open and close on the same line. Anything that inserts text into the editor must work line by line (see `wrapLines` in `editor/textOps.ts`), or `parse()` returns `null` and the whole diagram disappears.
- Strike-through is parsed before bold, so `~~**x**~~` renders but `**~~x~~**` shows literal asterisks.
