# SWILL SCORM Auto (v1.5)

A **Manifest V3** Chrome / Edge extension for automating and QA-testing SCORM quizzes on **Brightspace** (including **Articulate Rise 360** packages).

## Features

- **`ON / OFF` Toggle:** One-click control from the browser toolbar icon or the floating badge in the bottom-right corner. State persists in `chrome.storage.local` and stays synced across all frames (`OFF` by default on install).
- **Articulate Rise 360 Support:**
  - Automatically fetches and decodes course data from `locales/*.js` (`atob` / `lzwCompress`);
  - Supports both `multiple-choice` (radio) and `multiple-response` (checkbox) questions;
  - Scoped strictly to the active quiz card (`.quiz-card--active`) with reliable `SUBMIT → NEXT` progression.
- **Animation Killer:** Disables CSS animations, transitions, and blocking loading overlays ([speedup.css](speedup.css)).
- **Progress & Score Summary:** Logs the final quiz score from the results screen (percentage, passing threshold, status) and SCORM API (`1.2` / `2004`) when available.
- **Generic SCORM Fallback:** DOM-based fallback for non-Rise SCORM quizzes with marked correct answers.

---

## Installation (Chrome / Edge / Brave)

1. Download the latest ZIP from the **Releases** tab and extract it (or clone the repo: `git clone ...`).
2. Open `chrome://extensions` (or `edge://extensions` in Microsoft Edge).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `swill-scorm` folder.
5. Pin the extension icon to your browser toolbar (via the puzzle icon) so you can see the **`ON`** / **`OFF`** badge at a glance.

---

## Usage

1. Open a Brightspace SCORM quiz page.
2. Click the extension icon — the toolbar badge turns green (**`ON`**) and the solver starts on the active quiz.
3. Click the extension icon again (or click the bottom-right on-page badge) to switch back to **`OFF`** across all frames.

### DevTools Console Flags & Helpers

Available inside the quiz content frame context:

- `window.__SWILL_FAST__ = true` — reduces loop interval to `50ms` and allows auto-clicking final submit buttons (unless `__SWILL_SAFE__` is enabled).
- `window.__SWILL_SAFE__ = true` — prevents auto-clicking final submit buttons.
- `window.__SWILL_STATUS__()` — returns current status, solved count, and loaded answer count.
- `window.__SWILL_DIAG__()` — returns extended diagnostics for the current frame, buttons, and scripts.
- `window.__SWILL_TOGGLE__()` — toggles `ON / OFF` from the console.

---

## Project Structure

- `manifest.json` — Manifest V3 config (`MAIN` and `ISOLATED` content scripts, `storage`, `action`).
- `background.js` — service worker handling toolbar `ON / OFF` toggle and badge updates.
- `bridge.js` — `ISOLATED` world bridge syncing `chrome.storage.local` with the page via `window.postMessage`.
- `solver.js` — core `MAIN` world script: Rise 360 decoding, answer selection, navigation, and progress reporting.
- `speedup.css` — disables animations, transitions, and loading overlays.

---

## Disclaimer

This project is provided strictly for educational purposes, studying SCORM / Articulate Rise 360 internals, and QA-testing your own courseware. You are solely responsible for how you use it on third-party platforms.
