# Remove Face Marks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove every smiley face drawing from the app and the preview page so that those places show text only, as v2 did.

**Architecture:** `src/ui/Face.tsx` is the only source of the faces and is used in seven places. Take out each use, delete the component, and tidy the CSS that existed only for a face. No replacement artwork is added.

**Tech Stack:** React 18, TypeScript 5, Vitest 2 (node environment, `react-dom/server`), CSS Modules.

**Spec:** `docs/superpowers/specs/2027-01-01-remove-face-marks-design.md`

## Global Constraints

- Nothing replaces a face: no other image, icon or symbol.
- The rest of the sticker look (yellow, thick outlines, rounded corners, fonts) stays as it is.
- `LoadingDots` in the status bar stays.
- No token in `src/ui/tokens.ts` is removed: `yellow`, `surface`, `ink` and `alertBg` are all still used elsewhere (`MindmapSvg.tsx`, CSS variables).
- Work continues on the branch `restore-v2-icons`.
- `npm run lint`: 0 errors and no more than the 23 known `no-console` warnings.

## Review Focus

- Header without the logo: the app name must not sit flush against the left edge or lose its gap to the first menu.
- Status bar while not busy: the text must start at the same place as before the dots appear and disappear, with no leftover gap.
- Error banner with an action button: message and action must still line up after the face is gone.
- Auth dialog: the title must not collide with the close button now that nothing sits above it.
- Empty mindmap pane: the hint must stay centred.

These are layout checks with no DOM test environment, so they are covered by the visual step (Step 6), not by unit tests.

---

### Task 1: Remove the faces

**Files:**
- Modify: `src/app/AppView.tsx` (header logo near line 559, status bar near line 700, `Face` import)
- Modify: `src/mindmap/MindmapView.tsx` (empty state near line 142, import)
- Modify: `src/app/AuthDialog.tsx` (notice near line 150, dialog top near lines 220-222, import)
- Modify: `src/app/CalendarDialog.tsx` (title row near line 43, import)
- Modify: `src/ui/AlertBanner.tsx`
- Modify: `src/dev/Preview.tsx` (header logo, `FACES` constant, "Faces" section, face inside the sample dialog, import)
- Modify: `src/app/AuthDialog.module.css`, `src/app/CalendarDialog.module.css`, and any other CSS module where a rule is left unused or a gap needs adjusting
- Delete: `src/ui/Face.tsx`, `src/ui/Face.module.css`
- Test: `src/ui/components.test.tsx`, `src/mindmap/MindmapView.test.tsx`, `src/app/AppView.test.tsx`
- Modify: `CLAUDE.md` (add this spec and plan to the lists)

- [x] **Step 1: Change the tests to describe the face-free output**

`src/ui/components.test.tsx`:
- Delete the whole `describe('Face', …)` block and the `Face` import; drop the `colors` import if nothing else uses it.
- In `describe('AlertBanner')`, rename the test to `'announces itself and shows the message and the action'` and replace `expect(out).toContain('data-face="sad"')` with `expect(out).not.toContain('<svg')`.

`src/mindmap/MindmapView.test.tsx`:
- In `'shows the hint when there is nothing to draw'`, drop the `withoutFace` replacement and its comment and assert `expect(html('')).not.toContain('<svg')`.
- Delete the test `'shows the happy face with the hint'`.

`src/app/AppView.test.tsx`:
- `'shows bouncing dots while busy'`: remove the `data-face` assertion.
- Rename `'shows a face and the message once settled'` to `'shows only the message once settled'` and replace the `data-face="status"` assertion with `expect(out).not.toContain('<svg')`.
- In `'has a named close button, the lead and an idle submit button'`, replace `expect(out).toContain('data-face="happy"')` with `expect(out).not.toContain('data-face')`.
- Add to `describe('status line')` or the nearest whole-view block: `it('draws no face anywhere', …)` asserting `expect(view(state(signedOut))).not.toContain('data-face')`.

- [x] **Step 2: Run the tests and see them fail**

Run: `npm test`
Expected: the changed assertions fail because faces are still rendered.

- [x] **Step 3: Remove every use of `Face` and delete the component**

- `AppView.tsx`: remove the logo element; the status bar renders `LoadingDots` only while busy and nothing otherwise.
- `MindmapView.tsx`: the empty state holds only the hint paragraph.
- `AuthDialog.tsx`: remove the wrapper `div` with `styles.face` together with the face; the notice holds only its `span`.
- `CalendarDialog.tsx`: remove the face; if `titleRow` then wraps only the `h2`, remove the wrapper and its rule.
- `AlertBanner.tsx`: message and optional action only.
- `Preview.tsx`: remove the header logo, the `FACES` constant, the "Faces" section and the face in the sample dialog.
- Delete `src/ui/Face.tsx` and `src/ui/Face.module.css`.

- [x] **Step 4: Tidy the CSS**

Remove rules left without a user (`.face` in `AuthDialog.module.css`, `.titleRow` in `CalendarDialog.module.css` if removed). Adjust margins only where Step 6 shows a problem; `.title` in `AppView.module.css` has `margin: 0 12px 0 6px`, which was tuned to sit beside the logo.

- [x] **Step 5: Run the checks**

Run: `npm test && npm run type-check && npm run lint && npm run build`
Expected: all pass; lint shows 0 errors and at most 23 warnings.

Run: `grep -rn "Face\b\|data-face" src --include=*.ts --include=*.tsx --include=*.css | grep -v fontFace`
Expected: no output.

- [x] **Step 6: Look at it in a browser**

Run `npm run ui`, open the preview page and check the five points in Review Focus plus the calendar dialog title. Fix spacing found here in the CSS modules and rerun Step 5.

- [x] **Step 7: Update `CLAUDE.md` and commit**

Add the spec and the plan to the two lists under "What this is".

```bash
git add -A src docs/superpowers CLAUDE.md
git commit -m "Remove the face marks from the app and the preview page"
```
