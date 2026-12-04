// @ts-check
// Read Aloud preview: shows the rendered markdown and highlights the sentence
// being read. Loaded before player.js on the same page; player.js does the speaking
// and announces position changes with a `readaloud:render` event.
(function () {
  const content = /** @type {HTMLElement} */ (document.getElementById('content'));
  const floating = /** @type {HTMLElement} */ (document.getElementById('floating'));
  const HIGHLIGHT = 'readaloud';
  // @ts-ignore CSS Custom Highlight API (Chromium 105+)
  const canHighlight = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';

  /** @type {string[]} */
  let texts = [];
  /** @type {number[]} */
  let lines = [];
  let index = -1;
  let state = 'stopped';

  const post = (/** @type {any} */ msg) => {
    // @ts-ignore set by player.js
    window.__readAloud?.post(msg);
  };

  // ------------------------------------------------------------- messages

  window.addEventListener('message', (event) => {
    const msg = event.data;
    switch (msg.type) {
      case 'html':
        content.innerHTML = msg.html;
        applyHighlight(false);
        break;
      case 'load':
      case 'update':
        texts = msg.texts;
        lines = msg.lines;
        applyHighlight(false);
        break;
      case 'clear':
        texts = [];
        lines = [];
        content.innerHTML = '';
        clearHighlight();
        break;
    }
  });

  window.addEventListener('readaloud:render', (event) => {
    const detail = /** @type {CustomEvent} */ (event).detail;
    if (detail.index === index && detail.state === state) {
      return;
    }
    const moved = detail.index !== index;
    index = detail.index;
    state = detail.state;
    applyHighlight(moved);
  });

  // ------------------------------------------------------------- highlight

  function clearHighlight() {
    if (canHighlight) {
      // @ts-ignore
      CSS.highlights.delete(HIGHLIGHT);
    }
    for (const el of content.querySelectorAll('.ra-current')) {
      el.classList.remove('ra-current');
    }
  }

  /** The deepest rendered block whose source line is at or before `line`. */
  function findBlock(/** @type {number} */ line) {
    /** @type {HTMLElement | null} */
    let best = null;
    let bestLine = -1;
    for (const el of content.querySelectorAll('[data-line]')) {
      const l = Number(/** @type {HTMLElement} */ (el).dataset.line);
      // Later elements win ties: <li> over <ul>, <p> over <blockquote>, <tr> over <table>.
      if (l <= line && l >= bestLine) {
        best = /** @type {HTMLElement} */ (el);
        bestLine = l;
      }
    }
    return best;
  }

  /** Finds the sentence text inside `root` and returns a DOM Range over it. */
  function findTextRange(/** @type {HTMLElement} */ root, /** @type {string} */ text) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let flat = '';
    /** @type {[Text, number][]} */
    const map = [];
    let prevSpace = true;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const node = /** @type {Text} */ (n);
      const s = node.nodeValue || '';
      for (let i = 0; i < s.length; i++) {
        if (/\s/.test(s[i])) {
          if (prevSpace) {
            continue;
          }
          flat += ' ';
          prevSpace = true;
        } else {
          flat += s[i];
          prevSpace = false;
        }
        map.push([node, i]);
      }
    }
    const needle = text.replace(/\s+/g, ' ').trim();
    if (!needle) {
      return null;
    }
    let start = flat.indexOf(needle);
    let end = start + needle.length;
    if (start < 0) {
      // Spoken text can differ from rendered text (URLs read as "link", …):
      // anchor on the first and last few words instead.
      const words = needle.split(' ');
      const head = words.slice(0, Math.min(3, words.length)).join(' ');
      const tail = words.slice(-Math.min(3, words.length)).join(' ');
      start = flat.indexOf(head);
      if (start < 0) {
        return null;
      }
      const t = flat.indexOf(tail, start);
      end = t >= 0 && t - start < needle.length * 2 + 20 ? t + tail.length : Math.min(flat.length, start + needle.length);
    }
    if (end <= start) {
      return null;
    }
    const [sn, so] = map[start];
    const [en, eo] = map[end - 1];
    const range = document.createRange();
    range.setStart(sn, so);
    range.setEnd(en, eo + 1);
    return range;
  }

  function applyHighlight(/** @type {boolean} */ scroll) {
    clearHighlight();
    if (state === 'stopped' || index < 0 || index >= lines.length) {
      return;
    }
    const block = findBlock(lines[index]);
    if (!block) {
      return;
    }
    const range = canHighlight ? findTextRange(block, texts[index] || '') : null;
    if (range) {
      // @ts-ignore
      CSS.highlights.set(HIGHLIGHT, new Highlight(range));
    } else {
      block.classList.add('ra-current');
    }
    if (scroll) {
      const rect = (range || block).getBoundingClientRect();
      const top = floating.getBoundingClientRect().bottom + 8;
      if (rect.top < top || rect.bottom > window.innerHeight - 24) {
        window.scrollBy({ top: rect.top - window.innerHeight / 3, behavior: 'smooth' });
      }
    }
  }

  // ------------------------------------------------------------- interaction

  // Double-click a paragraph to start reading from it.
  content.addEventListener('dblclick', (e) => {
    const el = /** @type {HTMLElement | null} */ (e.target instanceof Element ? e.target.closest('[data-line]') : null);
    if (el) {
      window.getSelection()?.removeAllRanges();
      post({ type: 'playFromLine', line: Number(el.dataset.line) });
    }
  });

  // Links: in-page anchors scroll; everything else is opened by the extension.
  content.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a) {
      return;
    }
    const href = a.getAttribute('data-href') || a.getAttribute('href') || '';
    e.preventDefault();
    if (href.startsWith('#')) {
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (href) {
      post({ type: 'openLink', href });
    }
  });

  // Voice settings toggle in the floating player.
  const more = document.getElementById('more');
  more?.addEventListener('click', () => {
    const open = floating.classList.toggle('expanded');
    more.setAttribute('aria-expanded', String(open));
  });
})();
