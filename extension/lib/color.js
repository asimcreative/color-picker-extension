/*
 * Color parsing, conversion and formatting.
 * Works in the extension pages, the service worker and Node (tests).
 * A color is a plain object { r, g, b, a } with r/g/b in 0-255 and a in 0-1.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ColorKit = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  /** Rounds to `digits` decimals and drops trailing zeros ("62.80" -> "62.8"). */
  function num(value, digits) {
    const factor = Math.pow(10, digits);
    let rounded = Math.round(value * factor) / factor;
    if (Object.is(rounded, -0)) rounded = 0;
    return String(rounded);
  }

  // ---------------------------------------------------------------- parsing

  function parseHex(str) {
    const m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(str);
    if (!m) return null;
    let hex = m[1];
    if (hex.length <= 4) hex = hex.split('').map((c) => c + c).join('');
    const int = (i) => parseInt(hex.slice(i, i + 2), 16);
    return {
      r: int(0),
      g: int(2),
      b: int(4),
      a: hex.length === 8 ? Math.round((int(6) / 255) * 1000) / 1000 : 1
    };
  }

  /** Splits "a, b, c / d" or "a b c / d" into [a, b, c, d?]. */
  function splitArgs(body) {
    const trimmed = body.trim();
    if (trimmed.includes(',')) {
      const parts = trimmed.split(',').map((s) => s.trim());
      if (parts.some((p) => p === '' || p.includes('/'))) return null;
      return parts;
    }
    const [main, alpha, extra] = trimmed.split('/');
    if (extra !== undefined) return null;
    const parts = main.trim().split(/\s+/).filter(Boolean);
    if (alpha !== undefined) {
      if (!alpha.trim()) return null;
      parts.push(alpha.trim());
    }
    return parts;
  }

  function parseNumber(token) {
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(token)) return NaN;
    return parseFloat(token);
  }

  function parseAlpha(token) {
    if (token === undefined) return 1;
    if (token === 'none') return 0;
    const pct = token.endsWith('%');
    const n = parseNumber(pct ? token.slice(0, -1) : token);
    if (Number.isNaN(n)) return NaN;
    return clamp(pct ? n / 100 : n, 0, 1);
  }

  function parseRgbChannel(token) {
    if (token === 'none') return 0;
    const pct = token.endsWith('%');
    const n = parseNumber(pct ? token.slice(0, -1) : token);
    if (Number.isNaN(n)) return NaN;
    return clamp(pct ? (n / 100) * 255 : n, 0, 255);
  }

  function parseHue(token) {
    if (token === 'none') return 0;
    const m = /^(.*?)(deg|grad|rad|turn)?$/i.exec(token);
    const n = parseNumber(m[1]);
    if (Number.isNaN(n)) return NaN;
    const unit = (m[2] || 'deg').toLowerCase();
    const deg = unit === 'rad' ? (n * 180) / Math.PI : unit === 'grad' ? n * 0.9 : unit === 'turn' ? n * 360 : n;
    // Rounding hides float noise such as 3.14159265rad -> 179.9999996deg.
    return ((Math.round(deg * 1e6) / 1e6) % 360 + 360) % 360;
  }

  function parsePercent(token) {
    if (token === 'none') return 0;
    const n = parseNumber(token.endsWith('%') ? token.slice(0, -1) : token);
    return Number.isNaN(n) ? NaN : clamp(n, 0, 100);
  }

  function parseFunction(str) {
    const m = /^(rgba?|hsla?|oklch|oklab)\(\s*(.*?)\s*\)$/i.exec(str);
    if (!m) return null;
    const fn = m[1].toLowerCase();
    const args = splitArgs(m[2]);
    if (!args || args.length < 3 || args.length > 4) return null;
    let color;
    if (fn === 'rgb' || fn === 'rgba') {
      const [r, g, b] = args.slice(0, 3).map(parseRgbChannel);
      color = { r: Math.round(r), g: Math.round(g), b: Math.round(b) };
    } else if (fn === 'hsl' || fn === 'hsla') {
      const h = parseHue(args[0]);
      const s = parsePercent(args[1]);
      const l = parsePercent(args[2]);
      if ([h, s, l].some(Number.isNaN)) return null;
      color = hslToRgb({ h, s, l });
    } else if (fn === 'oklch') {
      const lTok = args[0];
      const L = lTok.endsWith('%') ? parsePercent(lTok) / 100 : clamp(parseNumber(lTok), 0, 1);
      const cTok = args[1];
      const C = cTok.endsWith('%') ? (parseNumber(cTok.slice(0, -1)) / 100) * 0.4 : parseNumber(cTok);
      const H = parseHue(args[2]);
      if ([L, C, H].some(Number.isNaN)) return null;
      color = oklchToRgb({ l: L, c: Math.max(0, C), h: H });
    } else {
      const lTok = args[0];
      const L = lTok.endsWith('%') ? parsePercent(lTok) / 100 : clamp(parseNumber(lTok), 0, 1);
      const ab = (t) => (t.endsWith('%') ? (parseNumber(t.slice(0, -1)) / 100) * 0.4 : parseNumber(t));
      const A = ab(args[1]);
      const B = ab(args[2]);
      if ([L, A, B].some(Number.isNaN)) return null;
      color = oklabToRgb({ l: L, a: A, b: B });
    }
    if ([color.r, color.g, color.b].some(Number.isNaN)) return null;
    const a = parseAlpha(args[3]);
    if (Number.isNaN(a)) return null;
    color.a = Math.round(a * 1000) / 1000;
    return color;
  }

  const NAMED = {
    black: '#000000',
    white: '#ffffff',
    red: '#ff0000',
    green: '#008000',
    blue: '#0000ff',
    yellow: '#ffff00',
    gray: '#808080',
    grey: '#808080',
    orange: '#ffa500',
    purple: '#800080',
    rebeccapurple: '#663399',
    transparent: '#00000000'
  };

  /**
   * Parses #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba(), hsl()/hsla(),
   * oklch(), oklab() (comma or space syntax) and a few color names.
   * Returns null for anything it does not understand.
   */
  function parse(input) {
    if (input && typeof input === 'object' && 'r' in input) {
      return { r: input.r, g: input.g, b: input.b, a: input.a === undefined ? 1 : input.a };
    }
    if (typeof input !== 'string') return null;
    const str = input.trim().toLowerCase();
    if (!str) return null;
    if (NAMED[str]) return parseHex(NAMED[str]);
    if (str.startsWith('#') || /^[0-9a-f]{3,8}$/.test(str)) return parseHex(str);
    return parseFunction(str);
  }

  // ------------------------------------------------------------ conversions

  function hslToRgb({ h, s, l }) {
    const sat = s / 100;
    const light = l / 100;
    const k = (n) => (n + h / 30) % 12;
    const a = sat * Math.min(light, 1 - light);
    const f = (n) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
  }

  function rgbToHsl({ r, g, b }) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (d !== 0) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (max === rn) h = ((gn - bn) / d) % 6;
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: s * 100, l: l * 100 };
  }

  const toLinear = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const fromLinear = (v) => {
    const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    return Math.round(clamp(c, 0, 1) * 255);
  };

  /** sRGB -> OKLab (Björn Ottosson's matrices). */
  function rgbToOklab({ r, g, b }) {
    const lr = toLinear(r);
    const lg = toLinear(g);
    const lb = toLinear(b);
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    return {
      l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    };
  }

  /** OKLab -> sRGB, clipped to the sRGB gamut. */
  function oklabToRgb({ l: L, a: A, b: B }) {
    const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
    const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
    const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
    return {
      r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
    };
  }

  function rgbToOklch(color) {
    const { l, a, b } = rgbToOklab(color);
    const c = Math.sqrt(a * a + b * b);
    let h = (Math.atan2(b, a) * 180) / Math.PI;
    if (h < 0) h += 360;
    // Greys have no meaningful hue; report 0 instead of rounding noise.
    if (c < 0.0002) h = 0;
    return { l, c, h };
  }

  function oklchToRgb({ l, c, h }) {
    const rad = (h * Math.PI) / 180;
    return oklabToRgb({ l, a: c * Math.cos(rad), b: c * Math.sin(rad) });
  }

  /** Euclidean distance in OKLab, about 0.02 is a just noticeable difference. */
  function distance(x, y) {
    const p = rgbToOklab(parse(x));
    const q = rgbToOklab(parse(y));
    return Math.sqrt((p.l - q.l) ** 2 + (p.a - q.a) ** 2 + (p.b - q.b) ** 2);
  }

  // -------------------------------------------------------------- formatting

  const hex2 = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

  /** "#rrggbb", or "#rrggbbaa" when the color is not fully opaque. */
  function toHex(input, opts = {}) {
    const c = parse(input);
    if (!c) return null;
    let out = '#' + hex2(c.r) + hex2(c.g) + hex2(c.b);
    if (c.a < 1) out += hex2(c.a * 255);
    return opts.uppercase ? out.toUpperCase() : out;
  }

  function alphaText(a) {
    return num(a, 3);
  }

  function toRgbString(input, opts = {}) {
    const c = parse(input);
    if (!c) return null;
    if (opts.modern) {
      return `rgb(${c.r} ${c.g} ${c.b}${c.a < 1 ? ' / ' + num(c.a * 100, 1) + '%' : ''})`;
    }
    return c.a < 1 ? `rgba(${c.r}, ${c.g}, ${c.b}, ${alphaText(c.a)})` : `rgb(${c.r}, ${c.g}, ${c.b})`;
  }

  function toHslString(input, opts = {}) {
    const c = parse(input);
    if (!c) return null;
    const { h, s, l } = rgbToHsl(c);
    const hh = num(h, 1) === '360' ? '0' : num(h, 1);
    const ss = num(s, 1) + '%';
    const ll = num(l, 1) + '%';
    if (opts.modern) return `hsl(${hh} ${ss} ${ll}${c.a < 1 ? ' / ' + num(c.a * 100, 1) + '%' : ''})`;
    return c.a < 1 ? `hsla(${hh}, ${ss}, ${ll}, ${alphaText(c.a)})` : `hsl(${hh}, ${ss}, ${ll})`;
  }

  /** CSS Color 4 oklch(): lightness as a percentage, chroma and hue as numbers. */
  function toOklchString(input) {
    const c = parse(input);
    if (!c) return null;
    const { l, c: chroma, h } = rgbToOklch(c);
    const hh = num(h, 2) === '360' ? '0' : num(h, 2);
    const alpha = c.a < 1 ? ' / ' + alphaText(c.a) : '';
    return `oklch(${num(l * 100, 1)}% ${num(chroma, 3)} ${hh}${alpha})`;
  }

  const FORMATS = ['hex', 'rgb', 'hsl', 'oklch'];
  const FORMAT_LABELS = { hex: 'HEX', rgb: 'RGB', hsl: 'HSL', oklch: 'OKLCH' };

  /** Formats a color for copying. opts: { uppercase, modern }. */
  function format(input, fmt = 'hex', opts = {}) {
    switch (fmt) {
      case 'rgb':
        return toRgbString(input, opts);
      case 'hsl':
        return toHslString(input, opts);
      case 'oklch':
        return toOklchString(input);
      default:
        return toHex(input, opts);
    }
  }

  function allFormats(input, opts = {}) {
    return Object.fromEntries(FORMATS.map((f) => [f, format(input, f, opts)]));
  }

  // ---------------------------------------------------------------- contrast

  /** WCAG 2.x relative luminance of an opaque color. */
  function luminance(input) {
    const c = parse(input);
    return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
  }

  /** Paints a (possibly translucent) color over an opaque backdrop. */
  function composite(top, bottom) {
    const t = parse(top);
    const b = parse(bottom);
    const mix = (x, y) => Math.round(x * t.a + y * (1 - t.a));
    return { r: mix(t.r, b.r), g: mix(t.g, b.g), b: mix(t.b, b.b), a: 1 };
  }

  /**
   * WCAG 2.x contrast ratio between text and background, from 1 to 21.
   * A translucent background is painted over white first, then the text
   * color over the result.
   */
  function contrastRatio(foreground, background) {
    const bgRaw = parse(background);
    const fgRaw = parse(foreground);
    if (!bgRaw || !fgRaw) return null;
    const bg = bgRaw.a < 1 ? composite(bgRaw, '#ffffff') : bgRaw;
    const fg = fgRaw.a < 1 ? composite(fgRaw, bg) : fgRaw;
    const l1 = luminance(fg);
    const l2 = luminance(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  const WCAG_LEVELS = [
    { id: 'aa-normal', label: 'AA normal text', min: 4.5 },
    { id: 'aa-large', label: 'AA large text', min: 3 },
    { id: 'aaa-normal', label: 'AAA normal text', min: 7 },
    { id: 'aaa-large', label: 'AAA large text', min: 4.5 },
    { id: 'ui', label: 'UI components and graphics', min: 3 }
  ];

  /**
   * Ratio plus pass/fail for every WCAG level. The ratio is truncated (not
   * rounded) to two decimals for display, so 4.499 shows as 4.49 and fails,
   * matching what is displayed.
   */
  function checkContrast(foreground, background) {
    const ratio = contrastRatio(foreground, background);
    if (ratio === null) return null;
    const display = Math.floor(ratio * 100 + 1e-9) / 100;
    return {
      ratio,
      display: display.toFixed(2),
      levels: WCAG_LEVELS.map((lv) => ({ ...lv, pass: ratio >= lv.min }))
    };
  }

  /** Black or white, whichever reads better on the given color. */
  function readableOn(input) {
    return contrastRatio('#000000', input) >= contrastRatio('#ffffff', input) ? '#000000' : '#ffffff';
  }

  return {
    parse,
    hslToRgb,
    rgbToHsl,
    rgbToOklab,
    oklabToRgb,
    rgbToOklch,
    oklchToRgb,
    distance,
    toHex,
    toRgbString,
    toHslString,
    toOklchString,
    format,
    allFormats,
    FORMATS,
    FORMAT_LABELS,
    luminance,
    composite,
    contrastRatio,
    checkContrast,
    readableOn,
    WCAG_LEVELS
  };
});
