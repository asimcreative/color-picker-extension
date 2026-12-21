'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../extension/lib/history.js');
const S = require('../extension/lib/settings.js');

const hexes = (list) => list.map((i) => i.hex);

test('add puts the newest color first and normalises it', () => {
  let list = H.add([], 'rgb(228, 87, 46)', { at: 1, source: 'example.com' });
  list = H.add(list, '#17BEBB', { at: 2 });
  assert.deepEqual(list, [
    { hex: '#17bebb', at: 2, source: '', pinned: false },
    { hex: '#e4572e', at: 1, source: 'example.com', pinned: false }
  ]);
});

test('picking an existing color moves it to the top instead of duplicating', () => {
  let list = H.addMany([], ['#111111', '#222222', '#333333'], { at: 1 });
  assert.deepEqual(hexes(list), ['#111111', '#222222', '#333333']);
  list = H.togglePin(list, '#333333');
  list = H.add(list, '#333', { at: 5 });
  assert.deepEqual(hexes(list), ['#333333', '#111111', '#222222']);
  assert.equal(list[0].pinned, true, 'the pin survives');
  assert.equal(list[0].at, 5);
});

test('history size drops the oldest unpinned colors and keeps pins', () => {
  let list = [];
  for (let i = 0; i < 6; i++) list = H.add(list, '#00000' + i, { max: 4, at: i });
  assert.deepEqual(hexes(list), ['#000005', '#000004', '#000003', '#000002']);
  list = H.togglePin(list, '#000002');
  list = H.add(list, '#000006', { max: 2, at: 7 });
  assert.deepEqual(hexes(list), ['#000006', '#000005', '#000002']);
});

test('remove, togglePin and clearUnpinned', () => {
  let list = H.addMany([], ['#aa0000', '#00aa00', '#0000aa'], { at: 1 });
  list = H.remove(list, '#00AA00');
  assert.deepEqual(hexes(list), ['#aa0000', '#0000aa']);
  list = H.togglePin(list, '#0000aa');
  assert.deepEqual(hexes(H.clearUnpinned(list)), ['#0000aa']);
  assert.equal(H.togglePin(list, '#0000aa')[1].pinned, false, 'toggles back');
});

test('translucent colors keep their alpha', () => {
  const list = H.add([], 'rgba(0, 0, 0, 0.5)');
  assert.equal(list[0].hex, '#00000080');
});

test('sanitize repairs whatever is in storage', () => {
  const list = H.sanitize([
    { hex: '#ABC', at: 3, source: 'a.test', pinned: 'yes' },
    { hex: '#aabbcc', at: 2 },
    { hex: 'bogus' },
    null,
    { hex: '#123456', at: 'x', source: 42, pinned: true }
  ]);
  assert.deepEqual(list, [
    { hex: '#aabbcc', at: 3, source: 'a.test', pinned: false },
    { hex: '#123456', at: 0, source: '', pinned: true }
  ]);
  assert.deepEqual(H.sanitize(undefined), []);
  assert.deepEqual(H.add([], 'not a color'), []);
});

/** chrome.storage.local stand-in that answers asynchronously, like the real one. */
function fakeStorage(t, initial) {
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  let data = structuredClone(initial);
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          await tick();
          return structuredClone({ [key]: data[key] });
        },
        async set(patch) {
          await tick();
          data = { ...data, ...structuredClone(patch) };
        }
      }
    }
  };
  t.after(() => delete globalThis.chrome);
}

test('updates started at the same time are all saved', async (t) => {
  fakeStorage(t, { history: H.addMany([], ['#aa0000', '#00aa00', '#0000aa'], { at: 1 }) });
  await Promise.all([
    H.update((l) => H.remove(l, '#aa0000')),
    H.update((l) => H.remove(l, '#00aa00')),
    H.update((l) => H.togglePin(l, '#0000aa'))
  ]);
  assert.deepEqual(await H.load(), [{ hex: '#0000aa', at: 1, source: '', pinned: true }]);
});

test('a failed update rejects without blocking the next one', async (t) => {
  fakeStorage(t, { history: [] });
  const failed = H.update(() => {
    throw new Error('boom');
  });
  const next = H.update((l) => H.add(l, '#123456', { at: 1 }));
  await assert.rejects(failed, /boom/);
  assert.deepEqual(hexes(await next), ['#123456']);
});

test('settings normalise to safe values', () => {
  assert.deepEqual(S.normalize(undefined), { ...S.DEFAULTS });
  const s = S.normalize({
    copyFormat: 'oklch',
    uppercaseHex: true,
    autoCopy: 'no',
    historySize: 9999,
    exportPrefix: '  Brand Colors!! ',
    exportValueFormat: 'cmyk',
    pageColorCount: 1
  });
  assert.equal(s.copyFormat, 'oklch');
  assert.equal(s.uppercaseHex, true);
  assert.equal(s.autoCopy, true);
  assert.equal(s.historySize, 200);
  assert.equal(s.exportPrefix, 'brand-colors');
  assert.equal(s.exportValueFormat, 'hex');
  assert.equal(s.pageColorCount, 3);
  assert.equal(S.normalize({ copyFormat: 'cmyk' }).copyFormat, 'hex');
  assert.equal(S.normalize({ historySize: 'abc' }).historySize, 50);
  assert.equal(S.slugPrefix('9 tones'), 'c-9-tones', 'CSS identifiers cannot start with a digit');
  assert.equal(S.slugPrefix('***'), 'color');
  assert.deepEqual(S.formatOptions(s), { uppercase: true, modern: false });
});
