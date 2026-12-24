import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { anchor, pair, sentences, splitBook, stripGutenberg } from './lib.mjs';

const script = fileURLToPath(new URL('./index.mjs', import.meta.url));

test('strips the Gutenberg wrapper', () => {
  const raw = '\uFEFFx\r\n*** START OF THE PROJECT GUTENBERG EBOOK A ***\r\n\r\nText.\r\n\r\n*** END OF THE PROJECT GUTENBERG EBOOK A ***\r\nlicence';
  assert.equal(stripGutenberg(raw), 'Text.');
  assert.throws(() => stripGutenberg('no markers'));
});

test('keeps speech tags and abbreviations with their sentence', () => {
  assert.deepEqual(sentences('»Was ist geschehen?« dachte er. Es war kein Traum.'), [
    '»Was ist geschehen?« dachte er.',
    'Es war kein Traum.',
  ]);
  assert.deepEqual(sentences('Dr. Braun kam am 3. Mai. Er blieb.'), ['Dr. Braun kam am 3. Mai.', 'Er blieb.']);
});

test('splits chapters and refuses stray text', () => {
  const text = 'Titelseite\n\nI.\n\nErster Satz. Zweiter\nSatz.\n\nII.\n\nDritter Satz.\n\nNotiz';
  const opts = { titleGerman: 'T', start: 'I.', end: 'Dritter', chapterPattern: '^[IVX]+\\.$' };
  assert.deepEqual(splitBook(text, opts), [
    { title: 'I.', sentences: ['Erster Satz.', 'Zweiter Satz.'] },
    { title: 'II.', sentences: ['Dritter Satz.'] },
  ]);
  assert.throws(() => splitBook(text, { ...opts, start: undefined }), /before the first chapter/);
});

test('rejects dropped, shifted, duplicate and extra translations', () => {
  const de = ['Titel', 'Er kam nach Hause.', 'Sie schlief schon lange.'];
  assert.deepEqual(pair(de, '0|Titel|Title\n1|Er kam|He came home.\n2|Sie schlief|She was asleep.').errors, []);
  assert.match(pair(de, '0|Titel|Title\n1|Er kam|He came home.').errors[0], /line 2 has no translation/);
  assert.match(pair(de, '0|Titel|Title\n1|Sie schlief|She\n2|Er kam|He').errors[0], /mispaired/);
  assert.match(pair(de, '0|Titel|a\n0|Titel|b\n1|Er kam|c\n2|Sie schlief|d').errors[0], /twice/);
  assert.match(pair(de, '0|Titel|a\n1|Er kam|b\n2|Sie schlief|c\n3|X|d').errors[0], /does not exist/);
});

test('build writes a book, and leaves the app untouched when a pair is wrong', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fable-content-'));
  const content = path.join(tmp, 'content');
  const data = path.join(tmp, 'data');
  fs.mkdirSync(path.join(content, 'buch'), { recursive: true });
  fs.mkdirSync(path.join(data, 'stories'), { recursive: true });
  const write = (f, v) => fs.writeFileSync(path.join(tmp, f), typeof v === 'string' ? v : JSON.stringify(v));
  write('data/manifest.json', { version: '1.0.0', lastUpdated: '', stories: [] });
  write('content/books.json', [{ id: 'buch', titleGerman: 'Buch', titleEnglish: 'Book', author: 'A', difficulty: 'B1' }]);
  for (const [n, title] of [['01', 'Eins'], ['02', 'Zwei']]) {
    write(`content/buch/${n}.de.txt`, `${title}\nEr kam an.\nSie ging.\n`);
    write(`content/buch/${n}.en.txt`, `0|${title}|T${n}\n1|Er kam|He arrived.\n2|Sie ging.|She left.\n`);
  }
  assert.equal(anchor('Sie ging.'), 'Sie ging.');
  const env = { ...process.env, FABLE_CONTENT_DIR: content, FABLE_DATA_DIR: data };
  execFileSync(process.execPath, [script, 'build'], { env });
  const read = (f) => JSON.parse(fs.readFileSync(path.join(data, f), 'utf8'));
  assert.equal(read('manifest.json').stories[0].chapterCount, 2);
  assert.deepEqual(read('stories/buch-ch2.json').sentences[1], { id: 2, german: 'Sie ging.', english: 'She left.' });
  assert.match(fs.readFileSync(path.join(data, 'stories.generated.ts'), 'utf8'), /'buch-ch1': s\d/);

  const good = read('stories/buch-ch1.json');
  write('content/buch/01.en.txt', '0|Eins|One\n1|Sie ging.|She left.\n2|Er kam|He arrived.\n');
  const bad = spawnSync(process.execPath, [script, 'build'], { env, encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /mispaired/);
  assert.deepEqual(read('stories/buch-ch1.json'), good);
  fs.rmSync(tmp, { recursive: true });
});

test('the older closing line is removed with the footer', () => {
  const raw = '*** START OF X ***\nText.\n\nEnd of Project Gutenberg\'s X, by Y\n\n*** END OF X ***';
  assert.equal(stripGutenberg(raw), 'Text.');
});
