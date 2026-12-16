'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../extension/lib/color.js');

const levels = (result) => Object.fromEntries(result.levels.map((l) => [l.id, l.pass]));

test('extremes: black on white is 21:1, a color on itself is 1:1', () => {
  assert.equal(C.contrastRatio('#000', '#fff'), 21);
  assert.equal(C.contrastRatio('#fff', '#000'), 21, 'order does not matter');
  assert.equal(C.contrastRatio('#e4572e', '#e4572e'), 1);
  assert.equal(C.checkContrast('#000', '#fff').display, '21.00');
});

test('#767676 on white passes AA, #777777 does not', () => {
  const pass = C.checkContrast('#767676', '#ffffff');
  assert.equal(pass.display, '4.54');
  assert.deepEqual(levels(pass), { 'aa-normal': true, 'aa-large': true, 'aaa-normal': false, 'aaa-large': true, ui: true });

  const fail = C.checkContrast('#777777', '#ffffff');
  assert.equal(fail.display, '4.47');
  assert.deepEqual(levels(fail), { 'aa-normal': false, 'aa-large': true, 'aaa-normal': false, 'aaa-large': false, ui: true });
});

test('AAA normal text needs 7:1', () => {
  const r = C.checkContrast('#595959', '#ffffff');
  assert.equal(r.display, '7.00');
  assert.equal(levels(r)['aaa-normal'], true);
  assert.equal(levels(C.checkContrast('#5a5a5a', '#ffffff'))['aaa-normal'], false);
});

test('the displayed ratio is truncated so it never overstates a pass', () => {
  // A ratio just under 4.5 must not display as 4.50.
  const ratio = C.contrastRatio('#777777', '#ffffff');
  assert.ok(ratio < 4.5);
  for (let v = 0x70; v <= 0x80; v++) {
    const hex = '#' + v.toString(16).repeat(3);
    const r = C.checkContrast(hex, '#ffffff');
    assert.equal(Number(r.display) >= 4.5, levels(r)['aa-normal'], hex);
  }
});

test('translucent text is painted over the background first', () => {
  // 50% black on white looks like #808080.
  assert.equal(C.contrastRatio('rgba(0, 0, 0, 0.5)', '#ffffff'), C.contrastRatio('#808080', '#ffffff'));
  // A translucent background is painted over white.
  assert.equal(C.contrastRatio('#000000', 'rgba(0, 0, 0, 0.5)'), C.contrastRatio('#000000', '#808080'));
  assert.deepEqual(C.composite('rgba(255, 0, 0, 0.5)', '#0000ff'), { r: 128, g: 0, b: 128, a: 1 });
});

test('invalid input returns null and readableOn picks black or white', () => {
  assert.equal(C.contrastRatio('nope', '#fff'), null);
  assert.equal(C.checkContrast('#fff', 'nope'), null);
  assert.equal(C.readableOn('#ffc914'), '#000000');
  assert.equal(C.readableOn('#2e282a'), '#ffffff');
});

test('WCAG level list covers AA, AAA and non-text contrast', () => {
  assert.deepEqual(
    C.WCAG_LEVELS.map((l) => [l.id, l.min]),
    [['aa-normal', 4.5], ['aa-large', 3], ['aaa-normal', 7], ['aaa-large', 4.5], ['ui', 3]]
  );
});
