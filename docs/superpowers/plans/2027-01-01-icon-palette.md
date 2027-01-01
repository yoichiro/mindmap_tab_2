# Icon Palette Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recolour the app so that it matches the v2 icon: blue leads, yellow is the accent.

**Architecture:** Colours live only in `src/ui/tokens.ts`, so most of the change is new token values. The header switches from the yellow token to the blue one with white text, and a new `sky` token carries the blue branch colour so that text on blue nodes stays readable.

**Tech Stack:** TypeScript 5, Vitest 2, CSS Modules using `var(--mm-…)`.

**Spec:** `docs/superpowers/specs/2027-01-01-icon-palette-design.md`

## Global Constraints

- Token values are exactly those of spec section 5.
- `surface`, `green`, `red`, `purple` and `alertBg` keep their values.
- Shapes, shadows and fonts are not touched.
- No colour literal is added outside `src/ui/tokens.ts`.
- Work continues on the branch `restore-v2-icons`.

## Review Focus

- White header text and menu names on `#1C79AD` must be readable; an open menu name turns back to ink on white.
- Ink text inside a blue branch node and a blue calendar chip must be readable (`sky`, not `blue`).
- The selected menu item, today's date and the pressed layout button must still stand out in yellow.
- The editor's current-line band must stay visible against white.
- The error banner must still read as an error on the cooler background.

These are visual checks, covered by Step 5.

---

### Task 1: Apply the icon palette

**Files:**
- Modify: `src/ui/tokens.ts`
- Modify: `src/app/AppView.module.css` (`.header`), `src/dev/Preview.module.css` (`.header`), `src/ui/Menu.module.css` (`.trigger`), `src/app/CalendarDialog.module.css` (`.accentBranch2`)
- Test: `src/ui/tokens.test.ts`, `src/mindmap/MindmapSvg.test.tsx`
- Modify: `CLAUDE.md` (add this spec and plan to the lists)

- [ ] **Step 1: Update the expected values in the tests**

`src/ui/tokens.test.ts`: the `colors` object equals the table in spec section 5 including `sky: '#6FB1D6'` placed after `blue`; `BRANCH_COLORS` equals `['#6BCB77', '#FF7B7B', '#6FB1D6', '#C79BFF']`; `--mm-ink` is `#353B43` and `--mm-active-line` is `#FDF5B8`. Rename the first test to `'matches the colours of the icon palette spec'`.

`src/mindmap/MindmapSvg.test.tsx`: replace the literals `#2D2A32` → `#353B43`, `#FFD84D` → `#F6D509`, `#B9B5AE` → `#A1B4BC`, `#A9A59E` → `#94A3AB`, `#4D96FF` → `#6FB1D6`.

`src/mindmap/exportImage.test.ts` passes `#FFFBEF` as an argument, not as a token; leave it.

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test`
Expected: failures in `tokens.test.ts` and `MindmapSvg.test.tsx`.

- [ ] **Step 3: Change the tokens**

Set the values of spec section 5 in `colors`, add `sky`, and make `BRANCH_COLORS` `[colors.green, colors.red, colors.sky, colors.purple]`. Update the file's first comment to name this spec.

- [ ] **Step 4: Change the CSS**

- `.header` in `AppView.module.css` and `Preview.module.css`: `background: var(--mm-blue); color: var(--mm-surface);`
- `.trigger` in `Menu.module.css`: `color: inherit;` and `.trigger[aria-expanded='true']` gains `color: var(--mm-ink);`
- `.accentBranch2` in `CalendarDialog.module.css`: `background: var(--mm-sky);`

- [ ] **Step 5: Run the checks and look at it in a browser**

Run: `npm test && npm run type-check && npm run lint && npm run build`
Expected: all pass; lint shows 0 errors and at most 23 warnings.

Run `npm run ui` and check the five points in Review Focus. Anything in the header that still renders in ink on blue gets `color: inherit` or the surface colour.

- [ ] **Step 6: Update `CLAUDE.md` and commit**

```bash
git add -A src docs/superpowers CLAUDE.md
git commit -m "Recolour the app to match the icon palette"
```
