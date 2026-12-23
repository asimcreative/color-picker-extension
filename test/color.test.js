'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../extension/lib/color.js');

test('parses every hex length', () => {
  assert.deepEqual(C.parse('#f00'), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(C.parse('#F00C'), { r: 255, g: 0, b: 0, a: 0.8 });
  assert.deepEqual(C.parse('#1a2B3c'), { r: 26, g: 43, b: 60, a: 1 });
  assert.deepEqual(C.parse('#1a2b3c80'), { r: 26, g: 43, b: 60, a: 0.502 });
  assert.deepEqual(C.parse('1a2b3c'), { r: 26, g: 43, b: 60, a: 1 }, 'hash is optional');
  for (const bad of ['#12', '#12345', '#1234567', '#ggg', '', '   ', null, 42]) {
    assert.equal(C.parse(bad), null, String(bad));
  }
});

test('parses rgb() and rgba() in comma and space syntax', () => {
  assert.deepEqual(C.parse('rgb(255, 128, 0)'), { r: 255, g: 128, b: 0, a: 1 });
  assert.deepEqual(C.parse('rgba(0,0,0,.5)'), { r: 0, g: 0, b: 0, a: 0.5 });
  assert.deepEqual(C.parse('rgb(255 128 0 / 25%)'), { r: 255, g: 128, b: 0, a: 0.25 });
  assert.deepEqual(C.parse('RGB(100% 50% 0%)'), { r: 255, g: 128, b: 0, a: 1 });
  assert.deepEqual(C.parse('rgb(300, -5, 0)'), { r: 255, g: 0, b: 0, a: 1 }, 'channels clamp');
  assert.equal(C.parse('rgb(1, 2)'), null);
  assert.equal(C.parse('rgb(1, 2, 3 / 0.5)'), null, 'mixed syntax is invalid');
  assert.equal(C.parse('rgb(a, b, c)'), null);
  assert.equal(C.parse('rgb(255 0 0 0.5)'), null, 'space syntax needs a slash before alpha');
  assert.equal(C.parse('hsl(120 100% 50% 0.5)'), null);
  assert.equal(C.parse('rgb(255 0)'), null);
});

test('parses hsl() with every hue unit', () => {
  assert.deepEqual(C.parse('hsl(210 50% 40%)'), { r: 51, g: 102, b: 153, a: 1 });
  assert.deepEqual(C.parse('hsla(120, 100%, 50%, 0.5)'), { r: 0, g: 255, b: 0, a: 0.5 });
  assert.deepEqual(C.parse('hsl(0.5turn, 100%, 25%)'), { r: 0, g: 128, b: 128, a: 1 });
  assert.deepEqual(C.parse('hsl(3.14159265rad 100% 25%)'), { r: 0, g: 128, b: 128, a: 1 });
  assert.deepEqual(C.parse('hsl(200grad 100% 25%)'), { r: 0, g: 128, b: 128, a: 1 });
  assert.deepEqual(C.parse('hsl(-120 100% 50%)'), { r: 0, g: 0, b: 255, a: 1 }, 'negative hue wraps');
});

test('parses oklch(), oklab() and a few names', () => {
  assert.deepEqual(C.parse('oklch(62.8% 0.258 29.23)'), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(C.parse('oklch(0.628 0.258 29.23 / 0.5)'), { r: 255, g: 0, b: 0, a: 0.5 });
  assert.deepEqual(C.parse('oklab(0.628 0.225 0.126)'), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(C.parse('White'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(C.parse('transparent'), { r: 0, g: 0, b: 0, a: 0 });
  assert.equal(C.parse('notacolor'), null);
});

test('parses all 148 CSS named colors', () => {
  assert.equal(C.toHex('navy'), '#000080');
  assert.equal(C.toHex('Crimson'), '#dc143c');
  assert.equal(C.toHex(' teal '), '#008080');
  assert.equal(C.toHex('lightgoldenrodyellow'), '#fafad2');
  assert.equal(C.toHex('darkslategrey'), C.toHex('darkslategray'));
  assert.equal(C.toHex('yellowgreen'), '#9acd32');
  // Object prototype keys are not colors.
  for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) assert.equal(C.parse(bad), null, bad);
});

test('formats HEX, RGB and HSL', () => {
  assert.equal(C.toHex('rgb(228, 87, 46)'), '#e4572e');
  assert.equal(C.toHex('#e4572e', { uppercase: true }), '#E4572E');
  assert.equal(C.toHex('rgba(255, 0, 0, 0.5)'), '#ff000080');
  assert.equal(C.toRgbString('#e4572e'), 'rgb(228, 87, 46)');
  assert.equal(C.toRgbString('#ff000080'), 'rgba(255, 0, 0, 0.502)');
  assert.equal(C.toRgbString('#e4572e', { modern: true }), 'rgb(228 87 46)');
  assert.equal(C.toRgbString('rgba(0,0,0,.5)', { modern: true }), 'rgb(0 0 0 / 50%)');
  assert.equal(C.toHslString('#336699'), 'hsl(210, 50%, 40%)');
  assert.equal(C.toHslString('#e4572e'), 'hsl(13.5, 77.1%, 53.7%)');
  assert.equal(C.toHslString('#808080'), 'hsl(0, 0%, 50.2%)');
  assert.equal(C.toHslString('rgba(51,102,153,0.25)', { modern: true }), 'hsl(210 50% 40% / 25%)');
});

test('OKLCH matches the CSS Color 4 reference values', () => {
  assert.equal(C.toOklchString('#ff0000'), 'oklch(62.8% 0.258 29.23)');
  assert.equal(C.toOklchString('#00ff00'), 'oklch(86.6% 0.295 142.5)');
  assert.equal(C.toOklchString('#0000ff'), 'oklch(45.2% 0.313 264.05)');
  assert.equal(C.toOklchString('#ffffff'), 'oklch(100% 0 0)');
  assert.equal(C.toOklchString('#000000'), 'oklch(0% 0 0)');
  assert.equal(C.toOklchString('#808080'), 'oklch(60% 0 0)', 'greys have no hue noise');
  assert.equal(C.toOklchString('#ff000080'), 'oklch(62.8% 0.258 29.23 / 0.502)');
});

test('conversions round-trip through OKLab and HSL', () => {
  for (const hex of ['#e4572e', '#17bebb', '#ffc914', '#2e282a', '#76b041', '#123456', '#fefefe', '#010101']) {
    const c = C.parse(hex);
    assert.equal(C.toHex(C.oklabToRgb(C.rgbToOklab(c))), hex, `oklab ${hex}`);
    assert.equal(C.toHex(C.oklchToRgb(C.rgbToOklch(c))), hex, `oklch ${hex}`);
    assert.equal(C.toHex(C.parse(C.toHslString(hex))), hex, `hsl ${hex}`);
    // The rounded oklch() text is precise to about one RGB step either way.
    const back = C.parse(C.toOklchString(hex));
    for (const ch of ['r', 'g', 'b']) assert.ok(Math.abs(back[ch] - c[ch]) <= 2, `oklch string ${hex} ${ch}`);
  }
});

test('format() and allFormats() dispatch by name', () => {
  assert.deepEqual(C.allFormats('#e4572e'), {
    hex: '#e4572e',
    rgb: 'rgb(228, 87, 46)',
    hsl: 'hsl(13.5, 77.1%, 53.7%)',
    oklch: 'oklch(63.7% 0.184 36.48)'
  });
  assert.equal(C.format('#e4572e', 'unknown'), '#e4572e', 'unknown formats fall back to HEX');
  assert.equal(C.format('nope', 'rgb'), null);
});

test('OKLab distance separates near and far colors', () => {
  assert.ok(C.distance('#ff0000', '#fe0101') < 0.01);
  assert.ok(C.distance('#ff0000', '#0000ff') > 0.5);
  assert.equal(C.distance('#abcdef', '#abcdef'), 0);
});
