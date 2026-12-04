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

export type CodeBlockMode = 'skip' | 'announce' | 'read';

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
const THEMATIC_BREAK = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const LINK_REF_DEF = /^\s{0,3}\[[^\]]+\]:\s*\S/;
const INDENTED = /^( {4}|\t)/;
const TABLE_DELIM = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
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

function isTableDelimiter(text: string): boolean {
  return text.includes('|') && text.includes('-') && TABLE_DELIM.test(text);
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

  const addCode = (content: Line[], start: number, end: number, lang: string) => {
    if (mode === 'skip') {
      return;
    }
    if (mode === 'announce') {
      blocks.push({ kind: 'fixed', start, end, text: lang ? `${lang} code block.` : 'Code block.' });
      return;
    }
    for (const l of content) {
      const trimmed = l.text.trim();
      if (!trimmed) {
        continue;
      }
      const lead = l.text.length - l.text.trimStart().length;
      blocks.push({ kind: 'fixed', start: l.start + lead, end: l.start + lead + trimmed.length, text: trimmed });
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

    if (THEMATIC_BREAK.test(t)) {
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

/** Strips markdown syntax from a fragment of source, leaving speakable text. */
export function cleanMarkdown(raw: string): string {
  // Protect backslash escapes from the syntax rules below; restored at the end.
  let s = raw.replace(/\\([\\`*_{}[\]()#+\-.!|>~<])/g, (_m, c: string) =>
    String.fromCharCode(ESCAPE_BASE + c.charCodeAt(0)),
  );
  s = s.replace(/<!--[\s\S]*?(-->|$)/g, ' ');
  // Line-leading markers (continuation lines inside quotes / lists)
  s = s.replace(/^[ \t]*(>[ \t]?)+/gm, '');
  s = s.replace(/^[ \t]*([-*+]|\d{1,9}[.)])[ \t]+(\[[ xX]\][ \t]+)?/gm, '');
  s = s.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');
  s = s.replace(/[ \t]+#+[ \t]*$/gm, '');
  // Images and links
  s = s.replace(/<img\b[^>]*\balt\s*=\s*"([^"]*)"[^>]*>/gi, ' $1 ');
  s = s.replace(/!\[([^\]]*)\]\((?:[^()]|\([^)]*\))*\)/g, '$1');
  s = s.replace(/!\[([^\]]*)\]\[[^\]]*\]/g, '$1');
  s = s.replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1');
  s = s.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');
  s = s.replace(/\]\((?:[^()]|\([^)]*\))*\)/g, ''); // link tail split across sentences
  s = s.replace(/<(https?:\/\/[^>\s]+)>/g, 'link');
  s = s.replace(/\bhttps?:\/\/[^\s<>]*[^\s<>.,;:!?)\]]/g, 'link');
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
  /!?\[[^\]\n]*\]\((?:[^()\s]|\([^)]*\))*\)/g,
  /(`+)[^`]*?\1/g,
  /<https?:\/\/[^>\s]+>/g,
  /\bhttps?:\/\/[^\s<>]*[^\s<>.,;:!?)\]]/g,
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

export function segment(source: string, opts: SegmentOptions = {}): Segment[] {
  const blocks = collectBlocks(source, opts.codeBlocks ?? 'announce');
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
      const pieceEnd = piece.index + piece.segment.length;
      const text = cleanMarkdown(raw.slice(piece.index, pieceEnd));
      if (!HAS_WORD.test(text)) {
        continue;
      }
      const [a, z] = trimRange(raw, piece.index, pieceEnd);
      out.push({ text, start: b.contentStart + a, end: b.contentStart + z });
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
