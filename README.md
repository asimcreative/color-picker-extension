# Color Picker Chrome Extension: EyeDropper, HEX, RGB, HSL, OKLCH and WCAG Contrast

Color Picker is a free, open-source Chrome extension for designers and front-end developers that picks any color on your screen with the EyeDropper, copies it as HEX, RGB, HSL or OKLCH, checks WCAG contrast, pulls the most used colors from any website and exports your palette as CSS variables, SCSS, JSON or Tailwind. Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev). It works in Chrome, Edge and Brave, offline, and sends nothing anywhere.

[![CI](https://github.com/asimcreative/color-picker-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/color-picker-extension/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![Manifest V3](https://img.shields.io/badge/manifest-v3-00a67d.svg)](extension/manifest.json) [![Permissions: activeTab, scripting, storage](https://img.shields.io/badge/permissions-activeTab%20%C2%B7%20scripting%20%C2%B7%20storage-e4572e.svg)](#permissions) [![Live demo](https://img.shields.io/badge/demo-live-17bebb.svg)](https://asimcreative.github.io/color-picker-extension/)

**Live demo:** [asimcreative.github.io/color-picker-extension](https://asimcreative.github.io/color-picker-extension/) has a practice palette to pick from, plus a working color converter and contrast checker built on the same code as the extension.

**Install:** `git clone https://github.com/asimcreative/color-picker-extension.git`, then load the `extension` folder unpacked ([steps below](#install)). It is not on the Chrome Web Store yet.

| History | Contrast checker |
| --- | --- |
| ![Color Picker popup with a picked color shown as HEX, RGB, HSL and OKLCH and two colors in the history](docs/popup-history.png) | ![Color Picker contrast tab checking indigo text on white at 10.80:1 with AA and AAA passes](docs/popup-contrast.png) |

## Contents

- [Features](#features)
- [Install](#install)
- [How to use it](#how-to-use-it)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Color formats](#color-formats)
- [Contrast checker](#contrast-checker)
- [Page colors](#page-colors)
- [Palette export](#palette-export)
- [Options](#options)
- [Permissions](#permissions)
- [Privacy](#privacy)
- [FAQ](#faq)
- [Development](#development)
- [License](#license)

## Features

- **EyeDropper picking.** Uses the browser's built-in [EyeDropper API](https://developer.mozilla.org/docs/Web/API/EyeDropper_API), so you can pick from anywhere on screen: web pages, images, videos, even other windows. Press **Esc** to cancel.
- **Pick on the page.** When the popup covers the color you want, a shortcut (or the **On page** button) puts a small picker button on the page itself.
- **Four formats, one click.** HEX, RGB, HSL and OKLCH for every color. Click any value to copy it. The color is copied right after you pick it, in your default format.
- **History with pins.** Up to 200 recent colors, newest first. Picking a color you already have moves it to the top instead of adding a duplicate. Pinned colors survive **Clear**.
- **WCAG contrast checker.** Ratio plus AA and AAA results for normal text, large text and UI components, with a live text sample and a swap button.
- **Page colors.** Scans the current page and lists its most used colors, weighted by how much of the page each one paints. Near-identical shades are merged.
- **Palette export.** CSS custom properties, SCSS variables, JSON or a Tailwind CSS v4 `@theme` block, copied or downloaded. Export everything or only pinned colors.
- **Private and light.** Three permissions, no access to all websites, no analytics, no network requests, no account.
- **Light and dark** themes that follow your system, and full keyboard support.

## Install

The extension is not on a web store yet. Load it unpacked:

### Chrome or Brave

1. Download or clone this repository.
2. Open `chrome://extensions` (Brave: `brave://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `extension` folder.
5. Pin **Color Picker** from the puzzle-piece menu so the button is always visible.

### Microsoft Edge

1. Open `edge://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `extension` folder.

The EyeDropper API needs Chrome or Edge 95 or newer on Windows, macOS, Linux or ChromeOS. It is not available on Android or in Firefox and Safari.

## How to use it

1. Click the toolbar button (or press `Alt+Shift+E`). The **Pick a color** button already has focus, so you can press **Enter**.
2. Your cursor turns into a magnifier. Click any pixel on the screen.
3. The color appears with its HEX, RGB, HSL and OKLCH values and is copied in your default format. Click any other value to copy that one.
4. Use the tabs below:
   - **History**: every color you picked. **Copy** uses your default format, **Fg** and **Bg** send a color to the contrast checker, the star pins it, the cross removes it.
   - **Contrast**: the WCAG check between a text color and a background.
   - **Page colors**: the most used colors on the current tab.
   - **Export**: your history as a palette file.

### Picking from the page

Some colors sit right under the popup. Press `Alt+Shift+G` (or click **On page** in the popup) and a small **Pick a color** button appears at the top right of the page. Click it, or press **Enter** since it has focus, then click any pixel. The color is saved to your history and copied, and the button goes away. **Esc** closes it.

The button is needed because browsers only open the EyeDropper after a click or key press on the page; a keyboard shortcut alone is not allowed to start it.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt+Shift+E` | Open the popup, with **Pick a color** focused |
| `Alt+Shift+G` | Show the picker button on the current page |
| `Enter` | Start picking (popup or page button) |
| `Esc` | Cancel a pick, or close the page button |
| Arrow keys, `Home`, `End` | Move between the popup tabs |

Change them at `chrome://extensions/shortcuts` (the options page has a button for it). If another extension already uses a key, Chrome leaves the shortcut unset and you can pick your own.

## Color formats

| Format | Example | Notes |
| --- | --- | --- |
| HEX | `#e4572e` | `#rrggbbaa` when the color is translucent. Optional uppercase. |
| RGB | `rgb(228, 87, 46)` | `rgba()` with alpha, or `rgb(228 87 46 / 50%)` with modern syntax on. |
| HSL | `hsl(13.5, 77.1%, 53.7%)` | One decimal, so values convert back to the same color. |
| OKLCH | `oklch(63.7% 0.184 36.48)` | CSS Color 4 math (sRGB to linear sRGB to OKLab to OKLCH). Greys show hue `0`. |

The converter on the [demo page](https://asimcreative.github.io/color-picker-extension/) reads any of these, plus `oklab()` and all 148 CSS color names (`navy`, `teal`, `crimson`...), and shows all four.

## Contrast checker

The ratio follows WCAG 2.x (the formula behind WCAG 2.1 and 2.2 success criteria 1.4.3, 1.4.6 and 1.4.11):

| Level | Minimum ratio |
| --- | --- |
| AA normal text | 4.5:1 |
| AA large text (24px, or 18.66px bold) | 3:1 |
| AAA normal text | 7:1 |
| AAA large text | 4.5:1 |
| UI components and graphics | 3:1 |

The ratio is shown with two decimals and truncated rather than rounded, so a ratio of 4.499 shows as 4.49 and fails, matching what you see. Translucent colors are painted over the background (and a translucent background over white) before the ratio is worked out.

## Page colors

Open the **Page colors** tab and the current page is scanned once (use **Scan page** to run it again). The scan runs only in that tab, only when you ask:

- Every rendered element's `background-color`, text `color`, border colors and SVG `fill` / `stroke` are read with `getComputedStyle`.
- Each color is weighted by what it paints: backgrounds by area, text by characters and font size, borders by width and length.
- Colors closer than a just-noticeable difference (OKLab distance 0.03) are merged into the heaviest one.
- Hidden, transparent and zero-size elements are skipped. Pages with more than 8,000 elements are sampled from the top.

Each result shows its share and main use (background, text, border or SVG). Click a swatch to copy it, **+** to add it to history, or **Add all to history** to start a palette from a website.

Colors inside images, videos and canvases are not part of the scan. Use the EyeDropper for those.

## Palette export

The **Export** tab turns your history (or **Pinned only**) into a file. Pick the format and the value format (HEX, RGB, HSL or OKLCH):

```css
/* CSS variables */
:root {
  --color-1: #e4572e;
  --color-2: #17bebb;
}
```

```scss
// SCSS variables
$color-1: #e4572e;
$color-2: #17bebb;
```

```css
/* Tailwind CSS v4 */
@theme {
  --color-1: #e4572e;
  --color-2: #17bebb;
}
```

```json
{
  "color-1": {
    "hex": "#e4572e",
    "rgb": "rgb(228, 87, 46)",
    "hsl": "hsl(13.5, 77.1%, 53.7%)",
    "oklch": "oklch(63.7% 0.184 36.48)"
  }
}
```

Set your own prefix in the options (for example `brand` gives `--brand-1`, and `--color-brand-1` for Tailwind). **Copy** puts the text on the clipboard; **Download** saves `palette.css`, `palette.scss`, `palette.json` or `palette-tailwind.css`.

## Options

Right-click the toolbar button and choose **Options**, or use the sliders icon in the popup.

| Option | Default |
| --- | --- |
| Default copy format | HEX |
| Copy the color right after picking it | On |
| Uppercase HEX | Off |
| Space-separated CSS syntax (`rgb(228 87 46 / 50%)`) | Off |
| Colors to keep in history (pinned colors not counted) | 50 (5 to 200) |
| Colors to show when scanning a page | 10 (3 to 24) |
| Export variable prefix | `color` |
| Default export value format | HEX |

The options page also lists your shortcuts and can delete every saved color.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `activeTab` | Lets the extension run in the tab you are looking at, only after you click the toolbar button or press one of its shortcuts. Used to scan page colors and to show the page picker button. |
| `scripting` | Runs the page color scan and the page picker button in that tab (`chrome.scripting.executeScript`). |
| `storage` | Keeps your color history and settings on your device (`chrome.storage.local`). |

There are no host permissions and no content scripts, so the extension cannot see pages you have not used it on. It does not use `tabs`, `downloads`, `clipboardRead` or any other permission. The EyeDropper itself needs no permission; the browser shows its own magnifier and only returns the one color you click.

## Privacy

- Nothing leaves your browser. The extension makes no network requests, has no analytics and loads no remote code.
- Your history stores the color, the time and the site name (for example `example.com`) where you picked it. It stays in your browser profile until you delete it.
- The page scan only reads colors and sizes, never text content or form values, and only when you open the Page colors tab.

Details are in [PRIVACY.md](PRIVACY.md).

## FAQ

### Is the Color Picker extension free?

Yes. It is free and open source under the MIT license, with no account, no ads and no paid tier.

### What data does it read, and does it send anything?

It reads the color you click with the EyeDropper, and the CSS colors of the current page only when you open the Page colors tab. Your history (color, time and site name) stays in your browser profile, and the extension makes no network requests, has no analytics and loads no remote code.

### How do I install it from GitHub?

It is not on the Chrome Web Store yet. Download or clone this repository, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `extension` folder. Full steps are in [Install](#install).

### What are the keyboard shortcuts?

`Alt+Shift+E` opens the popup with **Pick a color** focused and `Alt+Shift+G` shows a picker button on the page. The full list is in [Keyboard shortcuts](#keyboard-shortcuts).

### Which browsers are supported?

Chrome, Edge and Brave version 105 or newer on Windows, macOS, Linux and ChromeOS. The EyeDropper API is not available on Android or in Firefox and Safari.

### Why does the shortcut not start the eyedropper straight away?

Browsers only open the EyeDropper after a real click or key press in the page or popup. `Alt+Shift+E` opens the popup with the Pick button focused, so one **Enter** starts it. `Alt+Shift+G` shows a picker button on the page for the same reason.

### Can I pick colors outside the browser?

Yes. The EyeDropper magnifier works across the whole screen, including other apps, on Windows, macOS and Linux.

### Why is the OKLCH value slightly different from another tool?

Tools round differently. This one gives lightness with one decimal, chroma with three and hue with two, which is precise enough to convert back to the same HEX color within one step.

### Does the page scan find colors in images?

No. It reads CSS colors from the page's elements. Use the EyeDropper for photos, gradients, videos and canvas content.

### Why can the extension not scan some pages?

Chrome does not let any extension run on browser pages (`chrome://`, `edge://`), the Chrome Web Store or the built-in PDF viewer. The EyeDropper still works there, from the popup.

## Development

Requirements: Node 22 or newer.

```bash
npm install
npm test          # unit tests (node:test + jsdom)
npm run smoke     # end-to-end test in Chromium via Playwright
npm run icons     # re-render the icons and the social image from assets/*.svg
npm run zip       # build dist/color-picker-extension-<version>.zip
```

There is no build step: the files in `extension/` are what the browser loads.

### Project layout

```text
extension/
  manifest.json          Manifest V3
  background.js          shortcut handler and save-from-page messages
  content/picker-chip.js in-page picker button (injected on demand)
  lib/color.js           parsing, HEX/RGB/HSL/OKLCH conversion, WCAG contrast
  lib/history.js         history list: dedupe, pins, size limit
  lib/settings.js        option defaults and validation
  lib/palette.js         CSS, SCSS, JSON and Tailwind export
  lib/extract.js         self-contained page color scan
  popup/  options/  ui/  icons/
index.html, demo/        live demo page (GitHub Pages), also the smoke-test page
assets/                  icon and social image sources
scripts/                 build-icons.js, zip.js, smoke.js
test/                    unit tests
```

### Tests

`npm test` covers color parsing (every hex length, `rgb()`, `hsl()` with all hue units, `oklch()`, `oklab()`), conversions and round trips, OKLCH reference values, WCAG ratios and thresholds, history dedupe and pins, settings validation, every export format, and the page color scan. The scan is run from its `toString()` source inside a jsdom window, the same way Chrome injects it, to prove it is self-contained. A manifest test keeps the permission list, referenced files and developer credit in check and fails on any network call or `innerHTML` in the extension code.

`npm run smoke` serves the demo page, loads the unpacked extension in Playwright's Chromium and checks the shortcuts, picking (with a stubbed EyeDropper, since automation cannot click the real magnifier), copy, history dedupe and cancel, the contrast checker, the page color scan against the demo page's known palette, export and download, clearing with pins, options persistence, the page picker button and its save message, the no-EyeDropper message and the message for `chrome://` pages. Because automation cannot click the toolbar button, a temporary copy of the extension gets a host permission for `http://127.0.0.1/*` in place of the click's `activeTab` grant; the shipped manifest is unchanged. Set `HEADED=1` to watch it, `SMOKE_SCREENSHOTS=<dir>` to save screenshots, or `CHROMIUM_PATH` to use a specific Chromium build. Branded Google Chrome no longer accepts `--load-extension`, so use Playwright's Chromium (`npx playwright install chromium`).

## License

[MIT](LICENSE) © 2026 Muhammad Asim Saleem.

Built by [Asim Saleem](https://www.asimsaleem.dev).
