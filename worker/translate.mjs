/**
 * Traduction de textes avec Workers AI (modèle m2m100).
 * Module partagé par le worker (binding `env.AI`) et le proxy de dev (API REST Cloudflare).
 *
 * Le modèle travaille sur des textes courts : on découpe en paragraphes puis en phrases
 * (≤ MAX_CHUNK_LENGTH caractères), on traduit chaque morceau et on recolle le tout
 * en conservant les sauts de ligne d'origine.
 */

export const TRANSLATION_MODEL = '@cf/meta/m2m100-1.2b';
export const MAX_TEXT_LENGTH = 20000;
const MAX_CHUNK_LENGTH = 900;
const CONCURRENCY = 4;
const LANGUAGE_PATTERN = /^[a-z]{2,3}$/;

/** Coupe un paragraphe trop long sur les fins de phrase, puis sur les espaces. */
function splitLongParagraph(paragraph) {
  const sentences = paragraph.match(/[^.!?…]+(?:[.!?…]+["'»”)\]]*\s*|$)/g) ?? [paragraph];
  const chunks = [];
  let current = '';
  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };

  for (const sentence of sentences) {
    if (sentence.length > MAX_CHUNK_LENGTH) {
      flush();
      // Phrase géante (sans ponctuation) : découpe sur les espaces.
      let rest = sentence;
      while (rest.length > MAX_CHUNK_LENGTH) {
        const cut = rest.lastIndexOf(' ', MAX_CHUNK_LENGTH);
        const index = cut > MAX_CHUNK_LENGTH / 2 ? cut : MAX_CHUNK_LENGTH;
        chunks.push(rest.slice(0, index).trim());
        rest = rest.slice(index);
      }
      current = rest;
    } else if ((current + sentence).length > MAX_CHUNK_LENGTH) {
      flush();
      current = sentence;
    } else {
      current += sentence;
    }
  }
  flush();
  return chunks;
}

/**
 * Découpe le texte en segments : { text, translate } où les séparateurs
 * (sauts de ligne) sont conservés tels quels et non traduits.
 */
export function splitForTranslation(text) {
  const segments = [];
  for (const part of text.split(/(\n+)/)) {
    if (!part) continue;
    if (/^\n+$/.test(part) || !part.trim()) {
      segments.push({ text: part, translate: false });
    } else if (part.length <= MAX_CHUNK_LENGTH) {
      segments.push({ text: part.trim(), translate: true });
    } else {
      splitLongParagraph(part).forEach((chunk, index) => {
        if (index > 0) segments.push({ text: ' ', translate: false });
        segments.push({ text: chunk, translate: true });
      });
    }
  }
  return segments;
}

/** Exécute `worker` sur chaque élément avec au plus `limit` appels en parallèle. */
async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * @param {(input: object) => Promise<{ translated_text?: string }>} runModel
 * @param {{ text: string, source: string, target: string }} params
 */
export async function translateText(runModel, { text, source, target }) {
  if (source === target) return text;
  const segments = splitForTranslation(text);
  const translated = await mapWithConcurrency(segments, CONCURRENCY, async (segment) => {
    if (!segment.translate) return segment.text;
    const result = await runModel({ text: segment.text, source_lang: source, target_lang: target });
    const output = result?.translated_text;
    if (typeof output !== 'string') throw new Error('Unexpected translation response');
    return output;
  });
  return translated.join('');
}

/** Valide le corps JSON d'une requête de traduction. Renvoie { error } ou les paramètres. */
export function parseTranslateBody(body) {
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const source = String(body?.source ?? '').toLowerCase();
  const target = String(body?.target ?? '').toLowerCase();
  if (!text) return { error: 'Missing text' };
  if (text.length > MAX_TEXT_LENGTH) return { error: `Text too long (max ${MAX_TEXT_LENGTH} characters)` };
  if (!LANGUAGE_PATTERN.test(source) || !LANGUAGE_PATTERN.test(target)) {
    return { error: 'Invalid language code' };
  }
  return { text, source, target };
}

/** Clé de cache stable (SHA-256) pour une traduction donnée. */
export async function translationCacheKey({ text, source, target }) {
  const data = new TextEncoder().encode(`${TRANSLATION_MODEL}|${source}|${target}|${text}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
