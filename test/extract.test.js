'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { cpExtractPageColors } = require('../extension/lib/extract.js');

/**
 * Builds a jsdom page where layout comes from data-w / data-h attributes
 * (jsdom has no layout engine) and computed styles come from inline styles.
 */
function makeDom(body, { rootBg = '' } = {}) {
  const dom = new JSDOM(`<!doctype html><html style="${rootBg ? 'background-color:' + rootBg : ''}"><body>${body}</body></html>`, {
    url: 'https://example.com/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const win = dom.window;
  win.Element.prototype.getBoundingClientRect = function () {
    const w = Number(this.getAttribute('data-w') || 0);
    const h = Number(this.getAttribute('data-h') || 0);
    return { width: w, height: h, top: 0, left: 0, right: w, bottom: h };
  };
  win.getComputedStyle = (el) => {
    const inline = el.style;
    const pick = (prop, fallback) => inline[prop] || fallback;
    let color = '';
    for (let n = el; n && n.style; n = n.parentElement) {
      if (n.style.color) {
        color = n.style.color;
        break;
      }
    }
    const out = {
      display: pick('display', 'block'),
      visibility: pick('visibility', 'visible'),
      opacity: pick('opacity', '1'),
      backgroundColor: pick('backgroundColor', 'rgba(0, 0, 0, 0)'),
      color: color || 'rgb(0, 0, 0)',
      fontSize: pick('fontSize', '16px'),
      fill: el.getAttribute('fill') || 'rgb(0, 0, 0)',
      stroke: 'none',
      strokeWidth: '0'
    };
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      out[`border${side}Style`] = pick(`border${side}Style`, 'none');
      out[`border${side}Width`] = pick(`border${side}Width`, '0px');
      out[`border${side}Color`] = pick(`border${side}Color`, color || 'rgb(0, 0, 0)');
    }
    return out;
  };
  return dom;
}

/** Runs the function from its source text, the same way Chrome injects it. */
function extract(dom, opts) {
  const src = `(${cpExtractPageColors.toString()})(${JSON.stringify(opts || {})})`;
  return JSON.parse(JSON.stringify(dom.window.eval(src)));
}

test('ranks colors by painted area and reports shares', () => {
  const dom = makeDom(
    '<div data-w="1024" data-h="200" style="background-color:#e4572e"></div>' +
      '<div data-w="300" data-h="100" style="background-color:#17bebb"></div>' +
      '<p data-w="500" data-h="20" style="color:#2e282a">Hello world</p>',
    { rootBg: '#ffffff' }
  );
  const result = extract(dom);
  const hexes = result.colors.map((c) => c.hex);
  assert.deepEqual(hexes, ['#ffffff', '#e4572e', '#17bebb', '#2e282a']);
  assert.equal(result.colors[0].use, 'background');
  assert.equal(result.colors[3].use, 'text');
  const sum = result.colors.reduce((n, c) => n + c.share, 0);
  assert.ok(Math.abs(sum - 1) < 0.001, `shares add up to 100% (${sum})`);
  // 1024x768 canvas vs a 1024x200 block.
  assert.ok(Math.abs(result.colors[1].share / result.colors[0].share - 200 / 768) < 0.01);
  assert.equal(result.truncated, false);
  assert.equal(result.url, 'https://example.com/');
});

test('the body background paints the canvas when the root has none', () => {
  const dom = makeDom('<div data-w="100" data-h="100" style="background-color:#17bebb"></div>');
  dom.window.document.body.style.backgroundColor = '#fafafa';
  const result = extract(dom);
  assert.equal(result.colors[0].hex, '#fafafa');
  assert.ok(result.colors[0].share > 0.95);
});

test('skips transparent, hidden and zero-size elements', () => {
  const dom = makeDom(
    '<div data-w="500" data-h="500" style="background-color:rgba(0,0,0,0)"></div>' +
      '<div data-w="500" data-h="500" style="background-color:#ff0000;display:none"></div>' +
      '<div data-w="500" data-h="500" style="background-color:#00ff00;visibility:hidden"></div>' +
      '<div data-w="500" data-h="500" style="background-color:#0000ff;opacity:0"></div>' +
      '<div data-w="0" data-h="500" style="background-color:#ffff00"></div>' +
      '<div data-w="10" data-h="10" style="background-color:#663399"></div>' +
      '<div id="cp-pick-chip-host" data-w="300" data-h="60" style="background-color:#ff00ff"></div>',
    { rootBg: '#ffffff' }
  );
  const hexes = extract(dom).colors.map((c) => c.hex);
  assert.deepEqual(hexes, ['#ffffff', '#663399'], 'only the root and the small visible box');
});

test('skips everything inside an element with opacity: 0', () => {
  const dom = makeDom(
    '<div data-w="400" data-h="400" style="opacity:0">' +
      '<div data-w="400" data-h="200" style="background-color:#e4572e"><p data-w="300" data-h="40" style="color:#3d2c8d">Closed menu</p></div>' +
      '</div>' +
      '<div data-w="100" data-h="100" style="background-color:#17bebb"></div>',
    { rootBg: '#ffffff' }
  );
  const result = extract(dom);
  assert.deepEqual(result.colors.map((c) => c.hex), ['#ffffff', '#17bebb']);
});

test('merges near-identical colors into the heaviest one', () => {
  const dom = makeDom(
    '<div data-w="400" data-h="100" style="background-color:#e4572e"></div>' +
      '<div data-w="100" data-h="100" style="background-color:#e5582f"></div>' +
      '<div data-w="100" data-h="100" style="background-color:#e3562d"></div>' +
      '<div data-w="50" data-h="50" style="background-color:#17bebb"></div>',
    { rootBg: '#ffffff' }
  );
  const result = extract(dom);
  const top = result.colors.find((c) => c.hex === '#e4572e');
  assert.deepEqual(top.merged.sort(), ['#e3562d', '#e5582f']);
  assert.equal(top.count, 3);
  assert.equal(result.distinct, 3);

  const strict = extract(dom, { threshold: 0 });
  assert.equal(strict.distinct, 5, 'threshold 0 keeps every color');
});

test('weighs text by length and size, borders by width and length', () => {
  const dom = makeDom(
    '<h1 data-w="600" data-h="40" style="color:#2e282a;font-size:32px">Big headline here</h1>' +
      '<p data-w="600" data-h="20" style="color:#76b041;font-size:12px">tiny</p>' +
      '<div data-w="200" data-h="100" style="border-top-style:solid;border-top-width:4px;border-top-color:#ffc914"></div>',
    { rootBg: '#ffffff' }
  );
  const result = extract(dom);
  const byHex = Object.fromEntries(result.colors.map((c) => [c.hex, c]));
  assert.ok(byHex['#2e282a'].share > byHex['#76b041'].share);
  assert.equal(byHex['#ffc914'].use, 'border');
  assert.equal(byHex['#2e282a'].use, 'text');
});

test('limit and maxElements cap the work and the output', () => {
  const boxes = Array.from({ length: 30 }, (_, i) => {
    const hue = (i * 12).toString().padStart(3, '0');
    return `<div data-w="10" data-h="${10 + i}" style="background-color:hsl(${hue}, 80%, 50%)"></div>`;
  });
  const dom = makeDom(boxes.join(''), { rootBg: '#ffffff' });
  assert.equal(extract(dom, { limit: 5 }).colors.length, 5);
  const capped = extract(dom, { maxElements: 10 });
  assert.equal(capped.truncated, true);
  assert.equal(capped.scanned, 10);
});

test('translucent colors keep their alpha and invisible ones are dropped', () => {
  const dom = makeDom(
    '<div data-w="200" data-h="200" style="background-color:rgba(0, 0, 0, 0.5)"></div>' +
      '<div data-w="200" data-h="200" style="background-color:rgba(255, 0, 0, 0.02)"></div>',
    { rootBg: '#ffffff' }
  );
  const hexes = extract(dom).colors.map((c) => c.hex);
  assert.deepEqual(hexes, ['#ffffff', '#00000080']);
});
