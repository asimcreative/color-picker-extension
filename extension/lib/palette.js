/*
 * Palette export: CSS custom properties, SCSS variables, JSON and a
 * Tailwind CSS v4 @theme block.
 */
(function (root, factory) {
  const api = factory(root.ColorKit || (typeof require === 'function' ? require('./color.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PaletteExport = api;
})(typeof self !== 'undefined' ? self : this, function (ColorKit) {
  'use strict';

  const EXPORT_FORMATS = [
    { id: 'css', label: 'CSS variables', ext: 'css', mime: 'text/css' },
    { id: 'scss', label: 'SCSS variables', ext: 'scss', mime: 'text/x-scss' },
    { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json' },
    { id: 'tailwind', label: 'Tailwind v4 @theme', ext: 'css', mime: 'text/css' }
  ];

  /** Variable names: prefix-1, prefix-2, ... */
  function names(count, prefix) {
    return Array.from({ length: count }, (_, i) => `${prefix}-${i + 1}`);
  }

  function valid(colors) {
    return colors.map((c) => ColorKit.parse(c)).filter(Boolean);
  }

  /**
   * colors: array of color strings. opts: { prefix, valueFormat, uppercase, modern }.
   * Returns the file text (always ending in a newline).
   */
  function exportPalette(colors, formatId = 'css', opts = {}) {
    const prefix = opts.prefix || 'color';
    const valueFormat = opts.valueFormat || 'hex';
    const fmtOpts = { uppercase: !!opts.uppercase, modern: !!opts.modern };
    const list = valid(colors || []);
    const keys = names(list.length, prefix);
    const value = (c) => ColorKit.format(c, valueFormat, fmtOpts);

    switch (formatId) {
      case 'scss':
        return list.map((c, i) => `$${keys[i]}: ${value(c)};`).join('\n') + '\n';
      case 'json': {
        const out = {};
        list.forEach((c, i) => {
          out[keys[i]] = ColorKit.allFormats(c, fmtOpts);
        });
        return JSON.stringify(out, null, 2) + '\n';
      }
      case 'tailwind': {
        // Tailwind v4 reads colors from --color-* theme variables.
        const twKeys = prefix === 'color' ? keys.map((k) => k.slice('color-'.length)) : keys;
        const body = list.map((c, i) => `  --color-${twKeys[i]}: ${value(c)};`).join('\n');
        return `@theme {\n${body}${body ? '\n' : ''}}\n`;
      }
      case 'css':
      default: {
        const body = list.map((c, i) => `  --${keys[i]}: ${value(c)};`).join('\n');
        return `:root {\n${body}${body ? '\n' : ''}}\n`;
      }
    }
  }

  function fileInfo(formatId) {
    const f = EXPORT_FORMATS.find((x) => x.id === formatId) || EXPORT_FORMATS[0];
    return { filename: f.id === 'tailwind' ? 'palette-tailwind.css' : `palette.${f.ext}`, mime: f.mime };
  }

  return { EXPORT_FORMATS, exportPalette, fileInfo };
});
