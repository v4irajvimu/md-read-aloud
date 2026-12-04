/**
 * Turns markdown source into a list of speakable sentences, each mapped back to
 * its source range so the editor can highlight what is being read.
 *
 * This module must not import `vscode` so it can be unit-tested with plain Node.
 */

export interface Segment {
  /** Cleaned, speakable text. */
  text: string;
  /** Start offset (inclusive) in the source. */
  start: number;
  /** End offset (exclusive) in the source. */
  end: number;
}

/**
 * How code blocks are spoken:
 * - `skip`: left out.
 * - `announce`: described, e.g. "JavaScript code, 12 lines."
 * - `smart`: short shell commands / plain text (1–2 short lines) are read, the rest announced.
 * - `read`: every line is read.
 */
export type CodeBlockMode = 'skip' | 'announce' | 'smart' | 'read';

export interface SegmentOptions {
  codeBlocks?: CodeBlockMode;
  locale?: string;
}

interface Line {
  text: string;
  start: number;
  end: number; // exclusive, excludes the line break
}

type Block =
  | { kind: 'text'; start: number; contentStart: number; end: number; quote?: boolean }
  | { kind: 'row'; start: number; end: number; raw: string }
  | { kind: 'fixed'; start: number; end: number; text: string };

const BLANK = /^\s*$/;
const FENCE = /^(\s{0,3})(`{3,}|~{3,})\s*([^\s`]*)/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])([ \t]+(\[[ xX]\][ \t]+)?|$)/;
const HEADING = /^\s{0,3}#{1,6}(?:[ \t]+|$)/;
const SETEXT_UNDERLINE = /^\s{0,3}(=+|-+)\s*$/;
const LINK_REF_DEF = /^\s{0,3}\[[^\]]+\]:\s*\S/;
const INDENTED = /^( {4}|\t)/;
const HAS_WORD = /[\p{L}\p{N}]/u;

export function splitLines(src: string): Line[] {
  const lines: Line[] = [];
  let pos = 0;
  for (;;) {
    let nl = src.indexOf('\n', pos);
    if (nl === -1) {
      nl = src.length;
    }
    let end = nl;
    if (end > pos && src[end - 1] === '\r') {
      end--;
    }
    lines.push({ text: src.slice(pos, end), start: pos, end });
    if (nl >= src.length) {
      break;
    }
    pos = nl + 1;
  }
  return lines;
}

/** `|---|:--:|` — checked without a backtracking regex. */
function isTableDelimiter(text: string): boolean {
  return text.includes('|') && text.includes('-') && /^[\s|:-]+$/.test(text);
}

/** `---`, `* * *`, `___` — checked without a backtracking regex. */
function isThematicBreak(text: string): boolean {
  if (!/^ {0,3}[-*_]/.test(text)) {
    return false;
  }
  const compact = text.replace(/[ \t]/g, '');
  return compact.length >= 3 && /^(?:-+|\*+|_+)$/.test(compact);
}

function collectBlocks(src: string, mode: CodeBlockMode): Block[] {
  const lines = splitLines(src);
  const blocks: Block[] = [];
  let para: { start: number; contentStart: number; end: number; quote?: boolean } | null = null;
  let afterList = false;

  const flush = () => {
    if (para) {
      blocks.push({ kind: 'text', ...para });
      para = null;
    }
  };

  const addCode = (content: Line[], start: number, end: number, info: string) => {
    const codeLines = content.filter((l) => !BLANK.test(l.text));
    if (mode === 'skip' || codeLines.length === 0) {
      return;
    }
    const lang = normalizeLang(info);
    const readLines = mode === 'read' || (mode === 'smart' && isSpeakableSnippet(lang, codeLines));
    if (!readLines) {
      blocks.push({ kind: 'fixed', start, end, text: describeCode(lang, codeLines.length) });
      return;
    }
    for (const l of codeLines) {
      const lead = l.text.length - l.text.trimStart().length;
      const trimmed = l.text.trim();
      // A shell prompt ("$ npm i") isn't part of the command.
      const text = mode === 'smart' ? trimmed.replace(SHELL_PROMPT, '') : trimmed;
      blocks.push({ kind: 'fixed', start: l.start + lead, end: l.start + lead + trimmed.length, text });
    }
  };

  let i = 0;

  // YAML front matter
  if (lines.length > 1 && /^---\s*$/.test(lines[0].text)) {
    for (let j = 1; j < lines.length; j++) {
      if (/^(---|\.\.\.)\s*$/.test(lines[j].text)) {
        i = j + 1;
        break;
      }
    }
  }

  for (; i < lines.length; i++) {
    const line = lines[i];
    const t = line.text;

    if (BLANK.test(t)) {
      flush();
      continue;
    }

    // Fenced code block
    const fence = FENCE.exec(t);
    if (fence) {
      flush();
      const ch = fence[2][0] === '`' ? '`' : '~';
      const closeRe = new RegExp(`^\\s{0,3}${ch}{${fence[2].length},}\\s*$`);
      let j = i + 1;
      while (j < lines.length && !closeRe.test(lines[j].text)) {
        j++;
      }
      const last = Math.min(j, lines.length - 1);
      addCode(lines.slice(i + 1, j), line.start, lines[last].end, fence[3]);
      i = last;
      afterList = false;
      continue;
    }

    // <script>/<style> blocks: never spoken
    const raw = /^\s*<(script|style)\b/i.exec(t);
    if (raw) {
      flush();
      const close = new RegExp(`</${raw[1]}\\s*>`, 'i');
      let j = i;
      while (j < lines.length && !close.test(lines[j].text)) {
        j++;
      }
      i = Math.min(j, lines.length - 1);
      continue;
    }

    // HTML comment
    if (/^\s*<!--/.test(t)) {
      flush();
      let j = i;
      while (j < lines.length && !lines[j].text.includes('-->')) {
        j++;
      }
      i = Math.min(j, lines.length - 1);
      continue;
    }

    // Indented code block (not inside a list, not continuing a paragraph)
    if (!para && !afterList && INDENTED.test(t)) {
      let j = i;
      let lastCode = i;
      while (j < lines.length && (INDENTED.test(lines[j].text) || BLANK.test(lines[j].text))) {
        if (!BLANK.test(lines[j].text)) {
          lastCode = j;
        }
        j++;
      }
      addCode(lines.slice(i, lastCode + 1), line.start, lines[lastCode].end, '');
      i = lastCode;
      continue;
    }

    // Link reference definition: [id]: http://...
    if (!para && LINK_REF_DEF.test(t)) {
      continue;
    }

    // Setext heading underline: the paragraph above becomes a heading.
    if (para && SETEXT_UNDERLINE.test(t)) {
      flush();
      afterList = false;
      continue;
    }

    if (isThematicBreak(t)) {
      flush();
      afterList = false;
      continue;
    }

    // ATX heading
    const h = HEADING.exec(t);
    if (h) {
      flush();
      blocks.push({ kind: 'text', start: line.start, contentStart: line.start + h[0].length, end: line.end });
      afterList = false;
      continue;
    }

    // Table: header row followed by a delimiter row
    if (t.includes('|') && i + 1 < lines.length && isTableDelimiter(lines[i + 1].text)) {
      flush();
      blocks.push({ kind: 'row', start: line.start, end: line.end, raw: t });
      i++; // skip delimiter row
      while (i + 1 < lines.length && lines[i + 1].text.includes('|') && !BLANK.test(lines[i + 1].text)) {
        i++;
        blocks.push({ kind: 'row', start: lines[i].start, end: lines[i].end, raw: lines[i].text });
      }
      afterList = false;
      continue;
    }

    // List item
    const li = LIST_ITEM.exec(t);
    if (li) {
      flush();
      para = { start: line.start, contentStart: line.start + li[0].length, end: line.end };
      afterList = true;
      continue;
    }

    // Blockquote
    const bq = /^(\s{0,3}>[ \t]?)+/.exec(t);
    if (bq) {
      const inner = t.slice(bq[0].length);
      if (BLANK.test(inner)) {
        flush();
        continue;
      }
      const innerLi = LIST_ITEM.exec(inner);
      const innerH = HEADING.exec(inner);
      if (para && (para as { quote?: boolean }).quote && !innerLi && !innerH) {
        (para as { end: number }).end = line.end;
        continue;
      }
      flush();
      const markerLen = innerLi ? innerLi[0].length : innerH ? innerH[0].length : 0;
      para = { start: line.start, contentStart: line.start + bq[0].length + markerLen, end: line.end, quote: true };
      if (innerH) {
        flush();
      }
      continue;
    }

    // Paragraph (or lazy continuation)
    if (para) {
      (para as { end: number }).end = line.end;
      continue;
    }
    const lead = t.length - t.trimStart().length;
    para = { start: line.start, contentStart: line.start + lead, end: line.end };
    if (lead === 0) {
      afterList = false;
    }
  }
  flush();
  return blocks;
}

// ------------------------------------------------------------------ code blocks

const LANGUAGE_NAMES: Record<string, string> = {
  js: 'JavaScript', javascript: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TypeScript',
  py: 'Python', python: 'Python', python3: 'Python',
  rb: 'Ruby', ruby: 'Ruby',
  go: 'Go', golang: 'Go',
  rs: 'Rust', rust: 'Rust',
  java: 'Java', kt: 'Kotlin', kotlin: 'Kotlin', scala: 'Scala', groovy: 'Groovy',
  swift: 'Swift', objc: 'Objective-C', 'objective-c': 'Objective-C', dart: 'Dart',
  c: 'C', h: 'C', cpp: 'C++', 'c++': 'C++', cc: 'C++', hpp: 'C++', cs: 'C#', csharp: 'C#', fs: 'F#', fsharp: 'F#',
  php: 'PHP', lua: 'Lua', perl: 'Perl', pl: 'Perl', r: 'R', julia: 'Julia', elixir: 'Elixir', ex: 'Elixir',
  erlang: 'Erlang', haskell: 'Haskell', hs: 'Haskell', clojure: 'Clojure', clj: 'Clojure', ocaml: 'OCaml',
  zig: 'Zig', nim: 'Nim', vb: 'Visual Basic', matlab: 'MATLAB',
  html: 'HTML', xml: 'XML', svg: 'SVG', vue: 'Vue', svelte: 'Svelte',
  css: 'CSS', scss: 'SCSS', sass: 'Sass', less: 'Less',
  json: 'JSON', jsonc: 'JSON', json5: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', ini: 'INI',
  csv: 'CSV', sql: 'SQL', graphql: 'GraphQL', gql: 'GraphQL', proto: 'Protocol Buffers', protobuf: 'Protocol Buffers',
  md: 'Markdown', markdown: 'Markdown', tex: 'LaTeX', latex: 'LaTeX',
  dockerfile: 'Dockerfile', docker: 'Dockerfile', makefile: 'Makefile', make: 'Makefile', cmake: 'CMake',
  hcl: 'Terraform', terraform: 'Terraform', tf: 'Terraform', nginx: 'nginx', diff: 'Diff', patch: 'Diff',
  regex: 'Regular expression', asm: 'Assembly', wasm: 'WebAssembly', solidity: 'Solidity', sol: 'Solidity',
};

const SHELL_LANGUAGES = new Set([
  'sh', 'bash', 'zsh', 'fish', 'shell', 'shellscript', 'console', 'terminal', 'cmd', 'bat', 'batch',
  'powershell', 'ps', 'ps1', 'pwsh',
]);
const DIAGRAM_LANGUAGES: Record<string, string> = {
  mermaid: 'Mermaid diagram', plantuml: 'PlantUML diagram', puml: 'PlantUML diagram',
  dot: 'Graphviz diagram', graphviz: 'Graphviz diagram', d2: 'D2 diagram', math: 'Math block', katex: 'Math block',
};
const PLAIN_LANGUAGES = new Set(['', 'text', 'txt', 'plaintext', 'plain', 'none', 'output']);
const SHELL_PROMPT = /^(?:\$|%|>|PS>|PS [^>]*>)\s+/;
const CODE_SYMBOLS = /[{}()[\];=<>|&$`\\^*%@~"']/g;

/** "```{.python title=x}" → "python" */
function normalizeLang(info: string): string {
  return info.replace(/^[{.]+/, '').split(/[\s{},]/)[0].toLowerCase();
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** e.g. "JavaScript code, 12 lines." / "Shell command." / "Mermaid diagram." */
export function describeCode(lang: string, lineCount: number): string {
  if (Object.hasOwn(DIAGRAM_LANGUAGES, lang)) {
    return `${DIAGRAM_LANGUAGES[lang]}.`;
  }
  if (SHELL_LANGUAGES.has(lang)) {
    return lineCount === 1 ? 'Shell command.' : `Shell commands, ${plural(lineCount, 'line')}.`;
  }
  if (PLAIN_LANGUAGES.has(lang)) {
    return `Code block, ${plural(lineCount, 'line')}.`;
  }
  const name = Object.hasOwn(LANGUAGE_NAMES, lang) ? LANGUAGE_NAMES[lang] : lang;
  return `${name} code, ${plural(lineCount, 'line')}.`;
}

/**
 * Smart mode reads a block only if it is short and reads naturally: one or two
 * short lines of shell or plain text with few symbols (`npm install`, `git push`).
 */
export function isSpeakableSnippet(lang: string, codeLines: { text: string }[]): boolean {
  if (codeLines.length > 2 || !(SHELL_LANGUAGES.has(lang) || PLAIN_LANGUAGES.has(lang))) {
    return false;
  }
  return codeLines.every((l) => {
    const t = l.text.trim().replace(SHELL_PROMPT, '');
    return t.length > 0 && t.length <= 80 && (t.match(CODE_SYMBOLS)?.length ?? 0) <= 4;
  });
}

// ------------------------------------------------------------------ inline cleanup

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

/**
 * Longest fragment cleanMarkdown works on in one go. Its regexes are fine on
 * sentence-sized input, but some are quadratic in the worst case, so a hostile
 * document must not be able to hand it megabytes at once.
 */
const MAX_CLEAN_CHUNK = 400;

/** Splits `s` into pieces of at most `max` chars, preferring whitespace boundaries. */
function chunkAtWhitespace(s: string, max: number): string[] {
  const out: string[] = [];
  let rest = s;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(' ', max);
    if (cut < max / 2) {
      cut = max;
    }
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  out.push(rest);
  return out;
}

/** Strips markdown syntax from a fragment of source, leaving speakable text. */
export function cleanMarkdown(raw: string): string {
  if (raw.length > MAX_CLEAN_CHUNK) {
    return chunkAtWhitespace(raw, MAX_CLEAN_CHUNK)
      .map((c) => cleanChunk(c))
      .filter(Boolean)
      .join(' ');
  }
  return cleanChunk(raw);
}

function cleanChunk(raw: string): string {
  // Protect backslash escapes from the syntax rules below; restored at the end.
  let s = raw.replace(/\\([\\`*_{}[\]()#+\-.!|>~<])/g, (_m, c: string) =>
    String.fromCharCode(ESCAPE_BASE + c.charCodeAt(0)),
  );
  s = s.replace(/<!--[\s\S]*?(-->|$)/g, ' ');
  s = s.replace(/<(script|style)\b[^>]{0,500}>[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ');
  // Line-leading markers (continuation lines inside quotes / lists)
  s = s.replace(/^[ \t]*(>[ \t]?)+/gm, '');
  s = s.replace(/^[ \t]*([-*+]|\d{1,9}[.)])[ \t]+(\[[ xX]\][ \t]+)?/gm, '');
  s = s.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
  s = s.replace(/[ \t]+#+[ \t]*$/gm, '');
  // Images and links
  s = s.replace(/<img\b[^>]{0,500}>/gi, (tag) => ` ${/\balt\s*=\s*"([^"]{0,300})"/i.exec(tag)?.[1] ?? ''} `);
  s = s.replace(/!\[([^\]]{0,300})\]\((?:[^()]|\([^()]{0,300}\)){0,500}\)/g, '$1');
  s = s.replace(/!\[([^\]]{0,300})\]\[[^\]]{0,300}\]/g, '$1');
  s = s.replace(/\[([^\]]{1,300})\]\((?:[^()]|\([^()]{0,300}\)){0,500}\)/g, '$1');
  s = s.replace(/\[([^\]]{1,300})\]\[[^\]]{0,300}\]/g, '$1');
  s = s.replace(/\]\((?:[^()]|\([^()]{0,300}\)){0,500}\)/g, ''); // link tail split across sentences
  s = s.replace(/<(https?:\/\/[^>\s]{1,2000})>/g, 'link');
  s = s.replace(/\bhttps?:\/\/[^\s<>]{0,2000}[^\s<>.,;:!?)\]]/g, 'link');
  // HTML tags
  s = s.replace(/<\/?[A-Za-z][^>]*>/g, ' ');
  // Inline code
  s = s.replace(/(`+)([\s\S]*?)\1/g, '$2');
  // Emphasis / strikethrough
  s = s.replace(/\*\*(\S(?:[\s\S]*?\S)?)\*\*/g, '$1');
  s = s.replace(/(^|[^\p{L}\p{N}_])__(\S(?:[\s\S]*?\S)?)__(?![\p{L}\p{N}_])/gu, '$1$2');
  s = s.replace(/\*(\S(?:[^*]*?\S)?)\*/g, '$1');
  s = s.replace(/(^|[^\p{L}\p{N}_])_(\S(?:[^_]*?\S)?)_(?![\p{L}\p{N}_])/gu, '$1$2');
  s = s.replace(/~~([\s\S]+?)~~/g, '$1');
  // Leftover brackets from reference-style or footnote syntax
  s = s.replace(/\[\^[^\]]*\]/g, '');
  s = s.replace(/\[([^\]]*)\]/g, '$1');
  // Entities
  s = s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
  s = s.replace(/[\uE000-\uE07F]/g, (c) => String.fromCharCode(c.charCodeAt(0) - ESCAPE_BASE));
  return s.replace(/\s+/g, ' ').trim();
}

const ESCAPE_BASE = 0xe000;

/**
 * Inline constructs whose punctuation must not end a sentence (`![alt](src)`,
 * link URLs, inline code). They are replaced by same-length filler before
 * sentence splitting, so offsets are unchanged.
 */
const UNBREAKABLE = [
  /!?\[[^\]\n]{0,300}\]\((?:[^()\s]|\([^()\s]{0,300}\)){0,500}\)/g,
  /(`+)[^`]{0,2000}?\1/g,
  /<https?:\/\/[^>\s]{1,2000}>/g,
  /<\/?[A-Za-z][^<>\n]{0,500}>/g, // HTML tags (a URL inside an attribute must not end a sentence)
  /\bhttps?:\/\/[^\s<>]{0,2000}[^\s<>.,;:!?)\]]/g,
];

function maskUnbreakable(s: string): string {
  for (const re of UNBREAKABLE) {
    s = s.replace(re, (m) => 'X'.repeat(m.length));
  }
  return s;
}

function cleanTableRow(raw: string): string {
  let r = raw.trim();
  if (r.startsWith('|')) {
    r = r.slice(1);
  }
  if (r.endsWith('|') && !r.endsWith('\\|')) {
    r = r.slice(0, -1);
  }
  return r
    .split(/(?<!\\)\|/)
    .map((cell) => cleanMarkdown(cell))
    .filter((cell) => cell.length > 0)
    .join(', ');
}

/** Returns the [start, end) of `s` with surrounding whitespace removed, relative to `s`. */
function trimRange(s: string, a: number, z: number): [number, number] {
  while (a < z && /\s/.test(s[a])) {
    a++;
  }
  while (z > a && /\s/.test(s[z - 1])) {
    z--;
  }
  return [a, z];
}

/**
 * Longest sentence spoken as one utterance. Longer ones are split at a clause
 * boundary (", ; : —") or a space: speech engines cut off very long utterances,
 * and it keeps the cleanup work per piece bounded.
 */
const MAX_SPOKEN = 300;

function splitLong(s: string, from: number, to: number): [number, number][] {
  const parts: [number, number][] = [];
  while (to - from > MAX_SPOKEN) {
    const window = s.slice(from, from + MAX_SPOKEN);
    let cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '), window.lastIndexOf(': '), window.lastIndexOf(' — '));
    if (cut < MAX_SPOKEN / 3) {
      cut = window.lastIndexOf(' ');
    }
    cut = cut < MAX_SPOKEN / 3 ? MAX_SPOKEN : cut + 1;
    parts.push([from, from + cut]);
    from += cut;
  }
  parts.push([from, to]);
  return parts;
}

export function segment(source: string, opts: SegmentOptions = {}): Segment[] {
  const blocks = collectBlocks(source, opts.codeBlocks ?? 'smart');
  const sentenceSplitter = new Intl.Segmenter(opts.locale, { granularity: 'sentence' });
  const out: Segment[] = [];

  for (const b of blocks) {
    if (b.kind === 'fixed') {
      out.push({ text: b.text, start: b.start, end: b.end });
      continue;
    }
    if (b.kind === 'row') {
      const text = cleanTableRow(b.raw);
      if (HAS_WORD.test(text)) {
        const lead = b.raw.length - b.raw.trimStart().length;
        out.push({ text, start: b.start + lead, end: b.start + b.raw.trimEnd().length });
      }
      continue;
    }
    const raw = source.slice(b.contentStart, b.end);
    // Line breaks count as paragraph separators for the sentence segmenter,
    // so flatten them (same length, offsets stay valid).
    const flat = maskUnbreakable(raw.replace(/[\r\n]/g, ' '));
    for (const piece of sentenceSplitter.segment(flat)) {
      for (const [from, to] of splitLong(flat, piece.index, piece.index + piece.segment.length)) {
        const text = cleanMarkdown(raw.slice(from, to));
        if (!HAS_WORD.test(text)) {
          continue;
        }
        const [a, z] = trimRange(raw, from, to);
        out.push({ text, start: b.contentStart + a, end: b.contentStart + z });
      }
    }
  }
  return out;
}

/**
 * Index of the segment containing `offset` (end inclusive, so a cursor right
 * after a sentence's last character selects that sentence); if it falls between segments, the
 * next one; past the last segment, the last one. -1 if there are no segments.
 */
export function segmentIndexAt(segments: readonly Segment[], offset: number): number {
  if (segments.length === 0) {
    return -1;
  }
  let lo = 0;
  let hi = segments.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].end < offset) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}
