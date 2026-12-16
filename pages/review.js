import { getWords, updateWord, isDue, nextReview } from '../lib/storage.js';
import { hydrateIcons } from '../lib/icons.js';
import { PREVIEW_LIMIT, normalizeMeanings } from '../lib/meanings.js';

hydrateIcons();

const $ = (id) => document.getElementById(id);
let queue = [];
let total = 0;
let current = null;
let flipped = false;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Show the context sentence with the word in bold.
function renderContext(el, ctx, word) {
  el.replaceChildren();
  if (!ctx) return;
  const parts = ctx.split(new RegExp('(' + escapeRe(word) + ')', 'i'));
  parts.forEach((p, i) => {
    if (i % 2) {
      const b = document.createElement('b');
      b.textContent = p;
      el.append(b);
    } else el.append(p);
  });
}

// Other meanings: up to PREVIEW_LIMIT terms per part of speech (no toggle, a click flips the card).
function renderOthers(el, meanings) {
  el.replaceChildren();
  for (const { pos, terms } of normalizeMeanings(meanings)) {
    const p = document.createElement('span');
    p.className = 'opos';
    p.textContent = pos;
    const t = document.createElement('div');
    t.textContent = terms.slice(0, PREVIEW_LIMIT).join(', ');
    el.append(p, t);
  }
}

// Definition prefixed with its part of speech: "noun · A sweet spread…".
function renderDefinition(el, w) {
  el.replaceChildren();
  if (w.partOfSpeech) {
    const pos = document.createElement('b');
    pos.textContent = w.partOfSpeech;
    el.append(pos);
  }
  if (w.definitionEn) el.append(w.partOfSpeech ? ' · ' : '', w.definitionEn);
}

function speak() {
  if (!current) return;
  const fallback = () => {
    const u = new SpeechSynthesisUtterance(current.word);
    u.lang = 'en-US';
    speechSynthesis.speak(u);
  };
  if (current.audio) new Audio(current.audio).play().catch(fallback);
  else fallback();
}

function setFlipped(v) {
  flipped = v;
  $('card').classList.toggle('flipped', v);
  $('forgot').disabled = !v;
  $('remembered').disabled = !v;
}

function updateProgress() {
  const doneCount = total - queue.length;
  $('progress').textContent = total ? `thẻ ${Math.min(doneCount + 1, total)} / ${total}` : '';
  $('barFill').style.width = total ? (doneCount / total) * 100 + '%' : '0';
}

function showNext() {
  updateProgress();
  current = queue.shift() || null;
  if (!current) {
    $('cardWrap').hidden = true;
    $('done').hidden = false;
    $('doneText').textContent = total
      ? `Xong! Bạn đã ôn ${total} thẻ.`
      : 'Không có từ nào cần ôn hôm nay.';
    return;
  }
  $('cardWrap').hidden = false;
  $('done').hidden = true;
  $('fWord').textContent = current.word;
  $('fPhon').textContent = current.phonetic || '';
  renderContext($('fCtx'), current.context, current.word);
  $('bWord').textContent = current.word + (current.phonetic ? '  ' + current.phonetic : '');
  $('bVi').textContent = current.meaningVi || '(chưa có nghĩa tiếng Việt)';
  renderOthers($('bOthers'), current.meanings);
  renderDefinition($('bEn'), current);
  $('bEx').textContent = current.example ? `e.g. ${current.example}` : '';
  $('bNote').textContent = current.note || '';
  setFlipped(false);
  $('card').focus();
}

async function answer(remembered) {
  if (!current || !flipped) return;
  const w = current;
  const review = nextReview(w.review, remembered);
  await updateWord(w.id, { review });
  // Forgotten cards come back later in this session.
  if (!remembered) queue.push({ ...w, review });
  showNext();
}

async function start() {
  const all = await getWords();
  const pool = $('allToggle').checked ? all : all.filter((w) => isDue(w));
  queue = shuffle([...pool]);
  total = queue.length;
  showNext();
}

$('card').addEventListener('click', () => setFlipped(!flipped));
$('speak').addEventListener('click', speak);
$('forgot').addEventListener('click', () => answer(false));
$('remembered').addEventListener('click', () => answer(true));
$('allToggle').addEventListener('change', start);
$('again').addEventListener('click', () => { $('allToggle').checked = true; start(); });
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') { e.preventDefault(); setFlipped(!flipped); }
  else if (e.key === '1') answer(false);
  else if (e.key === '2') answer(true);
  else if (e.key.toLowerCase() === 'p') speak();
});

start();
