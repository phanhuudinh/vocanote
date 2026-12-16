// Look up a word/phrase: English dictionary (single words) + Vietnamese translation.
import { parseGoogleMeanings } from './meanings.js';

async function fetchJson(url, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function lookupDictionary(word) {
  const data = await fetchJson(
    'https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word)
  );
  const entry = Array.isArray(data) ? data[0] : null;
  if (!entry) return {};
  const phonetics = entry.phonetics || [];
  const phonetic = entry.phonetic || (phonetics.find((p) => p.text) || {}).text || '';
  const audio = (phonetics.find((p) => p.audio) || {}).audio || '';
  const meaning = (entry.meanings || [])[0] || {};
  const defs = meaning.definitions || [];
  const def = defs[0] || {};
  const example = (defs.find((d) => d.example) || {}).example || '';
  return {
    phonetic,
    audio,
    partOfSpeech: meaning.partOfSpeech || '',
    definitionEn: def.definition || '',
    example,
  };
}

async function translateVi(text) {
  const url =
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&dt=bd&q=' +
    encodeURIComponent(text);
  const data = await fetchJson(url);
  return {
    meaningVi: (data?.[0] || []).map((part) => part?.[0] || '').join('').trim(),
    meanings: parseGoogleMeanings(data), // dt=bd: other meanings grouped by part of speech
  };
}

export async function lookup(text) {
  const word = (text || '').trim();
  const single = /^[A-Za-z][A-Za-z'-]*$/.test(word);
  const [dict, vi] = await Promise.allSettled([
    single ? lookupDictionary(word.toLowerCase()) : Promise.resolve({}),
    translateVi(word),
  ]);
  return {
    ...(dict.status === 'fulfilled' ? dict.value : {}),
    meaningVi: vi.status === 'fulfilled' ? vi.value.meaningVi : '',
    meanings: vi.status === 'fulfilled' ? vi.value.meanings : [],
    error:
      dict.status === 'rejected' && vi.status === 'rejected'
        ? 'Không tra được nghĩa (mất mạng?). Bạn có thể tự nhập.'
        : '',
  };
}
