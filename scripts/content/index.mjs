#!/usr/bin/env node
/**
 * Story content, from Project Gutenberg to the app. See CONTENT_GUIDE.md.
 *
 *   npm run content fetch [id]    download books in content/books.json and split them into sentences
 *   npm run content build         check translations and write the app's story files
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countWords, pair, splitBook, stripGutenberg } from './lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const contentDir = process.env.FABLE_CONTENT_DIR ?? path.join(root, 'content');
const dataDir = process.env.FABLE_DATA_DIR ?? path.join(root, 'packages/core/src/data');
const storiesDir = path.join(dataDir, 'stories');

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
const books = () => readJson(path.join(contentDir, 'books.json'));

// gutenberg.org blocks scripts and points them to its listed mirrors. This is one of them.
const mirror = 'https://mirror.cs.odu.edu/gutenberg-epub';

async function download(id) {
  const url = `${mirror}/${id}/pg${id}.txt`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

async function fetchBooks(only) {
  const selected = books().filter((b) => !only || b.id === only);
  if (!selected.length) throw new Error(only ? `No book "${only}" in content/books.json` : 'content/books.json is empty');
  for (const book of selected) {
    const dir = path.join(contentDir, book.id);
    if (fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.endsWith('.en.txt'))) {
      console.log(`${book.id}: already has translations, skipped`);
      continue;
    }
    const chapters = splitBook(stripGutenberg(await download(book.gutenberg)), book);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    chapters.forEach((c, i) => {
      const file = path.join(dir, `${String(i + 1).padStart(2, '0')}.de.txt`);
      fs.writeFileSync(file, `${[c.title, ...c.sentences].join('\n')}\n`);
    });
    const all = chapters.flatMap((c) => c.sentences);
    console.log(`${book.id}: ${chapters.length} chapters, ${all.length} sentences, ${countWords(all)} words`);
    await new Promise((r) => setTimeout(r, 2000)); // the delay Project Gutenberg asks for
  }
}

/** Plain text files write dashes as `--`. */
const dashes = (s) => s.replace(/--/g, '–');

/** Load and check one book. Line 0 of each file is the chapter title. */
function loadBook(book) {
  const dir = path.join(contentDir, book.id);
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.de.txt')).sort() : [];
  if (!files.length) return { errors: ['not fetched yet'], pending: true };
  const errors = [];
  let translated = 0;
  const chapters = files.map((file) => {
    const german = fs.readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n');
    const enFile = path.join(dir, file.replace('.de.', '.en.'));
    if (!fs.existsSync(enFile)) return null;
    translated++;
    const result = pair(german, fs.readFileSync(enFile, 'utf8'));
    errors.push(...result.errors.map((e) => `${path.basename(enFile)}: ${e}`));
    return result.pairs.map((p) => ({ german: dashes(p.german), english: dashes(p.english) }));
  });
  if (!errors.length && translated < files.length) {
    return { errors: [`${translated} of ${files.length} chapters translated`], pending: true };
  }
  return { chapters, errors, pending: false };
}

function writeBook(book, chapters) {
  const { titleGerman, titleEnglish, author, difficulty } = book;
  const story = (id, [title, ...body], extra) => ({
    id,
    titleGerman: title.german.replace(/\.$/, ''),
    titleEnglish: title.english.replace(/\.$/, ''),
    author,
    wordCount: countWords(body.map((s) => s.german)),
    difficulty,
    sentences: body.map((s, i) => ({ id: i + 1, ...s })),
    ...extra,
  });
  const stale = new RegExp(`^${book.id}(-ch\\d+)?\\.json$`);
  for (const f of fs.readdirSync(storiesDir)) if (stale.test(f)) fs.rmSync(path.join(storiesDir, f));

  if (chapters.length === 1) {
    const s = story(book.id, chapters[0], {});
    s.titleGerman = titleGerman;
    s.titleEnglish = titleEnglish;
    writeJson(path.join(storiesDir, `${book.id}.json`), s);
    const { sentences, ...meta } = s;
    return { ...meta, sentenceCount: sentences.length };
  }
  const stories = chapters.map((c, i) =>
    story(`${book.id}-ch${i + 1}`, c, { bookId: book.id, chapterNumber: i + 1 }),
  );
  for (const s of stories) writeJson(path.join(storiesDir, `${s.id}.json`), s);
  const meta = {
    id: book.id,
    titleGerman,
    titleEnglish,
    author,
    wordCount: stories.reduce((n, s) => n + s.wordCount, 0),
    difficulty,
    sentenceCount: stories.reduce((n, s) => n + s.sentences.length, 0),
    isMultiChapter: true,
    chapterCount: stories.length,
    chapters: stories.map((s) => ({
      id: s.id,
      chapterNumber: s.chapterNumber,
      titleGerman: s.titleGerman,
      titleEnglish: s.titleEnglish,
      wordCount: s.wordCount,
      sentenceCount: s.sentences.length,
    })),
  };
  writeJson(path.join(storiesDir, `${book.id}.json`), meta);
  return meta;
}

/** Metro needs static imports, so the list of story files is generated. */
function writeRegistry() {
  const ids = fs.readdirSync(storiesDir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  const lines = [
    '// Generated by `npm run content build`. Do not edit.',
    "import type { Story } from '../types';",
    ...ids.map((id, i) => `import s${i} from './stories/${id}.json';`),
    '',
    'export const storyFiles = {',
    ...ids.map((id, i) => `  '${id}': s${i},`),
    '} as unknown as Record<string, Story>;',
    '',
  ];
  fs.writeFileSync(path.join(dataDir, 'stories.generated.ts'), lines.join('\n'));
}

function build() {
  const manifestFile = path.join(dataDir, 'manifest.json');
  const manifest = readJson(manifestFile);
  const before = JSON.stringify(manifest.stories);
  let failed = false;
  for (const book of books()) {
    const { chapters, errors, pending } = loadBook(book);
    if (errors.length) {
      failed ||= !pending;
      console.log(`${pending ? '…' : '✗'} ${book.id}`);
      for (const e of errors.slice(0, 20)) console.log(`    ${e}`);
      if (errors.length > 20) console.log(`    and ${errors.length - 20} more`);
      continue;
    }
    const meta = writeBook(book, chapters);
    const at = manifest.stories.findIndex((s) => s.id === book.id);
    if (at < 0) manifest.stories.push(meta);
    else manifest.stories[at] = meta;
    console.log(`✓ ${book.id}: ${meta.sentenceCount} sentence pairs`);
  }
  if (JSON.stringify(manifest.stories) !== before) {
    manifest.lastUpdated = new Date().toISOString();
    writeJson(manifestFile, manifest);
  }
  writeRegistry();
  if (failed) process.exitCode = 1;
}

const [command, arg] = process.argv.slice(2);
const commands = { fetch: () => fetchBooks(arg), build };
if (!Object.hasOwn(commands, command ?? '')) {
  console.error('Usage: npm run content <fetch [id] | build>');
  process.exit(1);
}
try {
  await commands[command]();
} catch (error) {
  console.error(error.cause ? `${error.message}: ${error.cause.message}` : error.message);
  process.exit(1);
}
