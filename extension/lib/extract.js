/*
 * Finds the most used colors on a page.
 *
 * cpExtractPageColors() is injected with chrome.scripting.executeScript({ func }),
 * which sends only the function's source text to the page. It must therefore
 * be completely self-contained: no closures, no imports, no helpers outside it.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PageColors = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Walks the rendered elements and weighs every visible color by how much
   * of the page it paints:
   *   background-color  element area
   *   color (text)      characters x font size squared x ink factor
   *   border-*-color    border width x side length
   *   SVG fill/stroke   a share of the shape's box
   * Near-identical colors (OKLab distance below `threshold`) are merged into
   * the heaviest one. Returns the top `limit` colors with their share.
   */
  function cpExtractPageColors(options) {
    const opts = options || {};
    const limit = opts.limit || 10;
    const threshold = typeof opts.threshold === 'number' ? opts.threshold : 0.03;
    const maxElements = opts.maxElements || 8000;
    const ignoreId = 'cp-pick-chip-host';
    const doc = document;
    const win = window;

    let canvasCtx;
    const cache = new Map();

    function parseCssColor(value) {
      if (!value || value === 'none' || value === 'transparent' || value.indexOf('url(') === 0) return null;
      if (cache.has(value)) return cache.get(value);
      let rgba = null;
      const m = /^rgba?\(([^)]*)\)$/.exec(value.trim());
      if (m) {
        const parts = m[1].split(/[\s,/]+/).filter(Boolean);
        if (parts.length >= 3) {
          const ch = (p) => (p.slice(-1) === '%' ? (parseFloat(p) / 100) * 255 : parseFloat(p));
          let a = parts.length > 3 ? parts[3] : '1';
          a = a.slice(-1) === '%' ? parseFloat(a) / 100 : parseFloat(a);
          rgba = [ch(parts[0]), ch(parts[1]), ch(parts[2]), a];
        }
      } else {
        // color(srgb ...), oklch(...), lab(...) and friends: let the browser
        // paint one pixel and read it back as sRGB.
        try {
          if (canvasCtx === undefined) {
            const canvas = doc.createElement('canvas');
            canvas.width = 1;
            canvas.height = 1;
            canvasCtx = canvas.getContext('2d', { willReadFrequently: true }) || null;
          }
          if (canvasCtx) {
            canvasCtx.clearRect(0, 0, 1, 1);
            canvasCtx.fillStyle = '#000';
            canvasCtx.fillStyle = value;
            canvasCtx.fillRect(0, 0, 1, 1);
            const d = canvasCtx.getImageData(0, 0, 1, 1).data;
            rgba = [d[0], d[1], d[2], d[3] / 255];
          }
        } catch (e) {
          rgba = null;
        }
      }
      if (rgba && rgba.some((n) => Number.isNaN(n))) rgba = null;
      if (rgba) {
        rgba = rgba.map((n, i) => (i < 3 ? Math.round(Math.min(255, Math.max(0, n))) : Math.min(1, Math.max(0, n))));
        if (rgba[3] >= 0.995) rgba[3] = 1;
      }
      cache.set(value, rgba);
      return rgba;
    }

    function toHex(rgba) {
      const h = (n) => Math.round(n).toString(16).padStart(2, '0');
      return '#' + h(rgba[0]) + h(rgba[1]) + h(rgba[2]) + (rgba[3] < 1 ? h(rgba[3] * 255) : '');
    }

    function oklab(rgba) {
      const lin = (c) => {
        const v = c / 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      };
      const r = lin(rgba[0]);
      const g = lin(rgba[1]);
      const b = lin(rgba[2]);
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
      ];
    }

    const buckets = new Map();
    function add(value, weight, kind) {
      if (!(weight > 0)) return;
      const rgba = parseCssColor(value);
      if (!rgba || rgba[3] < 0.05) return;
      const hex = toHex(rgba);
      let bucket = buckets.get(hex);
      if (!bucket) {
        bucket = { hex, rgba, weight: 0, count: 0, uses: { background: 0, text: 0, border: 0, svg: 0 } };
        buckets.set(hex, bucket);
      }
      bucket.weight += weight;
      bucket.count += 1;
      bucket.uses[kind] += weight;
    }

    const rootEl = doc.documentElement;
    const body = doc.body;
    const docWidth = Math.max(rootEl.scrollWidth || 0, win.innerWidth || 0, 1);
    const docHeight = Math.max(rootEl.scrollHeight || 0, win.innerHeight || 0, 1);
    const docArea = docWidth * docHeight;

    const elements = [rootEl];
    if (body) elements.push(body, ...body.querySelectorAll('*'));
    let scanned = 0;
    let truncated = false;
    let rootPaintsCanvas = false;
    // opacity is not inherited in computed styles, but opacity: 0 hides the
    // whole subtree. Parents come before their children in document order.
    const invisible = new Set();

    for (const el of elements) {
      if (scanned >= maxElements) {
        truncated = true;
        break;
      }
      if (el.id === ignoreId || (el.closest && el.closest('#' + ignoreId))) continue;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') continue;
      if (invisible.has(el.parentElement)) {
        invisible.add(el);
        continue;
      }
      const style = win.getComputedStyle(el);
      if (!style || style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') continue;
      if (parseFloat(style.opacity) === 0) {
        invisible.add(el);
        continue;
      }

      let area;
      if (el === rootEl) {
        area = docArea;
      } else if (el === body && !rootPaintsCanvas) {
        // CSS propagates the body background to the whole canvas when the
        // root element has none.
        area = docArea;
      } else {
        const rect = el.getBoundingClientRect();
        if (!(rect.width > 0 && rect.height > 0)) continue;
        area = Math.min(rect.width * rect.height, docArea);
      }
      scanned++;

      const bg = parseCssColor(style.backgroundColor);
      if (el === rootEl && bg && bg[3] >= 0.05) rootPaintsCanvas = true;
      add(style.backgroundColor, area, 'background');

      let chars = 0;
      for (const node of el.childNodes) {
        if (node.nodeType === 3) chars += node.nodeValue.replace(/\s+/g, '').length;
      }
      if (chars > 0) {
        const size = parseFloat(style.fontSize) || 16;
        add(style.color, chars * size * size * 0.3, 'text');
      }

      const rect = el === rootEl || el === body ? null : el.getBoundingClientRect();
      if (rect) {
        const sides = [
          ['Top', rect.width],
          ['Right', rect.height],
          ['Bottom', rect.width],
          ['Left', rect.height]
        ];
        for (const [side, length] of sides) {
          const bs = style['border' + side + 'Style'];
          const bw = parseFloat(style['border' + side + 'Width']) || 0;
          if (bw > 0 && bs && bs !== 'none' && bs !== 'hidden') add(style['border' + side + 'Color'], bw * length, 'border');
        }
        const ns = el.namespaceURI;
        if (ns === 'http://www.w3.org/2000/svg' && tag.toLowerCase() !== 'svg') {
          add(style.fill, area * 0.5, 'svg');
          const sw = parseFloat(style.strokeWidth) || 0;
          if (sw > 0) add(style.stroke, sw * (rect.width + rect.height) * 2, 'svg');
        }
      }
    }

    // Merge near duplicates into the heaviest member.
    const sorted = [...buckets.values()].sort((a, b) => b.weight - a.weight);
    const clusters = [];
    for (const b of sorted) {
      const lab = oklab(b.rgba);
      const home = clusters.find((c) => {
        if (Math.abs(c.rgba[3] - b.rgba[3]) > 0.1) return false;
        const d = Math.sqrt((c.lab[0] - lab[0]) ** 2 + (c.lab[1] - lab[1]) ** 2 + (c.lab[2] - lab[2]) ** 2);
        return d < threshold;
      });
      if (home) {
        home.weight += b.weight;
        home.count += b.count;
        home.merged.push(b.hex);
        for (const k in b.uses) home.uses[k] += b.uses[k];
      } else {
        clusters.push({ hex: b.hex, rgba: b.rgba, lab, weight: b.weight, count: b.count, merged: [], uses: { ...b.uses } });
      }
    }
    clusters.sort((a, b) => b.weight - a.weight);
    const total = clusters.reduce((n, c) => n + c.weight, 0) || 1;

    return {
      url: location.href,
      scanned,
      truncated,
      distinct: clusters.length,
      colors: clusters.slice(0, limit).map((c) => {
        const mainUse = Object.keys(c.uses).reduce((best, k) => (c.uses[k] > c.uses[best] ? k : best), 'background');
        return {
          hex: c.hex,
          share: Math.round((c.weight / total) * 10000) / 10000,
          count: c.count,
          use: mainUse,
          merged: c.merged.slice(0, 8)
        };
      })
    };
  }

  return { cpExtractPageColors };
});
