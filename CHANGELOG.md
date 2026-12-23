# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- The color parser no longer accepts a fourth value in space syntax without a slash, such as `rgb(255 0 0 0.5)`. That is invalid CSS and was read as an opaque color; it is now rejected like any other invalid input.

## 1.1.0 - 2026-12-21

### Added

- The color parser (contrast checker inputs and the demo converter) now reads all 148 CSS named colors, such as `navy`, `teal` and `crimson`, instead of 13. Names that are Object prototype keys (`constructor`, `__proto__`) are no longer looked up on the prototype.

### Fixed

- Quick changes to the history, such as removing two colors one right after the other, could undo each other because both started from the same saved list. Updates now run one after another.
- Page colors counted the contents of elements hidden with `opacity: 0`, such as closed menus and dialogs. Only the hidden element itself was skipped; now everything inside it is skipped too.

## 1.0.0 - 2026-12-16

First public release.

### Added

- Pick any color on screen with the browser's EyeDropper API, from the popup or from an in-page picker button (`Alt+Shift+G`).
- Copy a color as HEX, RGB, HSL or OKLCH. OKLCH uses the CSS Color 4 OKLab math. Optional uppercase HEX and space-separated CSS syntax.
- Color history with copy, pin, remove and clear (pinned colors are kept). Picking a color that is already saved moves it to the top.
- WCAG 2.x contrast checker: ratio, AA and AAA results for normal and large text, non-text contrast, live sample, swap, and support for translucent colors.
- Page colors: scans the current tab and lists its most used colors by painted area, merging near-identical shades, with copy and add-to-history.
- Palette export of the history (or only pinned colors) as CSS custom properties, SCSS variables, JSON or a Tailwind CSS v4 `@theme` block, to the clipboard or a file.
- Options page for the default copy format, copy-after-pick, history size, page color count, export prefix and value format.
- Keyboard shortcuts: `Alt+Shift+E` opens the popup with the Pick button focused, `Alt+Shift+G` picks on the page.
- Light and dark themes that follow the system setting.
- Live demo page with a color converter and contrast checker.
