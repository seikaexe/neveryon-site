(() => {
  'use strict';
  const input = document.getElementById('memberName');
  const status = document.getElementById('copyStatus');
  const list = document.querySelector('.template-list');

  // Build Unicode "Mathematical Alphanumeric" maps from code points, so there are
  // no hand-typed glyphs that can silently go wrong.
  const letterMap = (upperStart, lowerStart) => (ch) => {
    const c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(upperStart + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(lowerStart + c - 97);
    return ch;
  };
  const boldItalic = letterMap(0x1D63C, 0x1D656); // 𝙄𝙩𝙖𝙡𝙞𝙘  (sans-serif bold italic)
  const boldSerif  = letterMap(0x1D400, 0x1D41A); // 𝐁𝐨𝐥𝐝
  const stylize = (name, fn) => Array.from(name).map(fn).join('');

  const templates = {
    gen1:   name => `${stylize(name, boldItalic)} 𝖋𝖙 𝙉𝙑`,
    gen2:   name => `—${stylize(name, boldSerif)}〆𝐍𝐕`,
    gen3:   name => `${stylize(name, boldItalic)}✗𝙉𝙚𝙫𝙚𝙧𝙮𝙤𝙣ཧོ`
  };
  const keys = Object.keys(templates);
  const preview = (key) => document.getElementById(`${key}Preview`);

  const flash = (text) => {
    status.textContent = text;
    status.classList.remove('pop');
    void status.offsetWidth;
    status.classList.add('pop');
  };

  const render = () => {
    const name = input.value.trim();
    const hasName = name.length > 0;
    list.classList.toggle('is-visible', hasName);
    list.setAttribute('aria-hidden', String(!hasName));
    if (!hasName) {
      status.textContent = '';
      return;
    }
    keys.forEach(key => {
      const el = preview(key);
      if (el) el.textContent = templates[key](name);
    });
  };

  input.addEventListener('input', render);

  document.querySelectorAll('[data-copy]').forEach(button => {
    button.addEventListener('click', async () => {
      const name = input.value.trim();
      if (!name) {
        input.focus();
        flash('Masukkan nama terlebih dahulu.');
        return;
      }
      const value = templates[button.dataset.copy](name);
      try {
        await navigator.clipboard.writeText(value);
        flash('Nickname berhasil disalin.');
      } catch (_) {
        // Fallback for browsers / http pages without the async clipboard API.
        try {
          const ta = document.createElement('textarea');
          ta.value = value;
          ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand('copy');
          ta.remove();
          flash(ok ? 'Nickname berhasil disalin.' : 'Clipboard tidak tersedia di browser ini.');
        } catch (__) {
          flash('Clipboard tidak tersedia di browser ini.');
        }
      }
    });
  });

  // Click + typing sounds come from assets/js/sound.js.
  render();
})();
