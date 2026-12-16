'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../extension/lib/palette.js');

const COLORS = ['#e4572e', '#17bebb', 'rgba(0, 0, 0, 0.5)'];

test('CSS custom properties on :root', () => {
  assert.equal(
    P.exportPalette(COLORS, 'css'),
    ':root {\n  --color-1: #e4572e;\n  --color-2: #17bebb;\n  --color-3: #00000080;\n}\n'
  );
});

test('value format, prefix and HEX case are honoured', () => {
  assert.equal(
    P.exportPalette(['#e4572e'], 'css', { prefix: 'brand', valueFormat: 'oklch' }),
    ':root {\n  --brand-1: oklch(63.7% 0.184 36.48);\n}\n'
  );
  assert.equal(P.exportPalette(['#e4572e'], 'scss', { uppercase: true }), '$color-1: #E4572E;\n');
  assert.equal(
    P.exportPalette(['#e4572e'], 'scss', { valueFormat: 'rgb', modern: true }),
    '$color-1: rgb(228 87 46);\n'
  );
});

test('SCSS variables', () => {
  assert.equal(P.exportPalette(COLORS.slice(0, 2), 'scss', { valueFormat: 'hsl' }), '$color-1: hsl(13.5, 77.1%, 53.7%);\n$color-2: hsl(178.9, 78.4%, 41.8%);\n');
});

test('JSON lists every format per color', () => {
  const json = JSON.parse(P.exportPalette(COLORS.slice(0, 1), 'json', { prefix: 'brand' }));
  assert.deepEqual(json, {
    'brand-1': {
      hex: '#e4572e',
      rgb: 'rgb(228, 87, 46)',
      hsl: 'hsl(13.5, 77.1%, 53.7%)',
      oklch: 'oklch(63.7% 0.184 36.48)'
    }
  });
});

test('Tailwind v4 @theme uses --color-* names', () => {
  assert.equal(P.exportPalette(['#e4572e'], 'tailwind'), '@theme {\n  --color-1: #e4572e;\n}\n');
  assert.equal(P.exportPalette(['#e4572e'], 'tailwind', { prefix: 'brand' }), '@theme {\n  --color-brand-1: #e4572e;\n}\n');
});

test('invalid colors are skipped and empty palettes stay valid', () => {
  assert.equal(P.exportPalette(['nope', '#fff'], 'css'), ':root {\n  --color-1: #ffffff;\n}\n');
  assert.equal(P.exportPalette([], 'css'), ':root {\n}\n');
  assert.equal(P.exportPalette([], 'json'), '{}\n');
  assert.equal(P.exportPalette([], 'scss'), '\n');
});

test('download file names and types', () => {
  assert.deepEqual(P.fileInfo('css'), { filename: 'palette.css', mime: 'text/css' });
  assert.deepEqual(P.fileInfo('json'), { filename: 'palette.json', mime: 'application/json' });
  assert.deepEqual(P.fileInfo('tailwind'), { filename: 'palette-tailwind.css', mime: 'text/css' });
  assert.equal(P.fileInfo('nope').filename, 'palette.css');
  assert.deepEqual(P.EXPORT_FORMATS.map((f) => f.id), ['css', 'scss', 'json', 'tailwind']);
});
