import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREVIEW_LIMIT, normalizeMeanings, parseGoogleMeanings, meaningsToText, meaningsFromText,
} from '../lib/meanings.js';

test('preview limit is 3', () => assert.equal(PREVIEW_LIMIT, 3));

test('parseGoogleMeanings reads data[1] entries in order', () => {
  const data = [
    [['bảo tồn', 'preserve']],
    [
      ['noun', ['khu đất', 'mứt'], [['x', ['a']]], 'preserve', 1],
      ['verb', ['giử gìn', 'làm mứt'], []],
    ],
  ];
  assert.deepEqual(parseGoogleMeanings(data), [
    { pos: 'noun', terms: ['khu đất', 'mứt'] },
    { pos: 'verb', terms: ['giử gìn', 'làm mứt'] },
  ]);
});

test('parseGoogleMeanings is defensive', () => {
  assert.deepEqual(parseGoogleMeanings(null), []);
  assert.deepEqual(parseGoogleMeanings(undefined), []);
  assert.deepEqual(parseGoogleMeanings('x'), []);
  assert.deepEqual(parseGoogleMeanings([[['a']]]), []);
  assert.deepEqual(parseGoogleMeanings([[], null]), []);
  assert.deepEqual(parseGoogleMeanings([[], 'str']), []);
  assert.deepEqual(parseGoogleMeanings([[], [null, 5, [], ['noun'], ['noun', 'x'], ['noun', [null, '', ' ']]]]), []);
  assert.deepEqual(parseGoogleMeanings([[], [[null, ['a']]]]), [{ pos: '', terms: ['a'] }]);
});

test('normalizeMeanings cleans bad values', () => {
  assert.deepEqual(normalizeMeanings(undefined), []);
  assert.deepEqual(normalizeMeanings('verb: a'), []);
  assert.deepEqual(normalizeMeanings({}), []);
  assert.deepEqual(normalizeMeanings([null, 3, 'x', { pos: 'n' }, { pos: 'n', terms: 'a' }]), []);
  assert.deepEqual(
    normalizeMeanings([{ pos: ' verb ', terms: [' a ', 'a', '', '  ', 5, null, 'b'] }, { pos: 'noun', terms: [] }]),
    [{ pos: 'verb', terms: ['a', 'b'] }]
  );
  assert.deepEqual(normalizeMeanings([{ pos: 7, terms: ['a'] }]), [{ pos: '', terms: ['a'] }]);
});

test('meaningsToText / meaningsFromText', () => {
  const m = [{ pos: 'verb', terms: ['giử gìn', 'làm mứt'] }, { pos: 'noun', terms: ['mứt'] }];
  assert.equal(meaningsToText(m), 'verb: giử gìn, làm mứt\nnoun: mứt');
  assert.equal(meaningsToText(null), '');
  assert.deepEqual(meaningsFromText(meaningsToText(m)), m);
});

test('meaningsFromText parsing rules', () => {
  assert.deepEqual(meaningsFromText(''), []);
  assert.deepEqual(meaningsFromText(null), []);
  assert.deepEqual(meaningsFromText('\n  \n verb : , ,\n'), []);
  assert.deepEqual(meaningsFromText('a, b'), [{ pos: '', terms: ['a', 'b'] }]);
  assert.deepEqual(meaningsFromText('verb: a: b, c'), [{ pos: 'verb', terms: ['a: b', 'c'] }]);
  assert.deepEqual(
    meaningsFromText('verb: a\r\nnoun: b\n\nverb: c, a'),
    [{ pos: 'verb', terms: ['a', 'c'] }, { pos: 'noun', terms: ['b'] }]
  );
});

test('round trip keeps a colon inside a term when there is no pos', () => {
  const m = [{ pos: '', terms: ['a: b', 'c'] }];
  assert.deepEqual(meaningsFromText(meaningsToText(m)), m);
});

test('decomposed Vietnamese accents from Google are composed (NFC)', () => {
  const data = [[['chạy']], [['verb', ['trốn'.normalize('NFD'), 'trốn']]]];
  assert.deepEqual(parseGoogleMeanings(data), [{ pos: 'verb', terms: ['trốn'.normalize('NFC')] }]);
});
