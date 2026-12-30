# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Mindmap Tab** — a Chrome extension (Manifest V3) that turns indented text into a mindmap diagram.

The codebase is about to be changed substantially. Do not treat the current structure, stack or feature set as a constraint; read the code for the current state.

The original Manifest V2 extension lives in `../mindmap_tab`. It is available as a reference, not as a specification to reproduce.

## Commands

```sh
npm run build        # vite build -> dist/ (load dist/ as an unpacked extension)
npm run dev          # vite build --watch
npm run type-check   # tsc --noEmit
npm run lint         # eslint src --ext .ts,.tsx
npm run format       # prettier --write on src
```

## Existing user data

Real user data already exists, so changes to storage need a migration path.

- Firestore database ID is **`mindmap-tab`** (a named database, not `(default)`).
- Documents: `users/{uid}/mindmaps/{autoId}` with `content` (string), `created`, `updated`.
- The mindmap title is the first line of `content`.

## Manifest V3 constraints

- No remotely hosted code: every library must be bundled. Do not add CDN `<script>` tags.
- Network hosts must be allowed by `content_security_policy.extension_pages` in `manifest.json`.

## Sensitive files — never commit, never print contents

- `mindmap-tab-firebase-adminsdk-fbsvc-*.json` — Firebase service account private key.
- `.channels_cache_v2.json`, `.users_cache.json` — unrelated Slack cache data.

This directory is not a git repository yet. Before `git init`, create a `.gitignore` covering the files above plus `node_modules/` and `dist/`.

## Conventions

- Code comments, commit messages and pull requests are written in English.
