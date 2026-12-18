// VocaNote content script: select text → floating "+" button → lookup card → save.
(() => {
  // Skip only if another copy is already running and still connected to the extension.
  if (typeof window.__vocanoteAlive === 'function' && window.__vocanoteAlive()) return;
  window.__vocanoteAlive = () => !isOrphaned();

  const MAX_CHARS = 60;
  const MAX_WORDS = 5;
  const CARD_W = 384;
  const PREVIEW = 3; // terms shown per part of speech before the "+N" button (same as lib/meanings.js)

  const svg = (d) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    speak: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>'),
    check: svg('<path d="m5 12 5 5 9-10"/>'),
  };

  let host, shadow, btn, card;
  let current = null; // { text, context, rect, existing }
  let checkSeq = 0; // ignores stale "already saved?" answers after a new selection

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
          else resolve(res || { ok: false, error: 'Không có phản hồi' });
        });
      } catch (e) {
        // Extension was reloaded; this old content script is orphaned.
        resolve({ ok: false, error: 'Extension vừa được tải lại, hãy refresh trang.' });
      }
    });
  }

  // Fonts can't be declared inside a shadow root, and page CSPs often block font URLs.
  // So read the bundled woff2 bytes ourselves and register them on the document under
  // our own family names ("VN Nunito", "VN Mynerve") so they never clash with the page.
  let fontsLoaded = false;
  async function loadFonts() {
    if (fontsLoaded) return;
    fontsLoaded = true;
    try {
      const base = chrome.runtime.getURL('fonts/');
      const css = await (await fetch(base + 'fonts.css')).text();
      const rules = css.match(/@font-face\{[^}]+\}/g) || [];
      await Promise.all(rules.map(async (rule) => {
        const family = rule.match(/font-family:'([^']+)'/)[1];
        const weight = rule.match(/font-weight:(\d+)/)[1];
        if (family === 'Nunito' && !['600', '800', '900'].includes(weight)) return;
        const file = rule.match(/url\('([^']+)'\)/)[1];
        const range = rule.match(/unicode-range:([^;]+);/)[1];
        const buf = await (await fetch(base + file)).arrayBuffer();
        const face = new FontFace('VN ' + family, buf, { weight, unicodeRange: range, display: 'swap' });
        document.fonts.add(await face.load());
      }));
    } catch (e) {
      // Fall back to the system fonts listed in content.css.
    }
  }

  function ensureHost() {
    if (host) return;
    loadFonts();
    host = document.createElement('vocanote-root');
    host.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; z-index: 2147483647;';
    shadow = host.attachShadow({ mode: 'closed' });
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = chrome.runtime.getURL('content/content.css');
    shadow.appendChild(link);

    btn = document.createElement('button');
    setButtonSaved(false);
    btn.hidden = true;
    btn.addEventListener('mousedown', (e) => e.preventDefault()); // keep selection
    btn.addEventListener('click', onButtonClick);
    shadow.appendChild(btn);

    card = document.createElement('div');
    card.className = 'vn-card';
    card.hidden = true;
    // Keep page shortcuts from firing while typing in the card; Esc still closes it.
    card.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') hideAll();
    });
    shadow.appendChild(card);

    document.documentElement.appendChild(host);
  }

  function isEditable(node) {
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el) return false;
    return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
  }

  function extractContext(selection, text) {
    const node = selection.anchorNode;
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    const block = el?.closest('p, li, td, blockquote, h1, h2, h3, h4, h5, h6, dd, figcaption, article, div') || el;
    const full = (block?.innerText || block?.textContent || '').replace(/\s+/g, ' ').trim();
    if (!full) return '';
    const sentences = full.match(/[^.!?]+[.!?]*/g) || [full];
    const lower = text.toLowerCase();
    const hit = sentences.find((s) => s.toLowerCase().includes(lower)) || '';
    const s = hit.trim();
    return s.length > 300 ? s.slice(0, 297) + '…' : s;
  }

  // The floating pill: "+ Ghi lại" for a new word, "✓ Đã có" for a word already in the notebook.
  function setButtonSaved(saved) {
    btn.className = 'vn-btn' + (saved ? ' vn-btn-saved' : '');
    btn.title = saved ? 'Từ này đã có trong VocaNote' : 'Lưu vào VocaNote';
    btn.innerHTML = saved ? ICON.check + '<span>Đã có</span>' : ICON.plus + '<span>Ghi lại</span>';
  }

  function hideButton() {
    if (btn) btn.hidden = true;
  }

  function hideAll() {
    hideButton();
    if (card) {
      card.hidden = true;
      card.replaceChildren();
    }
    current = null;
  }

  function place(el, rect, width, height) {
    const pad = 8;
    let left = rect.right + 4;
    let top = rect.bottom + 4;
    if (width) left = Math.min(Math.max(pad, rect.left), window.innerWidth - width - pad);
    if (height && top + height > window.innerHeight - pad) top = Math.max(pad, rect.top - height - 4);
    if (!width) left = Math.min(left, window.innerWidth - 80);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }

  function onMouseUp(e) {
    if (host && e.composedPath().includes(host)) return;
    setTimeout(() => {
      const sel = window.getSelection();
      const text = (sel?.toString() || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > MAX_CHARS || text.split(' ').length > MAX_WORDS || !/[A-Za-z]/.test(text)) {
        hideButton();
        return;
      }
      if (isEditable(sel.anchorNode)) return;
      const range = sel.rangeCount ? sel.getRangeAt(0) : null;
      const rect = range?.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) return;
      ensureHost();
      if (!card.hidden) return; // don't interrupt an open card
      current = { text, context: extractContext(sel, text), rect, existing: undefined };
      setButtonSaved(false);
      btn.hidden = false;
      place(btn, rect);
      const seq = ++checkSeq;
      const mine = current;
      send({ type: 'findWord', word: text }).then((res) => {
        if (seq !== checkSeq || current !== mine) return;
        mine.existing = res.ok ? res.result : null;
        if (mine.existing && !btn.hidden) setButtonSaved(true);
      });
    }, 10);
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function iconButton(icon, title, onClick) {
    const b = el('button', 'vn-icon');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.innerHTML = ICON[icon];
    b.addEventListener('click', onClick);
    return b;
  }

  function field(label, name, value, { multiline, main, hand, placeholder } = {}) {
    const wrap = el('label', 'vn-field' + (main ? ' vn-main' : '') + (hand ? ' vn-hand' : ''));
    const input = document.createElement(multiline ? 'textarea' : 'input');
    input.name = name;
    input.value = value || '';
    if (multiline) input.rows = 2;
    if (placeholder) input.placeholder = placeholder;
    wrap.append(el('span', null, label), input);
    return wrap;
  }

  // Context sentence with the saved word highlighted.
  function contextQuote(context, word) {
    const q = el('blockquote', 'vn-context');
    const i = context.toLowerCase().indexOf(word.toLowerCase());
    if (i < 0) q.textContent = context;
    else q.append(context.slice(0, i), el('mark', null, context.slice(i, i + word.length)), context.slice(i + word.length));
    return q;
  }

  // Clean stored/looked-up meanings (small local copy of lib/meanings.js, which we cannot import here).
  function cleanMeanings(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    for (const e of value) {
      if (!e || !Array.isArray(e.terms)) continue;
      const terms = [...new Set(e.terms.filter((t) => typeof t === 'string').map((t) => t.trim()).filter(Boolean))];
      if (terms.length) out.push({ pos: typeof e.pos === 'string' ? e.pos.trim() : '', terms });
    }
    return out;
  }

  // "Các nghĩa khác": terms grouped by part of speech, first PREVIEW shown, "+N" expands the rest.
  function meaningsBlock(meanings, onResize) {
    const wrap = el('div', 'vn-others');
    wrap.append(el('span', 'vn-others-label', 'Các nghĩa khác'));
    const grid = el('div', 'vn-mgrid');
    for (const { pos, terms } of meanings) {
      grid.append(el('span', 'vn-mpos', pos));
      const cell = el('div', 'vn-mterms');
      const text = el('span');
      cell.append(text);
      const hidden = terms.length - PREVIEW;
      if (hidden > 0) {
        let open = false;
        const toggle = el('button', 'vn-more');
        toggle.type = 'button';
        const sync = () => {
          text.textContent = (open ? terms : terms.slice(0, PREVIEW)).join(', ') + ' ';
          toggle.textContent = open ? 'Thu gọn' : '+' + hidden;
          toggle.setAttribute('aria-expanded', String(open));
          toggle.setAttribute('aria-label', (open ? 'Thu gọn các nghĩa ' : `Xem thêm ${hidden} nghĩa `) + (pos || 'khác'));
        };
        toggle.addEventListener('click', () => {
          open = !open;
          sync();
          onResize();
          toggle.focus();
        });
        sync();
        cell.append(toggle);
      } else {
        text.textContent = terms.join(', ');
      }
      grid.append(cell);
    }
    wrap.append(grid);
    return wrap;
  }

  function status(html) {
    const s = el('div', 'vn-status');
    s.innerHTML = html;
    return s;
  }

  function speak(word, audioUrl) {
    const fallback = () => {
      const u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-US';
      speechSynthesis.speak(u);
    };
    if (!audioUrl) return fallback();
    new Audio(audioUrl).play().catch(fallback);
  }

  async function onButtonClick() {
    if (!current) return;
    hideButton();
    const { text, context, rect } = current;
    let { existing } = current;
    if (existing === undefined) { // the "already saved?" check has not answered yet
      const res = await send({ type: 'findWord', word: text });
      existing = res.ok ? res.result : null;
      if (!current) return; // closed meanwhile
    }
    if (existing) {
      card.hidden = false;
      return renderSaved(text, context, existing, rect);
    }
    startAdd(text, context, rect, false);
  }

  async function startAdd(text, context, rect, force) {
    const loading = status('<span class="vn-spin"></span><span>Đang tra <b></b></span>');
    loading.querySelector('b').textContent = text;
    card.replaceChildren(loading);
    card.hidden = false;
    place(card, rect, CARD_W, 60);
    const res = await send({ type: 'lookup', text });
    if (card.hidden) return; // closed while loading
    renderCard(text, context, res.ok ? res.result : { error: res.error }, rect, force);
  }

  // Read-only card for a word that is already in the notebook: nothing to save, nothing overwritten.
  function renderSaved(text, context, w, rect) {
    const head = el('div', 'vn-head');
    const row = el('div', 'vn-headrow');
    row.append(
      el('div', 'vn-word vn-word-static', w.word),
      iconButton('speak', 'Phát âm', () => speak(w.word, w.audio)),
      iconButton('close', 'Đóng (Esc)', hideAll)
    );
    head.append(row);
    if (w.phonetic) head.append(el('div', 'vn-meta', w.phonetic));

    const exact = text.trim().toLowerCase() === w.word.trim().toLowerCase();
    const body = el('div', 'vn-body');
    const note = el('div', 'vn-note');
    note.append(ICON_TEXT('Đã có trong vở'));
    if (!exact) note.append(' · bạn chọn ', el('b', null, text), ', một dạng của ', el('b', null, w.word));
    body.append(note);
    if (w.meaningVi) body.append(readOnly('Nghĩa tiếng Việt', w.meaningVi, 'vn-ro-main'));
    const meanings = cleanMeanings(w.meanings);
    if (meanings.length) body.append(meaningsBlock(meanings, () => place(card, rect, CARD_W, card.offsetHeight)));
    if (w.definitionEn) {
      body.append(readOnly('Định nghĩa tiếng Anh' + (w.partOfSpeech ? ' · ' + w.partOfSpeech : ''), w.definitionEn));
    }
    if (w.note) body.append(readOnly('Ghi chú', w.note, 'vn-ro-hand'));

    const foot = el('div', 'vn-foot');
    foot.append(el('span', 'vn-src', ''));
    if (!exact) {
      const sep = el('button', 'vn-secondary', 'Thêm “' + text + '” riêng');
      sep.type = 'button';
      sep.title = 'Lưu thành một từ riêng, không gộp với “' + w.word + '”';
      sep.addEventListener('click', () => startAdd(text, context, rect, true));
      foot.append(sep);
    }
    const open = el('button', 'vn-primary', 'Mở vở');
    open.type = 'button';
    open.addEventListener('click', () => {
      send({ type: 'openPage', page: 'pages/manager.html' });
      hideAll();
    });
    foot.append(open);

    card.replaceChildren(head, body, foot);
    place(card, rect, CARD_W, card.offsetHeight || 260);
    open.focus();
  }

  function ICON_TEXT(label) {
    const s = el('span', 'vn-note-head');
    s.innerHTML = ICON.check;
    s.append(label);
    return s;
  }

  function readOnly(label, value, cls) {
    const wrap = el('div', 'vn-ro' + (cls ? ' ' + cls : ''));
    wrap.append(el('span', null, label), el('div', 'vn-ro-val', value));
    return wrap;
  }

  function renderCard(text, context, info, rect, force) {
    const data = { ...info, word: text };
    data.meanings = cleanMeanings(info.meanings);

    const form = el('form');

    // Header: editable headword, pronunciation.
    const head = el('div', 'vn-head');
    const row = el('div', 'vn-headrow');
    const word = document.createElement('input');
    word.className = 'vn-word';
    word.name = 'word';
    word.value = data.word || text;
    word.setAttribute('aria-label', 'Từ');
    row.append(
      word,
      iconButton('speak', 'Phát âm', () => speak(word.value, data.audio)),
      iconButton('close', 'Đóng (Esc)', hideAll)
    );
    head.append(row);
    if (data.phonetic) head.append(el('div', 'vn-meta', data.phonetic));

    const body = el('div', 'vn-body');
    if (info.error) body.append(el('div', 'vn-warn', info.error));
    body.append(
      field('Nghĩa tiếng Việt', 'meaningVi', data.meaningVi, { main: true })
    );
    if (data.meanings.length) {
      body.append(meaningsBlock(data.meanings, () => place(card, rect, CARD_W, card.offsetHeight)));
    }
    body.append(
      field(
        'Định nghĩa tiếng Anh' + (data.partOfSpeech ? ' · ' + data.partOfSpeech : ''),
        'definitionEn', data.definitionEn, { multiline: true }
      ),
      field('Ghi chú', 'note', data.note, { hand: true, placeholder: 'viết vài chữ để dễ nhớ…' })
    );
    if (context) body.append(contextQuote(context, text));

    const foot = el('div', 'vn-foot');
    foot.append(el('span', 'vn-src', 'từ ' + location.hostname.replace(/^www\./, '')));
    const cancel = el('button', 'vn-secondary', 'Huỷ');
    cancel.type = 'button';
    cancel.addEventListener('click', hideAll);
    const save = el('button', 'vn-primary', 'Ghi vào vở');
    save.type = 'submit';
    foot.append(cancel, save);

    form.append(head, body, foot);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = {
        word: fd.get('word').trim(),
        meaningVi: fd.get('meaningVi').trim(),
        definitionEn: fd.get('definitionEn').trim(),
        note: fd.get('note').trim(),
        phonetic: data.phonetic || '',
        partOfSpeech: data.partOfSpeech || '',
        meanings: data.meanings,
        example: data.example || '',
        audio: data.audio || '',
        context,
        sourceUrl: location.href,
        sourceTitle: document.title,
      };
      if (!payload.word) return word.focus();
      save.disabled = true;
      save.textContent = 'Đang lưu…';
      // A headword typed with different casing than the selection is still the user's choice.
      const res = await send({ type: 'addWord', data: payload, force: force && payload.word.toLowerCase() === text.toLowerCase() });
      if (res.ok && res.result.exists) {
        // The (edited) headword is already saved: show it instead of overwriting it.
        return renderSaved(payload.word, context, res.result.word, rect);
      }
      if (res.ok) {
        const done = status(ICON.check + '<span>Đã ghi <b></b> vào vở</span>');
        done.classList.add('vn-done');
        done.querySelector('b').textContent = payload.word;
        card.replaceChildren(done);
        setTimeout(hideAll, 1200);
      } else {
        save.disabled = false;
        save.textContent = 'Ghi vào vở';
        body.prepend(el('div', 'vn-warn', 'Lỗi: ' + res.error));
      }
    });

    card.replaceChildren(form);
    place(card, rect, CARD_W, card.offsetHeight || 380);
    form.querySelector('[name=meaningVi]').focus();
  }

  function onMouseDown(e) {
    if (host && e.composedPath().includes(host)) return;
    hideButton();
    if (card && !card.hidden) hideAll();
  }
  function onKeyDown(e) {
    if (e.key === 'Escape') hideAll();
  }

  // After the extension is reloaded/updated, this copy loses its connection to Chrome
  // while a fresh copy gets injected. Remove ourselves so only the live copy reacts.
  function isOrphaned() {
    try {
      return !chrome.runtime?.id;
    } catch {
      return true;
    }
  }
  function teardown() {
    document.removeEventListener('mouseup', guardedMouseUp, true);
    document.removeEventListener('mousedown', onMouseDown, true);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('scroll', hideButton, { capture: true });
    host?.remove();
  }
  function guardedMouseUp(e) {
    if (isOrphaned()) return teardown();
    onMouseUp(e);
  }

  document.addEventListener('mouseup', guardedMouseUp, true);
  document.addEventListener('mousedown', onMouseDown, true);
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('scroll', hideButton, { passive: true, capture: true });
})();
