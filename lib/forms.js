// Recognise inflected forms of the same English word (run / runs / running / ran), so a
// word already in the notebook is not saved again under another form.
// Pure functions (no chrome.* calls), so they can be tested in Node.

export const norm = (s) => (s || '').trim().toLowerCase();

const IRREGULAR = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
  has: 'have', had: 'have', having: 'have', does: 'do', did: 'do', done: 'do',
  went: 'go', gone: 'go', goes: 'go', ran: 'run', came: 'come', saw: 'see', seen: 'see',
  took: 'take', taken: 'take', gave: 'give', given: 'give', made: 'make', got: 'get', gotten: 'get',
  knew: 'know', known: 'know', thought: 'think', brought: 'bring', bought: 'buy', caught: 'catch',
  taught: 'teach', sought: 'seek', fought: 'fight', found: 'find', told: 'tell', sold: 'sell',
  said: 'say', paid: 'pay', laid: 'lay', left: 'leave', felt: 'feel', kept: 'keep', slept: 'sleep',
  meant: 'mean', met: 'meet', led: 'lead', fed: 'feed', held: 'hold', stood: 'stand',
  understood: 'understand', began: 'begin', begun: 'begin', wrote: 'write', written: 'write',
  rode: 'ride', ridden: 'ride', drove: 'drive', driven: 'drive', rose: 'rise', risen: 'rise',
  spoke: 'speak', spoken: 'speak', broke: 'break', broken: 'break', chose: 'choose', chosen: 'choose',
  froze: 'freeze', frozen: 'freeze', stole: 'steal', stolen: 'steal', woke: 'wake', woken: 'wake',
  wore: 'wear', worn: 'wear', tore: 'tear', torn: 'tear', bore: 'bear', borne: 'bear',
  swore: 'swear', sworn: 'swear', ate: 'eat', eaten: 'eat', fell: 'fall', fallen: 'fall',
  forgot: 'forget', forgotten: 'forget', hid: 'hide', hidden: 'hide', bit: 'bite', bitten: 'bite',
  flew: 'fly', flown: 'fly', drew: 'draw', drawn: 'draw', grew: 'grow', grown: 'grow',
  threw: 'throw', thrown: 'throw', blew: 'blow', blown: 'blow', shook: 'shake', shaken: 'shake',
  sang: 'sing', sung: 'sing', rang: 'ring', rung: 'ring', drank: 'drink', drunk: 'drink',
  swam: 'swim', swum: 'swim', sank: 'sink', sunk: 'sink', won: 'win', sat: 'sit', lost: 'lose',
  sent: 'send', spent: 'spend', built: 'build', lent: 'lend', bent: 'bend', dealt: 'deal',
  heard: 'hear', ground: 'grind', bound: 'bind', wound: 'wind', struck: 'strike', stuck: 'stick',
  hung: 'hang', dug: 'dig', fled: 'flee', lay: 'lie', lain: 'lie',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad', more: 'many', most: 'many',
  less: 'little', least: 'little', further: 'far', farther: 'far',
  children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth',
  mice: 'mouse', geese: 'goose', lives: 'life', wives: 'wife', knives: 'knife', leaves: 'leaf',
  halves: 'half', wolves: 'wolf', shelves: 'shelf', selves: 'self', thieves: 'thief',
  analyses: 'analysis', crises: 'crisis', theses: 'thesis', criteria: 'criterion', phenomena: 'phenomenon',
};

// Words whose ending only looks like an inflection.
const NOT_INFLECTED = new Set([
  'news', 'series', 'species', 'always', 'perhaps', 'besides', 'whereas', 'sometimes', 'nowadays',
  'physics', 'mathematics', 'economics', 'politics', 'ethics', 'lens', 'bias', 'chaos', 'canvas',
  'evening', 'morning', 'building', 'meaning', 'feeling', 'ceiling', 'wedding', 'pudding', 'during',
  'nothing', 'something', 'anything', 'everything', 'string', 'spring', 'thing', 'king', 'ring',
  'wing', 'sing', 'bring', 'swing', 'sting', 'cling', 'fling', 'sling', 'ding', 'darling',
  'seed', 'need', 'feed', 'speed', 'bleed', 'breed', 'greed', 'weed', 'deed', 'indeed', 'heed',
  'red', 'bed', 'shed', 'sled', 'hundred', 'naked', 'wicked', 'sacred', 'rugged', 'ragged',
  'kindred', 'hatred', 'creed', 'steed', 'tweed', 'reed', 'proceed', 'succeed', 'exceed',
]);

const VOWEL = /[aeiouy]/;
const ok = (stem) => stem.length >= 3 && VOWEL.test(stem);

// Candidate base forms of a single word, always including the word itself.
export function baseForms(word) {
  const w = norm(word);
  const out = new Set([w]);
  if (IRREGULAR[w]) return out.add(IRREGULAR[w]);
  if (!/^[a-z][a-z'-]*$/.test(w) || NOT_INFLECTED.has(w)) return out;
  const add = (s) => { if (ok(s)) out.add(s); };
  const undouble = (s) => { if (/([b-df-hj-np-tv-z])\1$/.test(s) && !/(ll|ss|ff|zz)$/.test(s)) add(s.slice(0, -1)); };
  let m;
  if ((m = /^(.+)ies$/.exec(w))) add(m[1] + 'y');
  else if ((m = /^(.+)ves$/.exec(w))) { add(m[1] + 'f'); add(m[1] + 'fe'); }
  else if ((m = /^(.+(?:s|x|z|ch|sh|o))es$/.exec(w))) { add(m[1]); add(m[1] + 'e'); }
  else if ((m = /^(.+[^siu'])s$/.exec(w))) add(m[1]);
  if ((m = /^(.+)ied$/.exec(w))) add(m[1] + 'y');
  else if ((m = /^(.+)ed$/.exec(w))) { add(m[1]); add(m[1] + 'e'); undouble(m[1]); }
  if ((m = /^(.+)ying$/.exec(w))) { add(m[1] + 'y'); add(m[1] + 'ie'); }
  else if ((m = /^(.+)ing$/.exec(w))) { add(m[1]); add(m[1] + 'e'); undouble(m[1]); }
  if ((m = /^(.+)i(?:er|est)$/.exec(w))) add(m[1] + 'y');
  else if ((m = /^(.+)est$/.exec(w))) { add(m[1]); add(m[1] + 'e'); undouble(m[1]); }
  return out;
}

// True when a and b are the same word or inflections of the same word.
// Phrases (several words) only match exactly.
export function sameWord(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (/\s/.test(x) || /\s/.test(y)) return false;
  const fx = baseForms(x);
  for (const f of baseForms(y)) if (fx.has(f)) return true;
  return false;
}

// The saved entry for `word`: an exact match first, otherwise an inflection of it.
export function findSame(words, word) {
  const n = norm(word);
  if (!n) return null;
  return words.find((w) => norm(w.word) === n) || words.find((w) => sameWord(w.word, n)) || null;
}

// Groups (arrays of 2+ entries) of saved words that are the same word in different forms.
export function findDuplicateGroups(words) {
  const seen = new Set();
  const groups = [];
  for (let i = 0; i < words.length; i++) {
    if (seen.has(i)) continue;
    const group = [words[i]];
    for (let j = i + 1; j < words.length; j++) {
      if (!seen.has(j) && group.some((g) => sameWord(g.word, words[j].word))) {
        group.push(words[j]);
        seen.add(j);
      }
    }
    if (group.length > 1) groups.push(group);
  }
  return groups;
}

const FILL = ['phonetic', 'partOfSpeech', 'definitionEn', 'meaningVi', 'example', 'audio',
  'context', 'sourceUrl', 'sourceTitle'];

// Combine a duplicate group into one entry: keep the shortest form (usually the base word),
// fill its empty fields from the others, join different notes, keep the furthest review.
// Returns { keep, patch, drop } where drop are the ids to delete.
export function mergeGroup(group) {
  const sorted = [...group].sort((a, b) => a.word.length - b.word.length || (a.createdAt || 0) - (b.createdAt || 0));
  const [keep, ...rest] = sorted;
  const patch = {};
  for (const k of FILL) {
    if (!keep[k]) {
      const v = rest.find((w) => w[k])?.[k];
      if (v) patch[k] = v;
    }
  }
  if (!(keep.meanings?.length)) {
    const m = rest.find((w) => w.meanings?.length)?.meanings;
    if (m) patch.meanings = m;
  }
  const notes = [...new Set(sorted.map((w) => (w.note || '').trim()).filter(Boolean))];
  if (notes.length > 1 || (notes.length && notes[0] !== (keep.note || '').trim())) patch.note = notes.join('\n');
  const best = sorted.reduce((a, b) => ((b.review?.box || 1) > (a.review?.box || 1) ? b : a));
  if (best !== keep && best.review) patch.review = best.review;
  const created = Math.min(...sorted.map((w) => w.createdAt || Infinity));
  if (Number.isFinite(created) && created !== keep.createdAt) patch.createdAt = created;
  return { keep, patch, drop: rest.map((w) => w.id) };
}
