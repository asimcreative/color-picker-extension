'use strict';

/* global ColorKit, PickerSettings, PickerHistory */
importScripts('lib/color.js', 'lib/settings.js', 'lib/history.js');

const CHIP_FILE = 'content/picker-chip.js';

/** Shows the in-page picker button in a tab. */
async function startPagePicker(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: [CHIP_FILE] });
}

function hostOf(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname : u.protocol === 'file:' ? 'local file' : '';
  } catch (e) {
    return '';
  }
}

/** Saves a color picked on a page and tells the page what to copy. */
async function handlePicked({ value, source = '' }) {
  const hex = PickerHistory.normalizeHex(value);
  if (!hex) return { ok: false };
  const settings = await PickerSettings.load();
  await PickerHistory.update((list) => PickerHistory.add(list, hex, { max: settings.historySize, source }));
  return {
    ok: true,
    hex,
    text: ColorKit.format(hex, settings.copyFormat, PickerSettings.formatOptions(settings)),
    autoCopy: settings.autoCopy
  };
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'pick-on-page') return;
  const target = tab && tab.id != null ? tab : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!target) return;
  try {
    await startPagePicker(target.id);
  } catch (e) {
    // Browser pages and the Web Store cannot be scripted; nothing to show there.
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'cp:picked' || sender.id !== chrome.runtime.id || !sender.tab) return false;
  handlePicked({ value: message.value, source: hostOf(sender.url || sender.tab.url || '') }).then(sendResponse, () => sendResponse({ ok: false }));
  return true; // async response
});

// Exposed for the end-to-end test.
self.startPagePicker = startPagePicker;
self.handlePicked = handlePicked;
