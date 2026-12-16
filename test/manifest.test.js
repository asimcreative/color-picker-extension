'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const extDir = path.join(root, 'extension');
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
const pkg = require('../package.json');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const read = (rel) => fs.readFileSync(path.join(extDir, rel), 'utf8');

test('manifest is MV3 with only activeTab, scripting and storage', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined, 'nothing runs on pages until you ask');
  assert.equal(manifest.web_accessible_resources, undefined);
  assert.equal(manifest.background.service_worker, 'background.js');
});

test('manifest metadata matches package.json and the changelog', () => {
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.author, 'Muhammad Asim Saleem');
  assert.equal(manifest.homepage_url, 'https://github.com/asimcreative/color-picker-extension');
  assert.ok(manifest.name.length <= 75, 'Web Store name limit');
  assert.ok(manifest.description.length <= 132, 'Web Store description limit');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.ok(changelog.includes(`## ${pkg.version} - `), 'changelog has an entry for this version');
});

test('shortcuts: open the popup and pick on the page', () => {
  assert.deepEqual(Object.keys(manifest.commands).sort(), ['_execute_action', 'pick-on-page']);
  for (const command of Object.values(manifest.commands)) {
    assert.match(command.suggested_key.default, /^Alt\+Shift\+[A-Z]$/);
    assert.ok(command.description);
  }
});

test('every file the manifest and pages reference exists', () => {
  const files = [
    manifest.action.default_popup,
    manifest.options_ui.page,
    manifest.background.service_worker,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon)
  ];
  for (const file of files) assert.ok(fs.existsSync(path.join(extDir, file)), `missing ${file}`);

  for (const page of ['popup/popup.html', 'options/options.html']) {
    const html = read(page);
    const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]);
    assert.ok(refs.length >= 4, page);
    for (const ref of refs) assert.ok(fs.existsSync(path.join(extDir, path.dirname(page), ref)), `${page}: missing ${ref}`);
  }

  const imported = [...read('background.js').matchAll(/importScripts\(([^)]+)\)/g)].flatMap((m) => m[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1)));
  assert.deepEqual(imported, ['lib/color.js', 'lib/settings.js', 'lib/history.js']);
  for (const f of imported) assert.ok(fs.existsSync(path.join(extDir, f)), `missing ${f}`);

  for (const js of ['background.js', 'popup/popup.js']) {
    for (const m of read(js).matchAll(/files:\s*\[([^\]]+)\]/g)) {
      const name = m[1].trim().replace(/^'|'$/g, '');
      const file = name === 'CHIP_FILE' ? 'content/picker-chip.js' : name;
      assert.ok(fs.existsSync(path.join(extDir, file)), `${js}: missing injected ${file}`);
    }
  }
});

test('popup and options credit the developer', () => {
  for (const page of ['popup/popup.html', 'options/options.html']) {
    assert.match(read(page), /Developed by <a href="https:\/\/www\.asimsaleem\.dev"[^>]*>Asim Saleem<\/a>/, page);
  }
});

test('extension code makes no network requests, loads no remote code and never uses innerHTML', () => {
  const code = walk(extDir).filter((f) => /\.(js|html|css)$/.test(f));
  assert.ok(code.length >= 12);
  for (const file of code) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(extDir, file);
    assert.doesNotMatch(src, /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/, `${rel}: network call`);
    assert.doesNotMatch(src, /\beval\s*\(|new Function\s*\(/, `${rel}: dynamic code`);
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, `${rel}: HTML injection`);
    assert.doesNotMatch(src, /<script[^>]+src="https?:/i, `${rel}: remote script`);
    assert.doesNotMatch(src, /@import\s+url\(\s*['"]?https?:/i, `${rel}: remote stylesheet`);
  }
});

test('the injected page scanner is self-contained', () => {
  const { cpExtractPageColors } = require('../extension/lib/extract.js');
  // Rebuilding it from source text, as executeScript does, must still work.
  const rebuilt = new Function(`return (${cpExtractPageColors.toString()})`)();
  assert.equal(typeof rebuilt, 'function');
  assert.equal(rebuilt.length, 1);
});
