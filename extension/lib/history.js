/*
 * Picked-color history. The list is newest first; each entry is
 * { hex, at, source, pinned }. Pure list functions plus storage helpers.
 */
(function (root, factory) {
  const api = factory(root.ColorKit || (typeof require === 'function' ? require('./color.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PickerHistory = api;
})(typeof self !== 'undefined' ? self : this, function (ColorKit) {
  'use strict';

  /** Lowercase #rrggbb / #rrggbbaa, or null. */
  function normalizeHex(value) {
    const hex = ColorKit.toHex(value);
    return hex ? hex.toLowerCase() : null;
  }

  function sanitize(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const hex = item && normalizeHex(item.hex);
      if (!hex || seen.has(hex)) continue;
      seen.add(hex);
      out.push({
        hex,
        at: Number.isFinite(item.at) ? item.at : 0,
        source: typeof item.source === 'string' ? item.source.slice(0, 253) : '',
        pinned: item.pinned === true
      });
    }
    return out;
  }

  /** Drops the oldest unpinned entries beyond `max`. Pinned entries always stay. */
  function trim(list, max) {
    let unpinned = 0;
    return list.filter((item) => item.pinned || ++unpinned <= max);
  }

  /**
   * Adds a color at the top. Picking a color that is already in the list
   * moves it to the top (keeping its pin) instead of adding a duplicate.
   */
  function add(list, color, { max = 50, source = '', at = Date.now() } = {}) {
    const hex = normalizeHex(color);
    if (!hex) return sanitize(list);
    const current = sanitize(list);
    const existing = current.find((item) => item.hex === hex);
    const rest = current.filter((item) => item.hex !== hex);
    const entry = { hex, at, source: source || (existing ? existing.source : ''), pinned: existing ? existing.pinned : false };
    return trim([entry, ...rest], max);
  }

  function addMany(list, colors, opts = {}) {
    // Add in reverse so the first color ends up on top.
    return [...colors].reverse().reduce((acc, c) => add(acc, c, opts), sanitize(list));
  }

  function remove(list, hex) {
    const target = normalizeHex(hex);
    return sanitize(list).filter((item) => item.hex !== target);
  }

  function togglePin(list, hex) {
    const target = normalizeHex(hex);
    return sanitize(list).map((item) => (item.hex === target ? { ...item, pinned: !item.pinned } : item));
  }

  /** Clears the history but keeps pinned colors. */
  function clearUnpinned(list) {
    return sanitize(list).filter((item) => item.pinned);
  }

  async function load() {
    const { history } = await chrome.storage.local.get('history');
    return sanitize(history);
  }

  let lastUpdate = Promise.resolve();

  /**
   * Loads the list, changes it with `fn` and saves it. Updates run one after
   * another: two quick clicks would otherwise both start from the same stored
   * list, and the second save would undo the first.
   */
  function update(fn) {
    const run = lastUpdate.then(async () => {
      const next = sanitize(fn(await load()));
      await chrome.storage.local.set({ history: next });
      return next;
    });
    lastUpdate = run.catch(() => {});
    return run;
  }

  return { normalizeHex, sanitize, trim, add, addMany, remove, togglePin, clearUnpinned, load, update };
});
