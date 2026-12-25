/** Pure text functions for the content scripts. No I/O, no dependencies. */

/** Everything between Project Gutenberg's START and END markers. */
export function stripGutenberg(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const start = text.match(/^\*\*\* ?START OF .*\*\*\*$/m);
  const end = text.match(/^\*\*\* ?END OF .*\*\*\*$/m);
  if (!start || !end) throw new Error('Project Gutenberg START/END markers not found');
  return text
    .slice(start.index + start[0].length, end.index)
    .trim()
    .replace(/\n\s*End of (the )?Project Gutenberg[\s\S]{0,200}$/, ''); // older files repeat the marker
}

/** Paragraphs with line breaks joined and plain-text markup (_italic_, =bold=) removed. */
export function paragraphs(text) {
  return text
    .replace(/\[(Illustration|Abbildung)[^\]]*\]/gi, '')
    .replace(/[_=]/g, '')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => /[\p{L}\p{N}]/u.test(p));
}

const ABBREVIATION =
  /(?:^|[\s(»„"])(?:Dr|Hr|Hrn|Fr|Frl|St|Nr|Bd|Kap|bzw|usw|etc|ca|vgl|resp|z\. ?B|d\. ?h|u\. ?s\. ?w|\p{Lu}|\d{1,2})\.$/u;
const segmenter = new Intl.Segmenter('de', { granularity: 'sentence' });

/** Split one paragraph into sentences. Never drops or changes a character other than spaces. */
export function sentences(paragraph) {
  const out = [];
  for (const { segment } of segmenter.segment(paragraph)) {
    const s = segment.trim();
    if (!s) continue;
    const previous = out.at(-1);
    const continues =
      previous !== undefined &&
      // `»Was?« fragte er.`, a stray closing quote, or a split after an abbreviation
      (/^[^\p{L}\p{N}]*\p{Ll}/u.test(s) || !/[\p{L}\p{N}]/u.test(s) || ABBREVIATION.test(previous));
    if (continues) out[out.length - 1] = `${previous} ${s}`;
    else out.push(s);
  }
  return out;
}

const squash = (s) => s.replace(/\s+/g, '');

/**
 * Split a book into chapters: [{ title, sentences }].
 * `start`/`end` are the exact first and last paragraphs to keep (title pages and
 * publisher notes lie outside them). `chapterPattern` matches heading paragraphs.
 */
export function splitBook(text, { titleGerman, start, end, chapterPattern }) {
  let paras = paragraphs(text);
  const find = (needle, from, name) => {
    const i = paras.findIndex((p, n) => n >= from && p.startsWith(needle));
    if (i < 0) throw new Error(`"${name}" paragraph not found: ${needle}`);
    return i;
  };
  const first = start ? find(start, 0, 'start') : 0;
  const last = end ? find(end, first, 'end') : paras.length - 1;
  paras = paras.slice(first, last + 1);

  const heading = chapterPattern && new RegExp(chapterPattern, 'u');
  const chapters = [];
  for (const p of paras) {
    if (heading?.test(p)) chapters.push({ title: p, paras: [] });
    else {
      if (!chapters.length) {
        if (heading) throw new Error(`Text before the first chapter heading: ${p.slice(0, 80)}`);
        chapters.push({ title: titleGerman, paras: [] });
      }
      chapters.at(-1).paras.push(p);
    }
  }
  return chapters.map(({ title, paras: body }) => {
    const list = body.flatMap(sentences);
    if (!list.length) throw new Error(`Chapter "${title}" is empty`);
    if (squash(list.join('')) !== squash(body.join(''))) {
      throw new Error(`Sentence splitting changed the text of "${title}"`);
    }
    return { title, sentences: list };
  });
}

/** The first two words of a German line. Each translation repeats them, so a shifted line cannot pass. */
export const anchor = (german) => german.split(' ').slice(0, 2).join(' ');

/**
 * Pair German lines with translation lines of the form `number|anchor|English`.
 * Returns { pairs, errors }.
 */
export function pair(german, englishText) {
  const errors = [];
  const byNumber = new Map();
  for (const line of englishText.split('\n').filter((l) => l.trim())) {
    const m = line.match(/^(\d+)\|([^|]*)\|(.*)$/);
    if (!m) errors.push(`malformed line: ${line.slice(0, 80)}`);
    else if (byNumber.has(+m[1])) errors.push(`line ${m[1]} is translated twice`);
    else byNumber.set(+m[1], { anchor: m[2], english: m[3].trim() });
  }
  const pairs = german.map((de, n) => {
    const t = byNumber.get(n);
    byNumber.delete(n);
    if (!t?.english) errors.push(`line ${n} has no translation: ${de.slice(0, 60)}`);
    else if (t.anchor !== anchor(de)) {
      errors.push(`line ${n} is mispaired: German starts "${anchor(de)}", translation says "${t.anchor}"`);
    }
    return { german: de, english: t?.english ?? '' };
  });
  for (const n of byNumber.keys()) errors.push(`line ${n} does not exist in the German text`);
  return { pairs, errors };
}

export const countWords = (list) =>
  list.reduce((n, s) => n + s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0);
