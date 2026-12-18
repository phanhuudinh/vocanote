import { findSame } from './forms.js';

// Shared storage helpers. All words live in chrome.storage.local under key "words".
// Every write stamps `updatedAt` and every delete leaves a tombstone, so Google Drive
// sync (lib/sync.js) can merge copies from several computers entry by entry.

const KEY = 'words';
const TOMB_KEY = 'tombstones'; // { [id]: deletedAt }
export const DAY = 24 * 60 * 60 * 1000;
// Leitner boxes 1..5 → days until next review after a correct answer.
export const BOX_INTERVALS = [0, 1, 3, 7, 14];

export async function getWords() {
  const data = await chrome.storage.local.get(KEY);
  return Array.isArray(data[KEY]) ? data[KEY] : [];
}

async function setWords(words) {
  await chrome.storage.local.set({ [KEY]: words });
}

export function normalize(word) {
  return (word || '').trim().toLowerCase();
}

// The saved entry for `word`, matching exactly or as an inflection (running → run).
export async function findWord(word) {
  return findSame(await getWords(), word);
}

// Add a new word only. If it (or another form of it) is already saved, nothing is written
// and { exists: true, word } is returned. `force` still blocks an exact duplicate but lets a
// different form (e.g. "evening" next to "even") be added on purpose.
export async function addWord(data, { force = false } = {}) {
  const words = await getWords();
  const n = normalize(data.word);
  if (!n) throw new Error('Từ trống');
  const existing = force ? words.find((w) => normalize(w.word) === n) : findSame(words, n);
  if (existing) return { exists: true, word: existing };
  return { exists: false, word: await saveWord(data) };
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Insert, or update the existing entry with the same word (case-insensitive).
export async function saveWord(data) {
  const words = await getWords();
  const n = normalize(data.word);
  if (!n) throw new Error('Từ trống');
  const idx = words.findIndex((w) => (data.id && w.id === data.id) || normalize(w.word) === n);
  if (idx >= 0) {
    words[idx] = { ...words[idx], ...data, id: words[idx].id, updatedAt: Date.now() };
    await setWords(words);
    return words[idx];
  }
  const entry = {
    id: newId(),
    word: data.word.trim(),
    phonetic: '',
    partOfSpeech: '',
    definitionEn: '',
    meaningVi: '',
    meanings: [], // other meanings by part of speech: [{ pos, terms }]
    example: '',
    audio: '',
    context: '',
    sourceUrl: '',
    sourceTitle: '',
    note: '',
    ...data,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    review: { box: 1, dueAt: Date.now(), reviewedCount: 0 },
  };
  words.unshift(entry);
  await setWords(words);
  return entry;
}

export async function updateWord(id, patch) {
  const words = await getWords();
  const idx = words.findIndex((w) => w.id === id);
  if (idx < 0) return null;
  words[idx] = { ...words[idx], ...patch, updatedAt: Date.now() };
  await setWords(words);
  return words[idx];
}

export async function getTombstones() {
  const data = await chrome.storage.local.get(TOMB_KEY);
  return data[TOMB_KEY] && typeof data[TOMB_KEY] === 'object' ? data[TOMB_KEY] : {};
}

export async function setTombstones(tombs) {
  await chrome.storage.local.set({ [TOMB_KEY]: tombs });
}

export async function deleteWord(id) {
  const tombs = await getTombstones();
  tombs[id] = Date.now();
  await setTombstones(tombs);
  await setWords((await getWords()).filter((w) => w.id !== id));
}

export async function replaceAll(words) {
  await setWords(words);
}

export function isDue(w, now = Date.now()) {
  return !w.review || (w.review.dueAt || 0) <= now;
}

// Apply a review result and return the new review state.
export function nextReview(review, remembered, now = Date.now()) {
  const r = review || { box: 1, dueAt: now, reviewedCount: 0 };
  const box = remembered ? Math.min(r.box + 1, BOX_INTERVALS.length) : 1;
  const days = remembered ? BOX_INTERVALS[box - 1] : 0;
  return { box, dueAt: now + days * DAY, reviewedCount: (r.reviewedCount || 0) + 1 };
}
