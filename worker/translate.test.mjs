// Tests du module de traduction : node --test worker/translate.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranslateBody, splitForTranslation, translateText, translationCacheKey } from './translate.mjs';

const fakeModel = (calls = []) => async (input) => {
  calls.push(input);
  return { translated_text: `[${input.target_lang}]${input.text}` };
};

test('keeps line breaks and translates each paragraph', async () => {
  const calls = [];
  const result = await translateText(fakeModel(calls), { text: 'Hello.\n\nGreat movie!', source: 'en', target: 'fr' });
  assert.equal(result, '[fr]Hello.\n\n[fr]Great movie!');
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], { text: 'Hello.', source_lang: 'en', target_lang: 'fr' });
});

test('splits long paragraphs into chunks of at most 900 characters', () => {
  const sentence = 'This is a fairly long sentence about the movie. ';
  const segments = splitForTranslation(sentence.repeat(60));
  const chunks = segments.filter((segment) => segment.translate);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.text.length <= 900));
});

test('splits a giant sentence without punctuation on spaces', () => {
  const segments = splitForTranslation('word '.repeat(1000));
  assert.ok(segments.filter((s) => s.translate).every((chunk) => chunk.text.length <= 900));
});

test('returns the text unchanged when source and target are the same', async () => {
  const calls = [];
  assert.equal(await translateText(fakeModel(calls), { text: 'Bonjour', source: 'fr', target: 'fr' }), 'Bonjour');
  assert.equal(calls.length, 0);
});

test('fails when the model returns an unexpected response', async () => {
  await assert.rejects(translateText(async () => ({}), { text: 'Hi', source: 'en', target: 'fr' }));
});

test('validates the request body', () => {
  assert.deepEqual(parseTranslateBody({ text: ' Hi ', source: 'EN', target: 'fr' }), {
    text: 'Hi',
    source: 'en',
    target: 'fr',
  });
  assert.ok(parseTranslateBody({ text: '', source: 'en', target: 'fr' }).error);
  assert.ok(parseTranslateBody({ text: 'Hi', source: 'en-US', target: 'fr' }).error);
  assert.ok(parseTranslateBody({ text: 'x'.repeat(20001), source: 'en', target: 'fr' }).error);
  assert.ok(parseTranslateBody(null).error);
});

test('builds a stable cache key', async () => {
  const a = await translationCacheKey({ text: 'Hi', source: 'en', target: 'fr' });
  assert.equal(a, await translationCacheKey({ text: 'Hi', source: 'en', target: 'fr' }));
  assert.notEqual(a, await translationCacheKey({ text: 'Hi', source: 'en', target: 'es' }));
});
