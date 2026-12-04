# ⚡ SWILL SCORM Auto

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Browser: Chrome / Edge](https://img.shields.io/badge/Browser-Chrome%20%7C%20Edge%20%7C%20Brave-blue)

A simple **one-click** browser extension for **Brightspace** (Articulate Rise 360 & SCORM quizzes) that speeds through animations, answers quizzes, and shows your final score.

> ⭐ **If this extension helped you or saved you time, please give this repo a Star at the top right!** It helps more people find it and motivates future updates.

---

## 🚀 How to Install (Takes 30 Seconds)

You don't need any coding skills or extra tools:

1. **Download this project:**
   - Click the green **`<> Code`** button above → **`Download ZIP`** (or grab the latest ZIP from [**Releases**](../../releases)).
   - **Unzip** the downloaded folder anywhere you want (for example, on your Desktop).
2. **Open Chrome Extensions:**
   - Copy and paste `chrome://extensions` into your browser address bar and press **Enter** *(for Microsoft Edge, use `edge://extensions`)*.
3. **Turn on Developer Mode:**
   - Flip the **Developer mode** switch in the **top-right corner** to **ON**.
4. **Add the extension:**
   - Click **Load unpacked** (top-left) and select the unzipped **`swill-scorm`** folder *(the folder that contains `manifest.json`)*.
5. **Pin it to your toolbar:**
   - Click the **Puzzle icon (🧩)** next to your address bar and click the **Pin (📌)** next to **SWILL SCORM Auto** so you can always see the **ON / OFF** badge.

---

## 🎮 How to Use

1. Open any quiz lesson on **Brightspace**.
2. Click the **SWILL SCORM Auto** icon in your browser toolbar:
   - 🟢 **`ON`** — starts automatically and completes the active quiz.
   - 🔴 **`OFF`** — stops immediately everywhere (stays `OFF` even if you refresh the page).
3. Want to pause mid-quiz? Click the icon again or click the small floating status box in the **bottom-right corner** of the quiz.

---

## ✨ What It Does

- ✅ **Works with Single-Choice, True/False, and "Check all that apply" (Multiple-Response)** questions in Articulate Rise 360.
- ⚡ **Skips slow fade animations** so pages move fast without waiting.
- 🎛️ **Clean ON / OFF toggle** — stays completely out of your way when turned `OFF`.
- 📊 **Score & Progress Log** — prints your final score and status when the quiz finishes (visible in the corner badge and `F12` Console).

---

## ❓ Troubleshooting

- **Nothing happens when I open a quiz:**
  Make sure the extension icon says **`ON`** (green), then refresh the quiz page (`F5`).
- **I updated the files — how do I apply changes?**
  Go to `chrome://extensions` and click the **Reload (↻)** button on the **SWILL SCORM Auto** card, then refresh the quiz page.

---

<details>
<summary>🛠️ Advanced Options & Developer Console (Optional)</summary>

Inside the quiz content frame in DevTools (`F12` → Console), you can use:

- `window.__SWILL_FAST__ = true` — faster loop interval (`50ms`) and allows auto-clicking final submit buttons (unless `__SWILL_SAFE__` is set).
- `window.__SWILL_SAFE__ = true` — blocks auto-clicking final submit buttons.
- `window.__SWILL_STATUS__()` — prints current state and solved question count.
- `window.__SWILL_DIAG__()` — prints frame and button diagnostics.
- `window.__SWILL_TOGGLE__()` — toggles `ON / OFF` from the console.

### Project Files
- `manifest.json` — Chrome Manifest V3 extension config
- `background.js` — toolbar `ON / OFF` toggle & badge icon state
- `bridge.js` — syncs toggle state across frames via `chrome.storage`
- `solver.js` — quiz solver, Rise 360 decoder, navigation, and score summary
- `speedup.css` — disables animations, transitions, and loading overlays

</details>

---

## ⭐ Support the Project

If this saved you time, **drop a ⭐ Star** on this repository and share it with friends!

## 📄 License

[MIT License](LICENSE) — free to use, modify, and share. Provided for educational and QA-testing purposes only.
