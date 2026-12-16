/*
 * User settings: defaults, validation and chrome.storage helpers.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PickerSettings = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULTS = Object.freeze({
    copyFormat: 'hex', // hex | rgb | hsl | oklch
    uppercaseHex: false,
    modernSyntax: false, // rgb(1 2 3 / 50%) instead of rgba(1, 2, 3, 0.5)
    autoCopy: true, // copy right after a pick
    historySize: 50,
    exportPrefix: 'color',
    exportValueFormat: 'hex',
    pageColorCount: 10
  });

  const FORMATS = ['hex', 'rgb', 'hsl', 'oklch'];

  const intIn = (value, min, max, fallback) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };

  /** Turns any text into a safe CSS custom property / SCSS variable prefix. */
  function slugPrefix(value, fallback = DEFAULTS.exportPrefix) {
    const slug = String(value == null ? '' : value)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (!slug) return fallback;
    return /^[0-9]/.test(slug) ? 'c-' + slug : slug;
  }

  /** Returns a complete, valid settings object for any stored value. */
  function normalize(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      copyFormat: FORMATS.includes(s.copyFormat) ? s.copyFormat : DEFAULTS.copyFormat,
      uppercaseHex: typeof s.uppercaseHex === 'boolean' ? s.uppercaseHex : DEFAULTS.uppercaseHex,
      modernSyntax: typeof s.modernSyntax === 'boolean' ? s.modernSyntax : DEFAULTS.modernSyntax,
      autoCopy: typeof s.autoCopy === 'boolean' ? s.autoCopy : DEFAULTS.autoCopy,
      historySize: intIn(s.historySize, 5, 200, DEFAULTS.historySize),
      exportPrefix: slugPrefix(s.exportPrefix),
      exportValueFormat: FORMATS.includes(s.exportValueFormat) ? s.exportValueFormat : DEFAULTS.exportValueFormat,
      pageColorCount: intIn(s.pageColorCount, 3, 24, DEFAULTS.pageColorCount)
    };
  }

  /** Options for ColorKit.format() derived from the settings. */
  function formatOptions(settings) {
    return { uppercase: settings.uppercaseHex, modern: settings.modernSyntax };
  }

  async function load() {
    const { settings } = await chrome.storage.local.get('settings');
    return normalize(settings);
  }

  async function save(patch) {
    const next = normalize({ ...(await load()), ...patch });
    await chrome.storage.local.set({ settings: next });
    return next;
  }

  return { DEFAULTS, FORMATS, normalize, slugPrefix, formatOptions, load, save };
});
