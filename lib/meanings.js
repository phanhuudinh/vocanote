// Other meanings of a word grouped by part of speech, like Google Translate shows them.
// Shape: [{ pos: 'verb', terms: ['giử gìn', 'làm mứt'] }]. Pure module (no chrome.*), so it is testable in Node.

// How many terms per part of speech the UIs show before "+N" (or on the review card).
export const PREVIEW_LIMIT = 3;

// NFC: Google's dictionary data uses decomposed accents (letter + combining marks), which breaks search and font rendering.
const str = (v) => (typeof v === 'string' ? v.normalize('NFC').trim() : '');

// Defensive cleanup for anything read from storage, Google or an imported file.
// Always returns a clean array: bad entries, blank or duplicate terms and empty groups are dropped.
export function normalizeMeanings(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.terms)) continue;
    const terms = [];
    for (const t of entry.terms) {
      const term = str(t);
      if (term && !terms.includes(term)) terms.push(term);
    }
    if (terms.length) out.push({ pos: str(entry.pos), terms });
  }
  return out;
}

// Google (dt=bd): data[1] is null/absent or an array of entries [pos, [term, ...], ...].
export function parseGoogleMeanings(data) {
  const entries = Array.isArray(data) ? data[1] : null;
  if (!Array.isArray(entries)) return [];
  return normalizeMeanings(
    entries.map((e) => (Array.isArray(e) ? { pos: e[0], terms: e[1] } : null))
  );
}

// One line per part of speech: "verb: giử gìn, làm mứt".
export function meaningsToText(meanings) {
  return normalizeMeanings(meanings)
    .map(({ pos, terms }) => {
      const list = terms.map((t) => t.replace(/\s*[\r\n]+\s*/g, ' ')).join(', ');
      if (pos) return `${pos}: ${list}`;
      return list.includes(':') ? `: ${list}` : list; // keep a colon in a term from being read as a pos separator
    })
    .join('\n');
}

// Inverse of meaningsToText. Splits on the first colon; same pos on several lines is merged.
export function meaningsFromText(text) {
  const byPos = new Map();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const i = line.indexOf(':');
    const pos = i < 0 ? '' : line.slice(0, i).trim();
    const terms = (i < 0 ? line : line.slice(i + 1)).split(',');
    if (!byPos.has(pos)) byPos.set(pos, []);
    byPos.get(pos).push(...terms);
  }
  return normalizeMeanings([...byPos].map(([pos, terms]) => ({ pos, terms })));
}
