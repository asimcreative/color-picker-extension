'use strict';

// End-to-end smoke test: loads the unpacked extension in Chromium, serves the
// demo page (index.html) as the page under test and drives the popup, the
// service worker, the in-page picker and the options page.
// Usage: npm run smoke   (SMOKE_SCREENSHOTS=<dir> saves screenshots, HEADED=1 shows the browser)
//
// Playwright cannot click the toolbar button or the real EyeDropper, so:
// - a temporary copy of the extension gets a host permission for
//   http://127.0.0.1/* in place of the activeTab grant a click gives (the
//   shipped manifest is not changed), and
// - window.EyeDropper is replaced in the popup with a stub that returns
//   preset colors.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const ColorKit = require('../extension/lib/color.js');

const root = path.resolve(__dirname, '..');
const shotDir = process.env.SMOKE_SCREENSHOTS || '';
const PALETTE = ['#e4572e', '#17bebb', '#ffc914', '#3d2c8d', '#76b041'];
const PAGE_BG = '#fbfaf7';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };
const SERVED = ['index.html', 'demo', 'assets', path.join('extension', 'lib'), path.join('extension', 'icons')].map((p) => path.join(root, p));

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(root, '.' + rel);
    const allowed = SERVED.some((p) => file === p || file.startsWith(p + path.sep));
    if (!allowed || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function prepareExtension() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-ext-'));
  fs.cpSync(path.join(root, 'extension'), dir, { recursive: true });
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*'];
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return dir;
}

/** Playwright's own Chromium if installed, else any Playwright-managed build on this machine. */
function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try {
    if (fs.existsSync(chromium.executablePath())) return undefined;
  } catch (e) {
    /* fall through */
  }
  const cache =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    (process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || '', 'ms-playwright')
      : path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright'));
  if (!fs.existsSync(cache)) return undefined;
  const builds = fs
    .readdirSync(cache)
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const build of builds) {
    const hit = [
      path.join(cache, build, 'chrome-win64', 'chrome.exe'),
      path.join(cache, build, 'chrome-win', 'chrome.exe'),
      path.join(cache, build, 'chrome-linux', 'chrome'),
      path.join(cache, build, 'chrome-linux64', 'chrome'),
      path.join(cache, build, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium')
    ].find((p) => fs.existsSync(p));
    if (hit) return hit;
  }
  return undefined;
}

const t0 = Date.now();
function step(msg) {
  console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`);
}

async function shot(page, name, fullPage = true) {
  if (!shotDir) return;
  fs.mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: path.join(shotDir, `${name}.png`), fullPage });
}

/** Replaces the EyeDropper with a stub that hands out the given colors, then cancels. */
async function stubEyeDropper(page, colors) {
  await page.evaluate((list) => {
    window.__picks = list.slice();
    window.EyeDropper = class {
      open() {
        const next = window.__picks.shift();
        return next ? Promise.resolve({ sRGBHex: next }) : Promise.reject(new DOMException('The user canceled the selection.', 'AbortError'));
      }
    };
  }, colors);
}

const historyHexes = (popup) => popup.$$eval('#history .row', (rows) => rows.map((r) => r.dataset.hex));
const readClipboard = (page) => page.evaluate(() => navigator.clipboard.readText());

async function main() {
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const extDir = prepareExtension();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-profile-'));
  const executablePath = findChromium();

  const context = await chromium.launchPersistentContext(profile, {
    headless: !process.env.HEADED,
    executablePath,
    colorScheme: 'light',
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`]
  });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    step(`browser: Chromium ${context.browser() ? context.browser().version() : ''} (${executablePath || 'playwright default'})`);
    step(`extension id: ${extensionId}`);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    // Shortcuts that clash with browser shortcuts are silently dropped, so check they stuck.
    const commands = await worker.evaluate(() => chrome.commands.getAll());
    const byName = Object.fromEntries(commands.map((c) => [c.name, c.shortcut]));
    assert.equal(byName._execute_action, 'Alt+Shift+E');
    assert.equal(byName['pick-on-page'], 'Alt+Shift+G');
    step(`shortcuts: ${commands.map((c) => `${c.name}=${c.shortcut}`).join(', ')}`);

    // The demo page is the page under test.
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.goto(base);
    assert.equal(await page.textContent('#ratio'), ColorKit.checkContrast('#3d2c8d', '#ffffff').display + ':1', 'demo contrast checker runs');
    assert.equal(await page.textContent('#convert-out li:nth-child(4) code'), 'oklch(63.7% 0.184 36.48)', 'demo converter runs');
    await page.fill('#convert-text', 'hsl(210 50% 40%)');
    assert.equal(await page.textContent('#convert-out li:nth-child(1) code'), '#336699');
    await page.fill('#convert-text', '#e4572e');
    const tabId = await worker.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((t) => t.url === url);
      return tab ? tab.id : null;
    }, base);
    assert.ok(Number.isInteger(tabId), 'fixture tab id');
    step(`demo page tab id: ${tabId}`);

    // Options: show more page colors.
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options/options.html`);
    await options.waitForSelector('body[data-ready="true"]');
    assert.equal(await options.inputValue('#copyFormat'), 'hex');
    assert.equal(await options.inputValue('#historySize'), '50');
    assert.equal(await options.textContent('kbd[data-command="pick-on-page"]'), 'Alt+Shift+G');
    assert.equal(await options.getAttribute('.foot .credit a', 'href'), 'https://www.asimsaleem.dev');
    await options.fill('#pageColorCount', '16');
    await options.locator('#pageColorCount').dispatchEvent('change');
    await options.waitForFunction(async () => (await chrome.storage.local.get('settings')).settings?.pageColorCount === 16);
    step('options: page color count saved');

    // Popup: pick colors with the stubbed EyeDropper.
    const popup = await context.newPage();
    const popupErrors = [];
    popup.on('pageerror', (err) => popupErrors.push(err.message));
    popup.on('console', (msg) => {
      if (msg.type() === 'error') popupErrors.push(msg.text());
    });
    await popup.setViewportSize({ width: 400, height: 760 });
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html?tabId=${tabId}`);
    await popup.waitForSelector('body[data-ready="true"]');
    assert.equal(await popup.evaluate(() => document.activeElement.id), 'pick', 'Pick button has focus');
    assert.equal(await popup.isVisible('#history-empty'), true);
    assert.equal(await popup.getAttribute('.foot .credit a', 'href'), 'https://www.asimsaleem.dev');
    await shot(popup, 'popup-empty');

    await stubEyeDropper(popup, ['#e4572e', '#3d2c8d', '#E4572E']);
    await popup.bringToFront();
    await popup.keyboard.press('Enter');
    await popup.waitForSelector('#history .row');
    await popup.waitForSelector('#status.ok');
    assert.equal(await popup.textContent('#status'), 'Copied #e4572e');
    assert.equal(await readClipboard(popup), '#e4572e');
    const formats = await popup.$$eval('#formats .format', (rows) => rows.map((r) => r.querySelector('.value').textContent));
    assert.deepEqual(formats, ['#e4572e', 'rgb(228, 87, 46)', 'hsl(13.5, 77.1%, 53.7%)', 'oklch(63.7% 0.184 36.48)']);
    const source = await popup.textContent('#history .row .source');
    assert.equal(source, '127.0.0.1');
    step(`picked: ${formats.join(' | ')}`);

    await popup.click('#pick');
    await popup.waitForFunction(() => document.querySelectorAll('#history .row').length === 2);
    await popup.click('#pick');
    await popup.waitForFunction(() => document.querySelector('#history .row').dataset.hex === '#e4572e');
    assert.deepEqual(await historyHexes(popup), ['#e4572e', '#3d2c8d'], 'repeat pick moves to the top, no duplicate');
    await popup.click('#pick');
    await popup.waitForFunction(() => document.getElementById('status').textContent === 'Pick cancelled.');
    step('history dedupe and cancel ok');

    // Copy another format from the color card.
    await popup.click('#formats .format[data-format="oklch"]');
    await popup.waitForFunction(() => document.getElementById('status').textContent.startsWith('Copied oklch'));
    assert.equal(await readClipboard(popup), 'oklch(63.7% 0.184 36.48)');
    await shot(popup, 'popup-history');

    // Contrast: send colors from history, swap.
    await popup.click('#history .row[data-hex="#3d2c8d"] [data-action="fg"]');
    assert.equal(await popup.getAttribute('#tab-contrast', 'aria-selected'), 'true');
    await popup.fill('#bg-text', '#ffffff');
    const expected = ColorKit.checkContrast('#3d2c8d', '#ffffff');
    await popup.waitForFunction((text) => document.getElementById('ratio').textContent === text, `${expected.display}:1`);
    const pills = await popup.$$eval('#levels li', (lis) => lis.map((li) => `${li.dataset.level}=${li.querySelector('.pill').textContent}`));
    assert.deepEqual(pills, expected.levels.map((l) => `${l.id}=${l.pass ? 'Pass' : 'Fail'}`));
    step(`contrast #3d2c8d on white: ${expected.display}:1 (${pills.join(', ')})`);
    await shot(popup, 'popup-contrast');
    await popup.click('#swap');
    assert.equal(await popup.inputValue('#fg-text'), '#ffffff');
    assert.equal(await popup.inputValue('#bg-text'), '#3d2c8d');
    assert.equal(await popup.textContent('#ratio'), `${expected.display}:1`);
    await popup.fill('#fg-text', '#777777');
    await popup.fill('#bg-text', 'white');
    await popup.waitForFunction(() => document.getElementById('ratio').textContent === '4.47:1');
    assert.equal(await popup.textContent('#levels li[data-level="aa-normal"] .pill'), 'Fail');

    // Keyboard navigation between tabs.
    await popup.focus('#tab-contrast');
    await popup.keyboard.press('ArrowRight');
    assert.equal(await popup.getAttribute('#tab-page', 'aria-selected'), 'true');

    // Page colors: the tab scans on first open.
    await popup.waitForSelector('#page-colors .page-color', { timeout: 20000 }).catch(async (e) => {
      throw new Error('page scan failed: ' + (await popup.textContent('#page-note')));
    });
    const pageColors = await popup.$$eval('#page-colors .page-color', (els) => els.map((e) => e.dataset.hex));
    step(`page colors: ${pageColors.join(' ')}`);
    assert.equal(pageColors[0], PAGE_BG, 'page background is the most used color');
    for (const hex of PALETTE) assert.ok(pageColors.includes(hex), `page colors include ${hex}`);
    assert.ok(pageColors.length <= 16);
    assert.match(await popup.textContent('#page-note'), /^\d+ of \d+ colors from \d+ elements\.$/);
    await shot(popup, 'popup-page-colors');
    await popup.click(`#page-colors .page-color[data-hex="${PALETTE[1]}"] .copy-page-color`);
    await popup.waitForFunction((hex) => document.getElementById('status').textContent === `Copied ${hex}`, PALETTE[1]);
    await popup.click('#add-all');
    await popup.waitForFunction((n) => document.querySelectorAll('#history .row').length === n, new Set([...pageColors, '#e4572e', '#3d2c8d']).size);
    step('page colors added to history');

    // Export: pin two colors and export only those.
    await popup.click('#tab-history');
    await popup.click(`#history .row[data-hex="${PALETTE[0]}"] [data-action="pin"]`);
    await popup.click(`#history .row[data-hex="${PALETTE[3]}"] [data-action="pin"]`);
    await popup.waitForFunction(() => document.querySelectorAll('#history [data-action="pin"][aria-pressed="true"]').length === 2);
    // Export follows history order (newest first).
    const pinned = await popup.$$eval('#history .row', (rows) =>
      rows.filter((r) => r.querySelector('[data-action="pin"]').getAttribute('aria-pressed') === 'true').map((r) => r.dataset.hex)
    );
    assert.deepEqual([...pinned].sort(), [PALETTE[0], PALETTE[3]].sort());
    await popup.click('#tab-export');
    await popup.check('#export-pinned');
    const css = await popup.inputValue('#export-output');
    assert.equal(css, `:root {\n  --color-1: ${pinned[0]};\n  --color-2: ${pinned[1]};\n}\n`);
    await popup.selectOption('#export-values', 'oklch');
    await popup.selectOption('#export-format', 'tailwind');
    assert.equal(
      await popup.inputValue('#export-output'),
      `@theme {\n  --color-1: ${ColorKit.toOklchString(pinned[0])};\n  --color-2: ${ColorKit.toOklchString(pinned[1])};\n}\n`
    );
    await popup.selectOption('#export-format', 'json');
    const [download] = await Promise.all([popup.waitForEvent('download'), popup.click('#export-download')]);
    assert.equal(download.suggestedFilename(), 'palette.json');
    const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    assert.deepEqual(Object.keys(exported), ['color-1', 'color-2']);
    assert.equal(exported['color-2'].hex, pinned[1]);
    await popup.click('#export-copy');
    await popup.waitForFunction(() => document.getElementById('status').textContent === 'Palette copied');
    assert.equal(JSON.parse(await readClipboard(popup))['color-1'].rgb, ColorKit.toRgbString(pinned[0]));
    await popup.selectOption('#export-format', 'css');
    await shot(popup, 'popup-export');
    step('export: CSS, Tailwind, JSON download and copy ok');

    // Clear keeps pinned colors.
    await popup.click('#tab-history');
    await popup.click('#clear-history');
    await popup.waitForFunction(() => document.querySelectorAll('#history .row').length === 2);
    assert.deepEqual((await historyHexes(popup)).sort(), [PALETTE[0], PALETTE[3]].sort());

    // Options: default copy format OKLCH, uppercase HEX.
    await options.bringToFront();
    await options.selectOption('#copyFormat', 'oklch');
    await options.check('#uppercaseHex');
    await options.waitForFunction(async () => {
      const { settings } = await chrome.storage.local.get('settings');
      return settings && settings.copyFormat === 'oklch' && settings.uppercaseHex === true;
    });
    await options.reload();
    await options.waitForSelector('body[data-ready="true"]');
    assert.equal(await options.inputValue('#copyFormat'), 'oklch');
    assert.equal(await options.isChecked('#uppercaseHex'), true);
    assert.match(await options.textContent('#format-preview'), /^oklch\(63\.7% 0\.184 36\.48\)/);
    await shot(options, 'options');
    step('options persisted');

    await popup.bringToFront();
    await popup.waitForFunction(() => document.querySelector('#formats .format[data-format="hex"] .value').textContent === document.querySelector('#formats .format[data-format="hex"] .value').textContent.toUpperCase());
    await popup.click(`#history .row[data-hex="${PALETTE[3]}"] [data-action="copy"]`);
    await popup.waitForFunction(() => document.getElementById('status').textContent.startsWith('Copied oklch'));
    assert.equal(await readClipboard(popup), ColorKit.toOklchString(PALETTE[3]));
    step('copy uses the default format from options');

    // In-page picker (keyboard shortcut path) and the message the page sends.
    await page.bringToFront();
    await worker.evaluate((id) => self.startPagePicker(id), tabId);
    await page.waitForSelector('#cp-pick-chip-host');
    assert.equal((await page.textContent('#cp-pick-chip-host .pick')).trim(), 'Pick a color');
    await shot(page, 'page-chip', false);
    await worker.evaluate((id) => self.startPagePicker(id), tabId); // a second injection reuses the chip
    assert.equal(await page.locator('#cp-pick-chip-host').count(), 1);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#cp-pick-chip-host', { state: 'detached' });
    const response = await worker.evaluate(() => self.handlePicked({ value: 'rgb(23, 190, 187)', source: 'example.com' }));
    assert.deepEqual(response, { ok: true, hex: '#17bebb', text: ColorKit.toOklchString('#17bebb'), autoCopy: true });
    await popup.waitForFunction(() => document.querySelector('#history .row').dataset.hex === '#17bebb');
    step('page picker chip and save message ok');

    // Browsers without EyeDropper get a clear message.
    const bare = await context.newPage();
    await bare.goto(`chrome-extension://${extensionId}/popup/popup.html?tabId=${tabId}`);
    await bare.waitForSelector('body[data-ready="true"]');
    await bare.evaluate(() => {
      delete window.EyeDropper;
    });
    await bare.click('#pick');
    await bare.waitForSelector('#status.error');
    assert.match(await bare.textContent('#status'), /no EyeDropper support/);
    await bare.close();

    // Pages extensions may not read show a friendly message.
    const blocked = await context.newPage();
    await blocked.goto('chrome://version/');
    const blockedId = await worker.evaluate(async () => {
      const tabs = await chrome.tabs.query({});
      // Without the "tabs" permission chrome:// URLs are hidden, so the
      // blocked tab is the one whose URL the extension cannot see.
      const t = tabs.find((x) => !x.url);
      return t ? t.id : null;
    });
    assert.ok(Number.isInteger(blockedId), 'chrome:// tab id');
    const errPage = await context.newPage();
    await errPage.goto(`chrome-extension://${extensionId}/popup/popup.html?tabId=${blockedId}`);
    await errPage.waitForSelector('body[data-ready="true"]');
    await errPage.click('#tab-page');
    await errPage.waitForFunction(() => /does not let extensions read this page/.test(document.getElementById('page-note').textContent), null, { timeout: 15000 });
    step(`restricted page: "${await errPage.textContent('#page-note')}"`);

    // Screenshots: dark popup and the demo page at phone width.
    if (shotDir) {
      await popup.emulateMedia({ colorScheme: 'dark' });
      await popup.click('#tab-contrast');
      await shot(popup, 'popup-dark');
      await page.setViewportSize({ width: 360, height: 800 });
      await shot(page, 'demo-360');
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.setViewportSize({ width: 1280, height: 900 });
      await shot(page, 'demo-dark');
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, 'demo page has no horizontal scroll');

    assert.deepEqual(pageErrors, [], 'no errors on the demo page');
    assert.deepEqual(popupErrors, [], 'no errors in the popup');
    console.log('smoke test passed');
  } finally {
    // Chromium on Windows can take a long time to shut down gracefully;
    // don't let that hold the result hostage.
    await Promise.race([context.close(), new Promise((resolve) => setTimeout(resolve, 5000))]);
    server.close();
    for (const dir of [extDir, profile]) {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
      } catch (e) {
        // A lingering browser process may still hold the profile; it is a temp dir.
      }
    }
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
