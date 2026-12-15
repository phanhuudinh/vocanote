// Pure merge logic for Google Drive sync (no chrome.* calls, so it can be tested in Node).
//
// A dataset is { words: [...], tombstones: { [id]: deletedAt } }.
// Rules:
//  - Same id on both sides: the copy with the newer updatedAt wins (local wins a tie).
//  - A tombstone removes a word unless the word was edited after it was deleted.
//  - Two different ids for the same word (saved on two computers): keep the newer one,
//    and tombstone the other id so it does not come back.
//  - Tombstones older than TOMB_TTL are dropped to keep the file small.

export const TOMB_TTL = 180 * 24 * 60 * 60 * 1000;

const norm = (s) => (s || '').trim().toLowerCase();
export const stampOf = (w) => w.updatedAt || w.createdAt || 0;

export function mergeData(local, remote, now = Date.now()) {
  const tombs = { ...(remote?.tombstones || {}) };
  for (const [id, t] of Object.entries(local?.tombstones || {})) tombs[id] = Math.max(tombs[id] || 0, t);

  const byId = new Map();
  for (const w of remote?.words || []) if (w?.id && w.word) byId.set(w.id, w);
  for (const w of local?.words || []) {
    if (!w?.id || !w.word) continue;
    const other = byId.get(w.id);
    if (!other || stampOf(w) >= stampOf(other)) byId.set(w.id, w);
  }

  const byWord = new Map();
  for (const w of byId.values()) {
    if ((tombs[w.id] || 0) >= stampOf(w)) continue;
    const key = norm(w.word);
    const other = byWord.get(key);
    if (!other) { byWord.set(key, w); continue; }
    const [keep, drop] = stampOf(w) > stampOf(other) ? [w, other] : [other, w];
    byWord.set(key, keep);
    tombs[drop.id] = Math.max(tombs[drop.id] || 0, stampOf(drop));
  }

  for (const [id, t] of Object.entries(tombs)) if (now - t > TOMB_TTL) delete tombs[id];

  const words = [...byWord.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { words, tombstones: tombs };
}

// Order-independent fingerprint of a dataset, used to skip no-op writes and uploads.
export function hashData({ words = [], tombstones = {} } = {}) {
  const w = [...words].sort((a, b) => (a.id < b.id ? -1 : 1));
  const t = Object.keys(tombstones).sort().map((k) => [k, tombstones[k]]);
  const str = JSON.stringify([w, t]);
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16) + ':' + str.length;
}
