import {
  getWords, saveWord, updateWord, deleteWord, replaceAll, isDue, normalize,
} from '../lib/storage.js';
import { hydrateIcons } from '../lib/icons.js';
import {
  PREVIEW_LIMIT, normalizeMeanings, meaningsToText, meaningsFromText,
} from '../lib/meanings.js';
import { findSame, findDuplicateGroups, mergeGroup } from '../lib/forms.js';

const $ = (id) => document.getElementById(id);
const listEl = $('list');
const tpl = $('rowTpl');
let words = [];
let editingId = null;
let filterValue = 'all';
let ignoredDupes = new Set(); // group keys the user chose to keep apart
const IGNORE_KEY = 'ignoredDupes';
hydrateIcons();
hydrateIcons(tpl.content);

const EDIT_FIELDS = [
  ['word', 'Từ'],
  ['phonetic', 'Phiên âm'],
  ['partOfSpeech', 'Từ loại'],
  ['meaningVi', 'Nghĩa tiếng Việt'],
  ['meaningsText', 'Các nghĩa khác', true], // edited as text, saved as the meanings array
  ['definitionEn', 'Định nghĩa tiếng Anh', true],
  ['example', 'Ví dụ', true],
  ['context', 'Ngữ cảnh', true],
  ['note', 'Ghi chú', true],
];

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), 2200);
}

function speak(w) {
  const fallback = () => {
    const u = new SpeechSynthesisUtterance(w.word);
    u.lang = 'en-US';
    speechSynthesis.speak(u);
  };
  if (w.audio) new Audio(w.audio).play().catch(fallback);
  else fallback();
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Regex source matching a vocab word and its inflections (compound -> compounds, compounded).
function formsPattern(term) {
  const t = term.trim();
  const m = /^(.*?)([a-z]+)$/i.exec(t);
  if (!m || m[2].length < 3) return escapeRe(t);
  const [, head, last] = m;
  const h = escapeRe(head);
  let stem = escapeRe(last);
  if (/[^aeiou]y$/i.test(last)) stem = `${escapeRe(last.slice(0, -1))}(?:y|i)`;
  else if (/[^s]s$/i.test(last)) stem = escapeRe(last.slice(0, -1));
  else if (/e$/i.test(last)) stem = `${escapeRe(last.slice(0, -1))}e?`;
  return `\\b${h}${stem}[a-z]*`;
}

// Set text and wrap the search term / vocab word (with inflections) in <mark> without using innerHTML.
function setHighlighted(el, text, q, word) {
  el.replaceChildren();
  if (!text) return;
  const parts = [];
  if (q) parts.push(escapeRe(q));
  if (word) parts.push(formsPattern(word));
  if (!parts.length) { el.textContent = text; return; }
  const re = new RegExp(parts.join('|'), 'gi');
  let i = 0;
  for (const m of text.matchAll(re)) {
    if (!m[0]) continue;
    el.append(text.slice(i, m.index));
    const mark = document.createElement('mark');
    mark.textContent = m[0];
    el.append(mark);
    i = m.index + m[0].length;
  }
  el.append(text.slice(i));
}

const allTerms = (w) => normalizeMeanings(w.meanings).flatMap((m) => m.terms);

// Other meanings grouped by part of speech; first PREVIEW_LIMIT terms, "+N" expands the rest.
// A group opens by itself when the search term matches one of its hidden terms.
function renderMeanings(el, meanings, q) {
  el.replaceChildren();
  const groups = normalizeMeanings(meanings);
  if (!groups.length) return;
  const grid = document.createElement('div');
  grid.className = 'mgrid';
  for (const { pos, terms } of groups) {
    const posEl = document.createElement('span');
    posEl.className = 'mpos';
    posEl.textContent = pos;
    const cell = document.createElement('div');
    cell.className = 'mterms';
    const text = document.createElement('span');
    const hidden = terms.length - PREVIEW_LIMIT;
    let open = Boolean(q) && terms.slice(PREVIEW_LIMIT).some((t) => t.toLowerCase().includes(q));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'more';
    const sync = () => {
      setHighlighted(text, (open || hidden <= 0 ? terms : terms.slice(0, PREVIEW_LIMIT)).join(', '), q);
      toggle.textContent = open ? 'Thu gọn' : '+' + hidden;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', (open ? 'Thu gọn các nghĩa ' : `Xem thêm ${hidden} nghĩa `) + (pos || 'khác'));
    };
    toggle.addEventListener('click', () => { open = !open; sync(); });
    sync();
    cell.append(text);
    if (hidden > 0) cell.append(' ', toggle);
    grid.append(posEl, cell);
  }
  el.append(grid);
}

function renderDefinition(el, w, q) {
  el.replaceChildren();
  if (!w.partOfSpeech && !w.definitionEn) return;
  if (w.partOfSpeech) {
    const pos = document.createElement('span');
    pos.className = 'en-pos';
    pos.textContent = w.partOfSpeech;
    el.append(pos);
  }
  if (w.definitionEn) {
    const def = document.createElement('span');
    setHighlighted(def, w.definitionEn, q);
    el.append(w.partOfSpeech ? ' · ' : '', def);
  }
}

function filtered() {
  const q = normalize($('search').value);
  const f = filterValue;
  let out = words.filter((w) => {
    if (f === 'due' && !isDue(w)) return false;
    if (f === 'learned' && (w.review?.box || 1) < 5) return false;
    if (!q) return true;
    return [w.word, w.meaningVi, ...allTerms(w), w.definitionEn, w.note, w.context]
      .some((s) => (s || '').toLowerCase().includes(q));
  });
  const s = $('sort').value;
  if (s === 'new') out.sort((a, b) => b.createdAt - a.createdAt);
  if (s === 'old') out.sort((a, b) => a.createdAt - b.createdAt);
  if (s === 'az') out.sort((a, b) => a.word.localeCompare(b.word));
  return out;
}

function renderRow(w, q) {
  const node = tpl.content.firstElementChild.cloneNode(true);
  if (editingId === w.id) return renderEdit(node, w);
  setHighlighted(node.querySelector('.word'), w.word, q);
  node.querySelector('.phon').textContent = w.phonetic || '';
  setHighlighted(node.querySelector('.vi'), w.meaningVi || '—', q);
  renderMeanings(node.querySelector('.others'), w.meanings, q);
  renderDefinition(node.querySelector('.en'), w, q);
  setHighlighted(node.querySelector('.ctx'), w.context ? `“${w.context}”` : '', q, w.word);
  setHighlighted(node.querySelector('.note'), w.note, q);
  const box = node.querySelector('.box');
  const level = w.review?.box || 1;
  box.title = `Tiến độ ôn tập: ${level}/5`;
  for (let i = 1; i <= 5; i++) {
    const dot = document.createElement('i');
    if (i <= level) dot.className = 'on';
    box.append(dot);
  }
  if (isDue(w)) box.classList.add('due');
  const src = node.querySelector('.src');
  if (w.sourceUrl) {
    src.href = w.sourceUrl;
    src.textContent = w.sourceTitle || w.sourceUrl;
  } else src.remove();
  node.querySelector('.date').textContent = new Date(w.createdAt).toLocaleDateString('vi-VN');
  node.querySelector('.speak').addEventListener('click', () => speak(w));
  node.querySelector('.edit').addEventListener('click', () => { editingId = w.id; render(); });
  node.querySelector('.del').addEventListener('click', async () => {
    if (!confirm(`Xoá “${w.word}” khỏi vở?`)) return;
    await deleteWord(w.id);
    await reload();
  });
  return node;
}

function renderEdit(node, w) {
  const form = document.createElement('form');
  form.className = 'edit-form';
  const initialMeanings = meaningsToText(w.meanings);
  for (const [key, label, multi] of EDIT_FIELDS) {
    const l = document.createElement('label');
    l.textContent = label;
    const input = document.createElement(multi ? 'textarea' : 'input');
    input.name = key;
    input.id = `ef-${key}`;
    l.htmlFor = input.id;
    if (key === 'meaningsText') {
      input.value = initialMeanings;
      input.rows = 3;
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.id = 'ef-meaningsHint';
      hint.textContent = 'Mỗi dòng một từ loại. Các nghĩa cách nhau bằng dấu phẩy.';
      input.setAttribute('aria-describedby', hint.id);
      const cell = document.createElement('div');
      cell.append(input, hint);
      form.append(l, cell);
      continue;
    }
    input.value = w[key] || '';
    form.append(l, input);
  }
  const actions = document.createElement('div');
  actions.className = 'actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Huỷ';
  cancel.addEventListener('click', () => { editingId = null; render(); });
  const save = document.createElement('button');
  save.className = 'dark';
  save.textContent = 'Lưu';
  actions.append(cancel, save);
  form.append(actions);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const patch = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
    if (!patch.word) return toast('Từ không được để trống');
    // Only re-parse when the text changed: a Google term may itself contain a comma.
    const { meaningsText } = Object.fromEntries(new FormData(form));
    delete patch.meaningsText;
    if (String(meaningsText ?? '').trim() !== initialMeanings.trim()) patch.meanings = meaningsFromText(meaningsText);
    await updateWord(w.id, patch);
    editingId = null;
    await reload();
    toast('Đã lưu');
  });
  node.classList.add('editing');
  node.replaceChildren(form);
  setTimeout(() => form.querySelector('[name=meaningVi]')?.focus());
  return node;
}

function render() {
  const q = normalize($('search').value);
  const items = filtered();
  $('total').textContent = words.length;
  $('due').textContent = words.filter((w) => isDue(w)).length;
  $('learned').textContent = words.filter((w) => (w.review?.box || 1) >= 5).length;
  $('count').textContent = items.length === words.length ? '' : `${items.length} / ${words.length} từ`;
  if (!items.length) {
    const p = document.createElement('div');
    p.className = 'empty';
    const b = document.createElement('b');
    b.textContent = words.length ? 'Không có từ nào khớp' : 'Vở còn trống';
    p.append(b, words.length
      ? 'Thử từ khoá khác hoặc bỏ bộ lọc.'
      : 'Bôi đen một từ trên trang web rồi bấm “+ Ghi lại”, hoặc thêm bằng tay ở ô phía trên.');
    listEl.replaceChildren(p);
    return;
  }
  listEl.replaceChildren(...items.map((w) => renderRow(w, q)));
}

const groupKey = (g) => g.map((w) => w.id).sort().join('|');

function renderDupes() {
  const groups = findDuplicateGroups(words).filter((g) => !ignoredDupes.has(groupKey(g)));
  $('dupes').hidden = !groups.length;
  if (!groups.length) return;
  $('dupesTitle').textContent = `Có ${groups.length} từ được lưu nhiều lần dưới dạng khác nhau`;
  $('mergeAll').hidden = groups.length < 2;
  $('dupesList').replaceChildren(...groups.map((g) => {
    const { keep } = mergeGroup(g);
    const li = document.createElement('li');
    const forms = document.createElement('span');
    forms.className = 'forms';
    const b = document.createElement('b');
    b.textContent = keep.word;
    forms.append(b, ' ← ', g.filter((w) => w !== keep).map((w) => w.word).join(', '));
    const merge = document.createElement('button');
    merge.type = 'button';
    merge.textContent = `Gộp vào “${keep.word}”`;
    merge.addEventListener('click', async () => {
      await mergeInto(g);
      await reload();
      toast(`Đã gộp vào “${keep.word}”`);
    });
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'ghost';
    skip.textContent = 'Giữ riêng';
    skip.title = 'Đây là các từ khác nhau, đừng nhắc lại';
    skip.addEventListener('click', async () => {
      ignoredDupes.add(groupKey(g));
      await chrome.storage.local.set({ [IGNORE_KEY]: [...ignoredDupes] });
      renderDupes();
    });
    li.append(forms, merge, skip);
    return li;
  }));
}

async function mergeInto(group) {
  const { keep, patch, drop } = mergeGroup(group);
  if (Object.keys(patch).length) await updateWord(keep.id, patch);
  for (const id of drop) await deleteWord(id); // leaves tombstones so sync does not bring them back
}

$('mergeAll').addEventListener('click', async () => {
  const groups = findDuplicateGroups(words).filter((g) => !ignoredDupes.has(groupKey(g)));
  if (!confirm(`Gộp ${groups.length} nhóm từ trùng? Mỗi nhóm giữ lại dạng gốc.`)) return;
  for (const g of groups) await mergeInto(g);
  await reload();
  toast(`Đã gộp ${groups.length} nhóm`);
});

async function reload() {
  words = await getWords();
  const data = await chrome.storage.local.get(IGNORE_KEY);
  ignoredDupes = new Set(Array.isArray(data[IGNORE_KEY]) ? data[IGNORE_KEY] : []);
  render();
  renderDupes();
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvCell = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const stamp = () => new Date().toLocaleDateString('sv-SE'); // local YYYY-MM-DD

$('exportCsv').addEventListener('click', () => {
  const header = ['Front', 'Back', 'Phonetic', 'Context', 'Note', 'Source'];
  const rows = words.map((w) => [
    w.word,
    [w.meaningVi, meaningsToText(w.meanings).replace(/\n/g, '; '), w.definitionEn].filter(Boolean).join(' — '),
    w.phonetic, w.context, w.note, w.sourceUrl,
  ]);
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  download(`vocanote-${stamp()}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
});

$('exportJson').addEventListener('click', () => {
  download(`vocanote-backup-${stamp()}.json`, JSON.stringify(words, null, 2), 'application/json');
});

$('importJson').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const incoming = JSON.parse(await file.text());
    if (!Array.isArray(incoming)) throw new Error('File không đúng định dạng');
    const byWord = new Map(words.map((w) => [normalize(w.word), w]));
    let added = 0;
    for (const w of incoming) {
      if (!w || !w.word) continue;
      const key = normalize(w.word);
      if (!byWord.has(key)) added++;
      byWord.set(key, {
        ...byWord.get(key),
        ...w,
        id: byWord.get(key)?.id || w.id || crypto.randomUUID(),
        createdAt: w.createdAt || Date.now(),
        meanings: normalizeMeanings(w.meanings ?? byWord.get(key)?.meanings),
        updatedAt: Date.now(),
        review: w.review || byWord.get(key)?.review || { box: 1, dueAt: Date.now(), reviewedCount: 0 },
      });
    }
    await replaceAll([...byWord.values()]);
    await reload();
    toast(`Đã nhập: ${added} từ mới`);
  } catch (err) {
    toast('Lỗi nhập file: ' + err.message);
  }
});

$('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('addInput').value.trim();
  if (!text) return;
  const existing = findSame(words, text);
  const exact = existing && normalize(existing.word) === normalize(text);
  if (existing && (exact || !confirm(`“${text}” là một dạng của “${existing.word}” đã có trong sổ.\nVẫn thêm thành từ riêng?`))) {
    $('addInput').value = '';
    editingId = existing.id;
    render();
    return toast(exact ? 'Từ này đã có trong sổ' : `Đã có “${existing.word}” trong sổ`);
  }
  const btn = e.submitter;
  btn.disabled = true;
  btn.lastElementChild.textContent = 'Đang tra…';
  try {
    const res = await chrome.runtime.sendMessage({ type: 'lookup', text });
    const info = res?.ok ? res.result : {};
    const { error, ...fields } = info;
    const saved = await saveWord({ ...fields, word: text });
    $('addInput').value = '';
    editingId = saved.id; // open it so the user can review the meaning
    await reload();
    if (error) toast(error);
  } finally {
    btn.disabled = false;
    btn.lastElementChild.textContent = 'Thêm';
  }
});

for (const id of ['search', 'sort']) $(id).addEventListener('input', render);
$('filter').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  filterValue = b.dataset.v;
  for (const c of $('filter').querySelectorAll('button')) c.setAttribute('aria-pressed', String(c === b));
  render();
});
chrome.storage.onChanged.addListener((changes) => {
  if (changes.words && !editingId) reload();
  if (changes.syncState) renderSync();
});

// ---- Google Drive sync panel ----
function timeAgo(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return new Date(t).toLocaleString('vi-VN');
}

async function renderSync() {
  const res = await chrome.runtime.sendMessage({ type: 'syncStatus' });
  const st = res?.ok ? res.result : null;
  $('sync').hidden = !st;
  if (!st) return;
  const status = $('syncStatus');
  status.classList.toggle('err', Boolean(st.lastError) || !st.configured);
  if (!st.configured) {
    status.replaceChildren('Chưa cài Client ID: dán vào ', Object.assign(document.createElement('code'), { textContent: 'manifest.json' }), ', xem README.');
  } else if (!st.enabled) {
    status.textContent = 'Chưa kết nối. Dữ liệu chỉ nằm trên máy này.';
  } else if (st.lastError) {
    status.textContent = 'Lỗi: ' + st.lastError;
  } else {
    status.textContent = st.lastSyncAt ? `Đã đồng bộ ${timeAgo(st.lastSyncAt)} · tự động sau mỗi thay đổi` : 'Đã kết nối';
  }
  $('syncConnect').hidden = !st.configured || st.enabled;
  $('syncNow').hidden = !st.enabled;
  $('syncDisconnect').hidden = !st.enabled;
}

async function runSync(type, btn, doneMsg) {
  btn.disabled = true;
  btn.classList.add('busy');
  try {
    const res = await chrome.runtime.sendMessage({ type });
    if (!res?.ok) throw new Error(res?.error || 'Không rõ lỗi');
    if (doneMsg) toast(doneMsg);
  } catch (err) {
    toast('Đồng bộ lỗi: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.classList.remove('busy');
    renderSync();
  }
}

$('syncConnect').addEventListener('click', (e) => runSync('syncConnect', e.currentTarget, 'Đã kết nối và đồng bộ với Google Drive'));
$('syncNow').addEventListener('click', (e) => runSync('syncNow', e.currentTarget, 'Đã đồng bộ'));
$('syncDisconnect').addEventListener('click', (e) => {
  if (!confirm('Ngắt đồng bộ? Dữ liệu trên máy này và bản trên Drive vẫn được giữ nguyên.')) return;
  runSync('syncDisconnect', e.currentTarget, 'Đã ngắt kết nối Google Drive');
});
renderSync();

reload();
