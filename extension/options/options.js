'use strict';

/* global ColorKit, PickerSettings */

const $ = (sel) => document.querySelector(sel);
const form = $('#form');
const SAMPLE = 'rgba(228, 87, 46, 0.5)';

let statusTimer;
function setStatus(text) {
  $('#status').textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    $('#status').textContent = '';
  }, 2000);
}

function fill(settings) {
  for (const [key, value] of Object.entries(settings)) {
    const input = form.elements[key];
    if (!input) continue;
    if (input.type === 'checkbox') input.checked = value;
    else input.value = String(value);
  }
  renderPreview(settings);
}

function read() {
  const data = {};
  for (const key of Object.keys(PickerSettings.DEFAULTS)) {
    const input = form.elements[key];
    if (!input) continue;
    data[key] = input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value;
  }
  return data;
}

function renderPreview(settings) {
  const opts = PickerSettings.formatOptions(settings);
  const solid = ColorKit.format('#e4572e', settings.copyFormat, opts);
  const translucent = ColorKit.format(SAMPLE, settings.copyFormat, opts);
  $('#format-preview').textContent = `${solid}  ·  ${translucent}`;
  $('#prefix-preview').textContent = `--${settings.exportPrefix}-1`;
}

async function save(event) {
  const raw = read();
  // Leave a half-typed number alone until it is valid or the field loses focus.
  if (event && event.type === 'input' && event.target.type === 'number' && event.target.value === '') return;
  const settings = await PickerSettings.save(raw);
  renderPreview(settings);
  if (event && event.type === 'change') fill(settings);
  setStatus('Saved');
}

async function renderShortcuts() {
  const list = $('#shortcuts');
  const commands = await chrome.commands.getAll();
  list.replaceChildren(
    ...commands.map((c) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = c.description || (c.name === '_execute_action' ? 'Open the color picker popup' : c.name);
      const key = document.createElement('kbd');
      key.textContent = c.shortcut || 'Not set';
      key.dataset.command = c.name;
      li.append(name, key);
      return li;
    })
  );
}

async function init() {
  fill(await PickerSettings.load());
  form.addEventListener('input', save);
  form.addEventListener('change', save);
  form.addEventListener('submit', (e) => e.preventDefault());
  $('#edit-shortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
  $('#clear-all').addEventListener('click', async () => {
    if (!confirm('Delete every saved color, including pinned ones?')) return;
    await chrome.storage.local.set({ history: [] });
    setStatus('All colors deleted');
  });
  await renderShortcuts();
  document.body.dataset.ready = 'true';
}

init();
