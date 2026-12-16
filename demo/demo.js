'use strict';

/* global ColorKit */

// Live demo of the extension's color library: converter and contrast checker.
(function () {
  const $ = (id) => document.getElementById(id);

  function make(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function opaqueHex(color) {
    return ColorKit.toHex({ r: color.r, g: color.g, b: color.b, a: 1 });
  }

  // ---------------------------------------------------------------- converter
  const text = $('convert-text');
  const picker = $('convert-picker');
  const out = $('convert-out');

  function renderConvert() {
    const color = ColorKit.parse(text.value);
    text.setAttribute('aria-invalid', color ? 'false' : 'true');
    if (!color) {
      out.replaceChildren(make('li', 'muted', 'Not a color this tool understands yet.'));
      return;
    }
    picker.value = opaqueHex(color);
    const formats = ColorKit.allFormats(color);
    out.replaceChildren(
      ...ColorKit.FORMATS.map((fmt) => {
        const li = make('li');
        const button = make('button', '', 'Copy');
        button.type = 'button';
        button.setAttribute('aria-label', `Copy ${ColorKit.FORMAT_LABELS[fmt]}`);
        button.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(formats[fmt]);
            button.textContent = 'Copied';
          } catch (e) {
            button.textContent = 'Press Ctrl+C';
          }
          setTimeout(() => {
            button.textContent = 'Copy';
          }, 1400);
        });
        li.append(make('span', 'label', ColorKit.FORMAT_LABELS[fmt]), make('code', '', formats[fmt]), button);
        return li;
      })
    );
  }

  text.addEventListener('input', renderConvert);
  picker.addEventListener('input', () => {
    text.value = picker.value;
    renderConvert();
  });

  // ----------------------------------------------------------------- contrast
  const fg = $('fg');
  const bg = $('bg');

  function renderContrast() {
    const a = ColorKit.parse(fg.value);
    const b = ColorKit.parse(bg.value);
    fg.setAttribute('aria-invalid', a ? 'false' : 'true');
    bg.setAttribute('aria-invalid', b ? 'false' : 'true');
    if (!a || !b) {
      $('ratio').textContent = '-';
      $('levels').replaceChildren();
      return;
    }
    $('fg-picker').value = opaqueHex(a);
    $('bg-picker').value = opaqueHex(b);
    const sample = $('contrast-sample');
    sample.style.color = ColorKit.toRgbString(a);
    sample.style.background = ColorKit.toRgbString(b);
    const result = ColorKit.checkContrast(a, b);
    $('ratio').textContent = `${result.display}:1`;
    $('levels').replaceChildren(
      ...result.levels.map((lv) => {
        const li = make('li');
        li.append(make('span', '', `${lv.label} (${lv.min}:1)`), make('span', 'pill ' + (lv.pass ? 'pass' : 'fail'), lv.pass ? 'Pass' : 'Fail'));
        return li;
      })
    );
  }

  for (const [input, pick] of [
    [fg, $('fg-picker')],
    [bg, $('bg-picker')]
  ]) {
    input.addEventListener('input', renderContrast);
    pick.addEventListener('input', () => {
      input.value = pick.value;
      renderContrast();
    });
  }

  renderConvert();
  renderContrast();
})();
