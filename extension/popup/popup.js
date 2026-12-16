'use strict';

/* global ColorKit, PickerSettings, PickerHistory, PaletteExport, PageColors */

const $ = (sel) => document.querySelector(sel);

const state = {
  tabId: null,
  tabHost: '',
  settings: PickerSettings.normalize(),
  history: [],
  selected: null,
  fg: null,
  bg: null,
  pageColors: []
};

// The smoke test (and "open in a tab") passes ?tabId=N; the real popup asks for the active tab.
const params = new URLSearchParams(location.search);
if (params.has('tabId')) document.body.classList.add('in-tab');

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children) node.append(child);
  return node;
}

/** A swatch that shows translucent colors over a checkerboard. */
function swatch(hex, cls = 'swatch') {
  const fill = el('span');
  fill.style.background = hex;
  return el('span', { class: cls, 'aria-hidden': 'true' }, [fill]);
}

let statusTimer;
function setStatus(text, kind = '') {
  const status = $('#status');
  status.textContent = text;
  status.className = 'status' + (kind ? ' ' + kind : '');
  clearTimeout(statusTimer);
  if (kind === 'ok') statusTimer = setTimeout(() => setStatus(''), 2600);
}

const fmtOpts = () => PickerSettings.formatOptions(state.settings);
const formatAs = (hex, fmt) => ColorKit.format(hex, fmt || state.settings.copyFormat, fmtOpts());

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    // Fallback for when the async clipboard is refused (for example, no focus).
    const area = el('textarea', { class: 'sr-only' });
    area.value = text;
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw e;
  }
}

async function copy(text) {
  try {
    await copyText(text);
    setStatus(`Copied ${text}`, 'ok');
    return true;
  } catch (e) {
    setStatus('Could not copy to the clipboard.', 'error');
    return false;
  }
}

// ------------------------------------------------------------------ current

function renderCurrent() {
  const box = $('#current');
  if (!state.selected) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  $('#current-swatch').style.background = state.selected;
  const list = $('#formats');
  list.replaceChildren(
    ...ColorKit.FORMATS.map((fmt) => {
      const value = formatAs(state.selected, fmt);
      return el('li', {}, [
        el(
          'button',
          {
            class: 'format',
            type: 'button',
            'data-format': fmt,
            'aria-current': fmt === state.settings.copyFormat ? 'true' : 'false',
            title: `Copy ${ColorKit.FORMAT_LABELS[fmt]}`,
            onclick: () => copy(value)
          },
          [el('span', { class: 'label', text: ColorKit.FORMAT_LABELS[fmt] }), el('span', { class: 'value', text: value })]
        )
      ]);
    })
  );
}

function select(hex) {
  state.selected = hex;
  renderCurrent();
  renderHistory();
}

// ------------------------------------------------------------------ history

function renderHistory() {
  const list = $('#history');
  const items = state.history;
  $('#history-count').textContent = items.length ? String(items.length) : '';
  $('#history-empty').hidden = items.length > 0;
  $('#clear-history').disabled = !items.some((i) => !i.pinned);
  list.replaceChildren(
    ...items.map((item) => {
      const hex = formatAs(item.hex, 'hex');
      const actions = el('div', { class: 'row-actions' }, [
        el('button', {
          class: 'mini',
          type: 'button',
          text: 'Copy',
          'data-action': 'copy',
          title: `Copy as ${ColorKit.FORMAT_LABELS[state.settings.copyFormat]}`,
          'aria-label': `Copy ${hex} as ${ColorKit.FORMAT_LABELS[state.settings.copyFormat]}`,
          onclick: () => copy(formatAs(item.hex))
        }),
        ...rowExtras(item, hex),
        el('button', {
          class: 'mini',
          type: 'button',
          text: item.pinned ? '★' : '☆',
          'data-action': 'pin',
          'aria-pressed': item.pinned ? 'true' : 'false',
          title: item.pinned ? 'Unpin (pinned colors survive Clear)' : 'Pin (pinned colors survive Clear)',
          'aria-label': `Pin ${hex}`,
          onclick: () => PickerHistory.update((l) => PickerHistory.togglePin(l, item.hex))
        }),
        el('button', {
          class: 'mini',
          type: 'button',
          text: '×',
          'data-action': 'delete',
          title: 'Remove from history',
          'aria-label': `Remove ${hex}`,
          onclick: () => PickerHistory.update((l) => PickerHistory.remove(l, item.hex))
        })
      ]);
      return el('li', { class: 'row' + (item.hex === state.selected ? ' selected' : ''), 'data-hex': item.hex }, [
        el('button', { class: 'pick-row', type: 'button', 'aria-label': `Show formats for ${hex}`, onclick: () => select(item.hex) }, [
          swatch(item.hex),
          el('span', { class: 'meta' }, [el('span', { class: 'hex', text: hex }), el('span', { class: 'source', text: item.source || '' })])
        ]),
        actions
      ]);
    })
  );
}

/** "Fg" and "Bg" send a history color to the contrast checker. */
function rowExtras(item, hex) {
  return [
    el('button', {
      class: 'mini',
      type: 'button',
      text: 'Fg',
      'data-action': 'fg',
      title: 'Use as text color in the contrast check',
      'aria-label': `Use ${hex} as text color`,
      onclick: () => setContrastColor('fg', item.hex, true)
    }),
    el('button', {
      class: 'mini',
      type: 'button',
      text: 'Bg',
      'data-action': 'bg',
      title: 'Use as background in the contrast check',
      'aria-label': `Use ${hex} as background color`,
      onclick: () => setContrastColor('bg', item.hex, true)
    })
  ];
}

// ----------------------------------------------------------------- contrast

function setContrastColor(which, value, show) {
  state[which] = value;
  const text = $(`#${which}-text`);
  if (document.activeElement !== text) text.value = formatAs(value, 'hex');
  renderContrast();
  if (show) showTab('contrast');
}

function renderContrast() {
  const fg = ColorKit.parse(state.fg);
  const bg = ColorKit.parse(state.bg);
  $('#fg-text').setAttribute('aria-invalid', fg ? 'false' : 'true');
  $('#bg-text').setAttribute('aria-invalid', bg ? 'false' : 'true');
  if (fg) $('#fg-picker').value = ColorKit.toHex({ ...fg, a: 1 });
  if (bg) $('#bg-picker').value = ColorKit.toHex({ ...bg, a: 1 });
  const result = fg && bg ? ColorKit.checkContrast(fg, bg) : null;
  const sample = $('#sample');
  if (!result) {
    $('#ratio').textContent = '-';
    $('#levels').replaceChildren();
    return;
  }
  sample.style.color = ColorKit.toRgbString(fg);
  sample.style.background = ColorKit.toRgbString(bg);
  $('#ratio').textContent = `${result.display}:1`;
  $('#levels').replaceChildren(
    ...result.levels.map((lv) =>
      el('li', { 'data-level': lv.id }, [
        el('span', {}, [document.createTextNode(lv.label), el('span', { class: 'min', text: `${lv.min}:1` })]),
        el('span', { class: 'pill ' + (lv.pass ? 'pass' : 'fail'), text: lv.pass ? 'Pass' : 'Fail' })
      ])
    )
  );
}

function initContrast() {
  const [first, second] = state.history;
  state.fg = state.fg || (first ? first.hex : '#1f2937');
  state.bg = state.bg || (second ? second.hex : '#ffffff');
  for (const which of ['fg', 'bg']) {
    const text = $(`#${which}-text`);
    text.value = formatAs(state[which], 'hex');
    text.addEventListener('input', () => {
      state[which] = text.value;
      renderContrast();
    });
    text.addEventListener('blur', () => {
      if (ColorKit.parse(state[which])) text.value = formatAs(state[which], 'hex');
    });
    $(`#${which}-picker`).addEventListener('input', (e) => setContrastColor(which, e.target.value));
  }
  $('#swap').addEventListener('click', () => {
    const { fg, bg } = state;
    setContrastColor('fg', bg);
    setContrastColor('bg', fg);
  });
  renderContrast();
}

// -------------------------------------------------------------- page colors

const RESTRICTED = 'Chrome does not let extensions read this page (browser pages, the Web Store and the PDF viewer are off limits).';

function useLabel(use) {
  return { background: 'background', text: 'text', border: 'border', svg: 'SVG' }[use] || use;
}

function renderPageColors() {
  const list = $('#page-colors');
  list.replaceChildren(
    ...state.pageColors.map((c) => {
      const hex = formatAs(c.hex, 'hex');
      const pct = c.share * 100;
      const share = pct >= 10 ? Math.round(pct) + '%' : pct >= 0.1 ? pct.toFixed(1) + '%' : '<0.1%';
      return el('li', { class: 'page-color', 'data-hex': c.hex }, [
        el('button', { class: 'copy-page-color', type: 'button', title: 'Copy', 'aria-label': `Copy ${hex}`, onclick: () => copy(formatAs(c.hex)) }, [
          swatch(c.hex),
          el('span', { class: 'info' }, [el('span', { class: 'hex', text: hex }), el('span', { class: 'share', text: `${share} · ${useLabel(c.use)}` })])
        ]),
        el('button', {
          class: 'mini',
          type: 'button',
          text: '+',
          title: 'Add to history',
          'aria-label': `Add ${hex} to history`,
          onclick: () => addToHistory([c.hex])
        })
      ]);
    })
  );
  $('#add-all').hidden = state.pageColors.length === 0;
}

async function addToHistory(colors) {
  const max = state.settings.historySize;
  state.history = await PickerHistory.update((list) => PickerHistory.addMany(list, colors, { max, source: state.tabHost }));
  renderHistory();
  setStatus(colors.length === 1 ? `Added ${formatAs(colors[0], 'hex')} to history` : `Added ${colors.length} colors to history`, 'ok');
}

async function scanPage() {
  const button = $('#scan');
  const note = $('#page-note');
  if (state.tabId == null) {
    note.textContent = 'No tab to scan.';
    return;
  }
  button.disabled = true;
  note.textContent = 'Scanning…';
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: state.tabId },
      func: PageColors.cpExtractPageColors,
      args: [{ limit: state.settings.pageColorCount }]
    });
    const result = injection && injection.result;
    if (!result) throw new Error('No result');
    state.pageColors = result.colors;
    renderPageColors();
    note.textContent = `${result.colors.length} of ${result.distinct} colors from ${result.scanned} elements${result.truncated ? ' (large page, first part only)' : ''}.`;
  } catch (err) {
    state.pageColors = [];
    renderPageColors();
    note.textContent = /cannot (access|be scripted)|Cannot access|chrome:\/\/|extensions gallery|No tab/i.test(String(err && err.message))
      ? RESTRICTED
      : 'Could not scan this page: ' + (err && err.message ? err.message : String(err));
  } finally {
    button.disabled = false;
  }
}

// ------------------------------------------------------------------- export

function exportColors() {
  const pinnedOnly = $('#export-pinned').checked;
  return state.history.filter((i) => !pinnedOnly || i.pinned).map((i) => i.hex);
}

function exportText() {
  return PaletteExport.exportPalette(exportColors(), $('#export-format').value, {
    prefix: state.settings.exportPrefix,
    valueFormat: $('#export-values').value,
    ...fmtOpts()
  });
}

function renderExport() {
  const colors = exportColors();
  $('#export-output').value = exportText();
  $('#export-count').textContent = colors.length === 1 ? '1 color' : `${colors.length} colors`;
  $('#export-copy').disabled = colors.length === 0;
  $('#export-download').disabled = colors.length === 0;
}

function download() {
  const { filename, mime } = PaletteExport.fileInfo($('#export-format').value);
  const url = URL.createObjectURL(new Blob([exportText()], { type: mime }));
  const link = el('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus(`Saved ${filename}`, 'ok');
}

function initExport() {
  $('#export-format').replaceChildren(...PaletteExport.EXPORT_FORMATS.map((f) => el('option', { value: f.id, text: f.label })));
  $('#export-values').value = state.settings.exportValueFormat;
  for (const id of ['#export-format', '#export-values', '#export-pinned']) $(id).addEventListener('change', renderExport);
  $('#export-copy').addEventListener('click', () => copyText(exportText()).then(() => setStatus('Palette copied', 'ok'), () => setStatus('Could not copy to the clipboard.', 'error')));
  $('#export-download').addEventListener('click', download);
  renderExport();
}

// --------------------------------------------------------------------- tabs

function tabs() {
  return [...document.querySelectorAll('[role="tab"]')];
}

function showTab(name) {
  for (const tab of tabs()) {
    const on = tab.id === `tab-${name}`;
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !on;
  }
}

function initTabs() {
  const list = tabs();
  for (const tab of list) {
    tab.addEventListener('click', () => {
      showTab(tab.id.slice(4));
      // Scan on first visit so the tab is never empty.
      if (tab.id === 'tab-page' && !state.pageColors.length && !$('#scan').disabled) scanPage();
    });
    tab.addEventListener('keydown', (e) => {
      const i = list.indexOf(tab);
      let next = null;
      if (e.key === 'ArrowRight') next = list[(i + 1) % list.length];
      else if (e.key === 'ArrowLeft') next = list[(i - 1 + list.length) % list.length];
      else if (e.key === 'Home') next = list[0];
      else if (e.key === 'End') next = list[list.length - 1];
      if (next) {
        e.preventDefault();
        showTab(next.id.slice(4));
        next.focus();
      }
    });
  }
}

// --------------------------------------------------------------------- pick

async function savePick(value) {
  const hex = PickerHistory.normalizeHex(value);
  if (!hex) {
    setStatus('The picker returned a color this extension cannot read.', 'error');
    return null;
  }
  const max = state.settings.historySize;
  state.history = await PickerHistory.update((list) => PickerHistory.add(list, hex, { max, source: state.tabHost }));
  select(hex);
  if (state.settings.autoCopy) await copy(formatAs(hex));
  else setStatus(`Saved ${formatAs(hex, 'hex')}`, 'ok');
  return hex;
}

async function pick() {
  if (!('EyeDropper' in window)) {
    setStatus('This browser has no EyeDropper support. Use Chrome or Edge 95 or newer on a desktop computer.', 'error');
    return;
  }
  try {
    // Must run straight from the click: EyeDropper needs a user gesture.
    const result = await new window.EyeDropper().open();
    await savePick(result.sRGBHex);
  } catch (err) {
    if (err && err.name === 'AbortError') setStatus('Pick cancelled.');
    else setStatus('The picker could not start: ' + (err && err.message ? err.message : String(err)), 'error');
  }
}

/**
 * Shows a picker button inside the page and closes the popup, for when the
 * popup covers the color you want or you prefer to pick from the page.
 */
async function pickOnPage() {
  if (state.tabId == null) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: state.tabId }, files: ['content/picker-chip.js'] });
    setStatus('Use the "Pick a color" button at the top right of the page.', 'ok');
    if (!params.has('tabId')) window.close();
  } catch (err) {
    setStatus(RESTRICTED + ' Use "Pick a color" here instead.', 'error');
  }
}

// --------------------------------------------------------------------- boot

async function resolveTab() {
  if (params.has('tabId')) {
    state.tabId = Number(params.get('tabId'));
    try {
      const tab = await chrome.tabs.get(state.tabId);
      state.tabHost = tab.url ? new URL(tab.url).hostname : '';
    } catch (e) {
      state.tabHost = '';
    }
    return;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    state.tabId = tab.id;
    try {
      state.tabHost = tab.url ? new URL(tab.url).hostname : '';
    } catch (e) {
      state.tabHost = '';
    }
  }
}

async function refresh() {
  state.settings = await PickerSettings.load();
  state.history = await PickerHistory.load();
  if (state.selected && !state.history.some((i) => i.hex === state.selected)) state.selected = null;
  renderCurrent();
  renderHistory();
  if ($('#export-format').options.length) renderExport();
}

async function showShortcut() {
  try {
    const commands = await chrome.commands.getAll();
    const open = commands.find((c) => c.name === '_execute_action');
    if (open && open.shortcut) $('#shortcut-hint').textContent = `Open with ${open.shortcut}`;
  } catch (e) {
    /* commands are optional */
  }
}

async function init() {
  $('#pick').addEventListener('click', pick);
  $('#pick-page').addEventListener('click', pickOnPage);
  $('#open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('#clear-history').addEventListener('click', async () => {
    state.history = await PickerHistory.update(PickerHistory.clearUnpinned);
    setStatus('History cleared. Pinned colors were kept.', 'ok');
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.history || changes.settings)) refresh();
  });
  initTabs();
  await resolveTab();
  await refresh();
  if (!state.selected && state.history.length) select(state.history[0].hex);
  initContrast();
  initExport();
  $('#scan').addEventListener('click', scanPage);
  $('#add-all').addEventListener('click', () => addToHistory(state.pageColors.map((c) => c.hex)));
  showShortcut();
  $('#pick').focus();
  document.body.dataset.ready = 'true';
}

init();
