/*
 * In-page picker. Injected into the active tab (by the "On page" button or
 * the keyboard shortcut) with chrome.scripting.executeScript. It shows a
 * small floating button; clicking it (or pressing Enter, since it has focus)
 * is the user gesture the EyeDropper API requires. The picked color is sent
 * to the service worker, which saves it to the history.
 */
(() => {
  'use strict';

  const HOST_ID = 'cp-pick-chip-host';
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    const button = existing.shadowRoot && existing.shadowRoot.querySelector('.pick');
    if (button) button.focus();
    return;
  }

  const CSS = `
    :host { all: initial; }
    .chip {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 8px 8px 10px;
      border-radius: 12px;
      background: #16181d; color: #eceef2;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
      font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      max-width: min(360px, calc(100vw - 32px));
    }
    button { font: inherit; cursor: pointer; border-radius: 8px; }
    .pick {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 7px 12px; border: 0;
      background: #fb923c; color: #1a0d02; font-weight: 700;
    }
    .dot { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; background: conic-gradient(#e4572e, #ffc914, #76b041, #17bebb, #6366f1, #e4572e); }
    .text { flex: 1; color: #c5cad3; }
    .close { width: 28px; height: 28px; border: 0; background: transparent; color: #c5cad3; font-size: 18px; line-height: 1; }
    .close:hover { background: #272b34; color: #fff; }
    button:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
    .swatch { width: 22px; height: 22px; border-radius: 6px; border: 1px solid #4b5563; flex: none; }
    .error { color: #fca5a5; }
  `;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'all: initial; position: fixed; top: 16px; right: 16px; z-index: 2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;

  const chip = document.createElement('div');
  chip.className = 'chip';
  chip.setAttribute('role', 'dialog');
  chip.setAttribute('aria-label', 'Color picker');

  const pickButton = document.createElement('button');
  pickButton.type = 'button';
  pickButton.className = 'pick';
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.setAttribute('aria-hidden', 'true');
  pickButton.append(dot, document.createTextNode('Pick a color'));

  const text = document.createElement('span');
  text.className = 'text';
  text.textContent = 'then click anywhere. Esc cancels.';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.setAttribute('aria-label', 'Close color picker');
  close.textContent = '×';

  chip.append(pickButton, text, close);
  shadow.append(style, chip);

  let picking = false;
  let removeTimer;

  function remove() {
    clearTimeout(removeTimer);
    document.removeEventListener('keydown', onKey, true);
    host.remove();
  }

  function onKey(event) {
    if (event.key === 'Escape' && !picking) {
      event.stopPropagation();
      remove();
    }
  }

  function showMessage(message, hex, isError) {
    text.textContent = message;
    text.className = 'text' + (isError ? ' error' : '');
    const old = chip.querySelector('.swatch');
    if (old) old.remove();
    if (hex) {
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = hex;
      chip.insertBefore(sw, text);
    }
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (e) {
      return false;
    }
  }

  pickButton.addEventListener('click', async () => {
    if (!('EyeDropper' in window)) {
      showMessage('This browser has no EyeDropper support (Chrome or Edge 95+ on desktop).', null, true);
      return;
    }
    picking = true;
    // Keep the chip itself out of the way while picking.
    host.style.visibility = 'hidden';
    try {
      const result = await new window.EyeDropper().open();
      const response = await chrome.runtime.sendMessage({ type: 'cp:picked', value: result.sRGBHex });
      host.style.visibility = 'visible';
      if (!response || !response.ok) {
        showMessage('That color could not be saved.', null, true);
        return;
      }
      pickButton.remove();
      const copied = response.autoCopy ? await copyText(response.text) : false;
      showMessage(copied ? `Copied ${response.text}` : `Saved ${response.text}`, response.hex, false);
      removeTimer = setTimeout(remove, 2500);
    } catch (err) {
      host.style.visibility = 'visible';
      if (err && err.name === 'AbortError') remove();
      else showMessage('The picker could not start: ' + (err && err.message ? err.message : String(err)), null, true);
    } finally {
      picking = false;
    }
  });

  close.addEventListener('click', remove);
  document.addEventListener('keydown', onKey, true);
  (document.body || document.documentElement).append(host);
  pickButton.focus();
})();
