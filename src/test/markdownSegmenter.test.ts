import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { cleanMarkdown, segment, segmentIndexAt } from '../markdownSegmenter';

const texts = (src: string, opts = {}) => segment(src, opts).map((s) => s.text);
const raws = (src: string, opts = {}) => segment(src, opts).map((s) => src.slice(s.start, s.end));

test('splits a paragraph into sentences with exact source ranges', () => {
  const src = 'First sentence here. Second one!\nStill second? Third.';
  assert.deepEqual(texts(src), ['First sentence here.', 'Second one!', 'Still second?', 'Third.']);
  assert.deepEqual(raws(src), ['First sentence here.', 'Second one!', 'Still second?', 'Third.']);
});

test('joins soft-wrapped lines into one sentence', () => {
  const src = 'This sentence is\nwrapped across lines.';
  assert.deepEqual(texts(src), ['This sentence is wrapped across lines.']);
  assert.deepEqual(raws(src), [src]);
});

test('headings: ATX and setext', () => {
  const src = '# Title ##\n\nSub\n===\n\nBody.';
  assert.deepEqual(texts(src), ['Title', 'Sub', 'Body.']);
  assert.equal(raws(src)[0], 'Title ##');
});

test('lists, task lists and nested items', () => {
  const src = '- one\n- [x] two done\n  1. nested item\n* three';
  assert.deepEqual(texts(src), ['one', 'two done', 'nested item', 'three']);
  assert.deepEqual(raws(src), ['one', 'two done', 'nested item', 'three']);
});

test('numbered list markers are not read as sentences', () => {
  assert.deepEqual(texts('1. First item. More.\n2. Second item'), ['First item.', 'More.', 'Second item']);
});

test('links, images, emphasis, inline code', () => {
  const src = 'See [the docs](https://example.com/a(b)) and ![a cat](cat.png). Use `npm i` **now** _please_ ~~not~~.';
  assert.deepEqual(texts(src), ['See the docs and a cat.', 'Use npm i now please not.']);
});

test('bare urls and snake_case', () => {
  assert.deepEqual(texts('Visit https://example.com/x for my_var_name.'), ['Visit link for my_var_name.']);
  assert.deepEqual(texts('Go to https://example.com. Then stop.'), ['Go to link.', 'Then stop.']);
});

test('punctuation inside inline code does not split sentences', () => {
  assert.deepEqual(texts('Run `a.b()`. Next one.'), ['Run a.b().', 'Next one.']);
});

test('code blocks: smart (default), announce, skip, read', () => {
  const src = 'Before.\n\n```python\nprint("hi")\nx = 1\n```\n\nAfter.';
  assert.deepEqual(texts(src), ['Before.', 'Python code, 2 lines.', 'After.']);
  assert.equal(raws(src)[1], '```python\nprint("hi")\nx = 1\n```');
  assert.deepEqual(texts(src, { codeBlocks: 'announce' }), ['Before.', 'Python code, 2 lines.', 'After.']);
  assert.deepEqual(texts(src, { codeBlocks: 'skip' }), ['Before.', 'After.']);
  assert.deepEqual(texts(src, { codeBlocks: 'read' }), ['Before.', 'print("hi")', 'x = 1', 'After.']);
});

test('announcements name the language and count lines', () => {
  const one = (fence: string, body: string, opts = {}) => texts('```' + fence + '\n' + body + '\n```', opts);
  assert.deepEqual(one('ts', 'const a = 1;'), ['TypeScript code, 1 line.']);
  assert.deepEqual(one('js', 'a()\n\nb()\nc()'), ['JavaScript code, 3 lines.']); // blank lines don't count
  assert.deepEqual(one('{.rust title="x"}', 'fn main() {}'), ['Rust code, 1 line.']);
  assert.deepEqual(one('mermaid', 'graph TD; A-->B'), ['Mermaid diagram.']);
  assert.deepEqual(one('elm', 'main = text "hi"'), ['elm code, 1 line.']);
  assert.deepEqual(one('constructor', 'x'), ['constructor code, 1 line.']);
  assert.deepEqual(one('bash', 'a\nb\nc'), ['Shell commands, 3 lines.']);
  assert.deepEqual(one('bash', 'echo "$(cat ${FILE})" | grep -v "[x]"', { codeBlocks: 'smart' }), ['Shell command.']);
  assert.deepEqual(one('', 'a\nb\nc'), ['Code block, 3 lines.']);
  assert.deepEqual(texts('```js\n\n```'), []); // empty block: nothing to say
});

test('smart mode reads short commands, without the prompt', () => {
  assert.deepEqual(texts('Install:\n\n```bash\n$ npm install md-read-aloud\n```'), ['Install:', 'npm install md-read-aloud']);
  assert.deepEqual(texts('```sh\ncd ~/project && npm test\ngit push\n```'), ['cd ~/project && npm test', 'git push']);
  assert.deepEqual(texts('```\nHello world\n```'), ['Hello world']);
  // three lines, or a programming language, or a long line: announced
  assert.deepEqual(texts('```sh\na\nb\nc\n```'), ['Shell commands, 3 lines.']);
  assert.deepEqual(texts('```js\nnpm()\n```'), ['JavaScript code, 1 line.']);
  assert.deepEqual(texts('```sh\n' + 'x'.repeat(81) + '\n```'), ['Shell command.']);
  const segs = segment('```sh\n$ git push\n```');
  assert.equal('```sh\n$ git push\n```'.slice(segs[0].start, segs[0].end), '$ git push');
});

test('unclosed fence runs to end of document', () => {
  assert.deepEqual(texts('Hi.\n\n```js\ncode'), ['Hi.', 'JavaScript code, 1 line.']);
});

test('indented code block, but not list continuation', () => {
  assert.deepEqual(texts('Para.\n\n    code(here);\n    more();\n    end();\n\nEnd.'), ['Para.', 'Code block, 3 lines.', 'End.']);
  assert.deepEqual(texts('- item\n\n    continued paragraph.'), ['item', 'continued paragraph.']);
});

test('front matter, comments, thematic breaks and link definitions are skipped', () => {
  const src = '---\ntitle: x\n---\n\n<!-- hidden -->\nVisible.\n\n---\n\n[ref]: https://x.y\n\nEnd.';
  assert.deepEqual(texts(src), ['Visible.', 'End.']);
});

test('tables are read row by row, delimiter skipped', () => {
  const src = '| Name | Age |\n|------|----:|\n| **Ann** | 30 |\n| Bob | 41 |';
  assert.deepEqual(texts(src), ['Name, Age', 'Ann, 30', 'Bob, 41']);
  assert.equal(raws(src)[1], '| **Ann** | 30 |');
});

test('blockquotes, including multi-line and nested list', () => {
  const src = '> Quoted text\n> continues. Next sentence.\n>\n> - quoted item';
  assert.deepEqual(texts(src), ['Quoted text continues.', 'Next sentence.', 'quoted item']);
});

test('html tags are stripped, img alt is kept, entities decoded', () => {
  assert.deepEqual(texts('<p align="center"><img src="x.png" alt="Logo"></p>\n\nTom &amp; Jerry&#33;'), [
    'Logo',
    'Tom & Jerry!',
  ]);
});

test('CRLF line endings keep offsets right', () => {
  const src = '# Head\r\n\r\nOne. Two.\r\n';
  assert.deepEqual(raws(src), ['Head', 'One.', 'Two.']);
});

test('empty and whitespace-only documents', () => {
  assert.deepEqual(segment(''), []);
  assert.deepEqual(segment('\n\n  \n'), []);
});

test('segmentIndexAt', () => {
  const src = 'Aaa. Bbb.\n\nCcc.';
  const segs = segment(src);
  assert.equal(segmentIndexAt(segs, 0), 0);
  assert.equal(segmentIndexAt(segs, 4), 0); // right after "Aaa."
  assert.equal(segmentIndexAt(segs, 6), 1);
  assert.equal(segmentIndexAt(segs, 10), 2); // blank line -> next sentence
  assert.equal(segmentIndexAt(segs, 999), 2);
  assert.equal(segmentIndexAt([], 0), -1);
});

test('cleanMarkdown handles escapes', () => {
  assert.equal(cleanMarkdown('1\\. not a list \\*star\\*'), '1. not a list *star*');
});

test('very long sentences are split into speakable pieces with exact ranges', () => {
  const sentence = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ') + '.';
  const segs = segment(sentence);
  assert.ok(segs.length > 1);
  for (const s of segs) {
    assert.ok(s.end - s.start <= 300);
    assert.equal(s.text, sentence.slice(s.start, s.end));
  }
  assert.equal(segs.map((s) => s.text).join(' '), sentence);
});

test('hostile input cannot stall the extension host (ReDoS regression)', () => {
  const N = 20000;
  const hostile = [
    '<img alt="'.repeat(N),
    '[a]('.repeat(N),
    '![a]('.repeat(N),
    '__a '.repeat(N),
    '**a '.repeat(N),
    '['.repeat(N) + 'a',
    '<a '.repeat(N),
    'https://'.repeat(N),
    '|' + 'a|'.repeat(N) + '\n|-|-|\n',
    '- - '.repeat(N) + 'x',
    '|' + '-|'.repeat(N) + 'x',
  ];
  for (const src of hostile) {
    const t = Date.now();
    segment(src);
    const ms = Date.now() - t;
    assert.ok(ms < 1500, `${JSON.stringify(src.slice(0, 12))}… took ${ms} ms`);
  }
});

test('script and style contents are never spoken; tags do not split sentences', () => {
  const src = 'Intro.\n\n<script>alert("x"). evil()</script>\n<style>\n.a { color: red }\n</style>\n\nSee <a href="https://x.y/a.b">this</a> now. Done.';
  assert.deepEqual(texts(src), ['Intro.', 'See this now.', 'Done.']);
  assert.deepEqual(texts('Inline <script>bad()</script> text.'), ['Inline text.']);
});
