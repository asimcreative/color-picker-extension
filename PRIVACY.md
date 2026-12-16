# Privacy policy

_Last updated: 16 December 2026_

Color Picker is a browser extension by Muhammad Asim Saleem. This policy explains what it does with data. The short version: **it collects nothing and sends nothing anywhere.**

## What the extension reads

- **Picked colors.** When you use the eyedropper, the browser returns only the single color you click. The extension never sees a screenshot or any other pixel.
- **Page colors.** When you open the Page colors tab, the extension reads the CSS colors and sizes of the elements on the current tab to work out its most used colors. It does not read text content, form values, cookies or anything else. It does this only for that tab and only when you ask.
- **Site name.** When you pick a color, the host name of the current tab (for example `example.com`) is saved with it, so you can see where a color came from.

## What is stored

In the extension's local storage on your device (`chrome.storage.local`):

- your color history: each color, when you picked it, the site name and whether it is pinned;
- your settings from the options page.

Nothing else is stored. You can delete single colors in the popup, clear the history there (pinned colors are kept), or delete everything from the options page. Removing the extension deletes all of it.

## What is shared

Nothing. The extension contains no analytics, tracking, advertising or remote code, and it makes no network requests. Colors only leave the extension when you copy them to the clipboard or download a palette file yourself.

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab` | Gives access to the current tab only after you click the toolbar button or use a shortcut, to scan its colors or show the page picker button. |
| `scripting` | Runs the color scan and the page picker button in that tab. |
| `storage` | Saves your color history and settings on your device. |

The extension does not request access to all websites, your browsing history, downloads, cookies or any other data.

## Changes

If this policy changes, the new version will be published in this file in the project repository, with a new date at the top.

## Contact

Questions can be raised in the project's issue tracker: https://github.com/asimcreative/color-picker-extension/issues
