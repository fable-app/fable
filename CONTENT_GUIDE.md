# Content guide

Stories come from Project Gutenberg as plain text. A script splits each book into
sentences, a translator (Claude, in a coding session) writes one English line per
sentence, and a build step checks the pairs and writes the JSON the app ships.
There is no translation API and no API key.

```
content/books.json → npm run content fetch → content/<id>/NN.de.txt
                     translate             → content/<id>/NN.en.txt
                     npm run content build → packages/core/src/data/stories/*.json
```

## 1. Choose a book

Project Gutenberg publishes its
[most downloaded German books](https://www.gutenberg.org/browse/scores/top-de.php).

Check copyright before adding one. Project Gutenberg only clears books for the
United States, and the app is distributed worldwide. In the EU a text is protected
until the end of the 70th year after the author's death, and a translation has its
own term, counted from the translator's death. Both must have expired. For example,
Hermann Hesse died in 1962, so his books are on the list but can't be used until 2033.

The script removes the Project Gutenberg header and licence. Their
[licence](https://www.gutenberg.org/policy/license.html) requires this if the text is
changed or the name is not used under their trademark terms.

## 2. Add it to `content/books.json`

```json
{
  "id": "die-verwandlung",
  "gutenberg": 22367,
  "titleGerman": "Die Verwandlung",
  "titleEnglish": "The Metamorphosis",
  "author": "Franz Kafka",
  "difficulty": "C1",
  "chapterPattern": "^I{1,3}\\.$",
  "start": "I.",
  "end": "first words of the last paragraph to keep"
}
```

| Field | Meaning |
| --- | --- |
| `gutenberg` | The ebook number in the book's Project Gutenberg URL |
| `chapterPattern` | Regular expression matching chapter headings. Leave out for a single story |
| `start`, `end` | First words of the first and last paragraphs to keep, to cut title pages and notes. Optional |

## 3. Fetch

```bash
npm run content fetch die-verwandlung
```

This downloads the book from Old Dominion University's mirror, one of those
[listed by Project Gutenberg](https://www.gutenberg.org/MIRRORS.ALL). The main site
[blocks scripts](https://www.gutenberg.org/policy/robot_access.html).
Each chapter becomes a file with the title on line 0 and one sentence on each line
after it. Read the result before translating: a wrong `chapterPattern`, `start` or
`end` shows up here. A book that already has translations is not fetched again.

## 4. Translate

For `01.de.txt`, write `01.en.txt`. Each line holds the German line number (starting
at 0), the first two German words, and the English:

```
0|I.|I.
1|Als Gregor|When Gregor Samsa woke one morning from uneasy dreams, he found himself …
```

Translate each sentence so that a learner can match it to the German. Do not merge,
split or skip sentences.

## 5. Build

```bash
npm run content build
```

The build fails if a line is missing, repeated or paired with the wrong sentence, and
leaves that book's app files unchanged. It checks pairing, not translation quality.
Books that are only partly translated are reported and left out of the app.

Tests for the scripts: `npm run content:test`.
