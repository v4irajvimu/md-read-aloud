// @ts-check
// Read Aloud preview: shows the rendered markdown and highlights the sentence
// being read. Loaded before player.js on the same page; player.js does the speaking
// and announces position changes with a `readaloud:render` event.
(function () {
  const content = /** @type {HTMLElement} */ (document.getElementById('content'));
  const floating = /** @type {HTMLElement} */ (document.getElementById('floating'));
  // Boxes around the current sentence live in an overlay in page coordinates,
  // so they scroll with the content and only need re-laying out on resize.
  const overlay = document.createElement('div');
  overlay.id = 'ra-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  document.body.appendChild(overlay);
  /** What is highlighted now: the sentence's Range, or its block element as a fallback. */
  /** @type {Range | HTMLElement | null} */
  let target = null;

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

  // ------------------------------------------------------------- sanitizing

  // Markdown can contain raw HTML from untrusted files. The page's CSP already blocks
  // scripts; this removes everything else that could act, navigate, submit, restyle
  // or clobber our globals, so the preview only ever shows content.
  const BLOCKED_TAGS = new Set([
    'script', 'style', 'link', 'meta', 'base', 'noscript', 'template', 'slot', 'portal',
    'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'param',
    'form', 'button', 'textarea', 'select', 'option', 'datalist', 'output', 'dialog',
    'animate', 'animatemotion', 'animatetransform', 'set', 'foreignobject', 'handler', 'listener',
  ]);
  const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'poster', 'background', 'cite', 'longdesc', 'data', 'action', 'formaction']);
  const DROP_ATTRS = new Set(['style', 'srcset', 'ping', 'name', 'form', 'formaction', 'action', 'autofocus', 'contenteditable', 'popover', 'is', 'nonce']);
  const RESERVED_IDS = new Set([
    'content', 'floating', 'ra-overlay', 'play', 'prev', 'next', 'progress', 'rate', 'voice', 'more', 'now', 'notice', 'track-fill',
  ]);
  const SAFE_DATA_IMAGE = /^data:image\/(?:png|gif|jpe?g|webp|avif|bmp);/;

  function sanitize(/** @type {string} */ html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html; // template content is inert: nothing loads or runs here
    /** @type {Element[]} */
    const remove = [];
    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_ELEMENT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = /** @type {Element} */ (n);
      const tag = el.localName.toLowerCase();
      if (BLOCKED_TAGS.has(tag) || (tag === 'input' && (el.getAttribute('type') || '').toLowerCase() !== 'checkbox')) {
        remove.push(el);
        continue;
      }
      for (const attr of [...el.attributes]) {
        const name = attr.name.toLowerCase();
        // eslint-disable-next-line no-control-regex
        const value = attr.value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '').toLowerCase();
        if (name.startsWith('on') || DROP_ATTRS.has(name)) {
          el.removeAttribute(attr.name);
        } else if (name === 'id' && RESERVED_IDS.has(value)) {
          el.removeAttribute(attr.name);
        } else if (URL_ATTRS.has(name) && /^[a-z][a-z0-9+.-]*:/.test(value)) {
          const allowed =
            /^(https?|mailto|vscode-webview-resource|vscode-resource):/.test(value) ||
            value.startsWith('https://file+.vscode-resource.') ||
            (tag === 'img' && name === 'src' && SAFE_DATA_IMAGE.test(value));
          if (!allowed) {
            el.removeAttribute(attr.name);
          }
        }
      }
      if (tag === 'input') {
        el.setAttribute('disabled', ''); // task-list checkboxes are display-only
      }
    }
    for (const el of remove) {
      el.remove();
    }
    return tpl.content;
  }

  // ------------------------------------------------------------- messages

  window.addEventListener('message', (event) => {
    const msg = event.data;
    switch (msg.type) {
      case 'html':
        content.replaceChildren(sanitize(String(msg.html)));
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
        content.replaceChildren();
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
    target = null;
    drawBoxes();
  }

  /** One rect per visual line: inline pieces (bold, links, code) on a line are merged. */
  function lineRects(/** @type {DOMRect[]} */ rects) {
    const sorted = rects.filter((r) => r.width > 0.5 && r.height > 0.5).sort((a, b) => a.top - b.top || a.left - b.left);
    /** @type {{left: number, top: number, right: number, bottom: number}[]} */
    const lines = [];
    for (const r of sorted) {
      const line = lines[lines.length - 1];
      const mid = (r.top + r.bottom) / 2;
      if (line && mid > line.top && mid < line.bottom) {
        line.left = Math.min(line.left, r.left);
        line.right = Math.max(line.right, r.right);
        line.top = Math.min(line.top, r.top);
        line.bottom = Math.max(line.bottom, r.bottom);
      } else {
        lines.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
    }
    return lines;
  }

  /** Draws (or moves) the boxes over `target`. Existing boxes are reused so they glide. */
  function drawBoxes() {
    const rects = !target
      ? []
      : target instanceof Range
        ? lineRects([...target.getClientRects()])
        : lineRects([target.getBoundingClientRect()]);
    const padX = 4;
    const padY = 2;
    while (overlay.children.length > rects.length) {
      overlay.lastElementChild?.remove();
    }
    rects.forEach((r, i) => {
      let box = /** @type {HTMLElement | undefined} */ (overlay.children[i]);
      if (!box) {
        box = document.createElement('div');
        box.className = 'ra-box';
        overlay.appendChild(box);
      }
      box.style.left = `${r.left + window.scrollX - padX}px`;
      box.style.top = `${r.top + window.scrollY - padY}px`;
      box.style.width = `${r.right - r.left + padX * 2}px`;
      box.style.height = `${r.bottom - r.top + padY * 2}px`;
    });
  }

  new ResizeObserver(() => drawBoxes()).observe(content);

  /**
   * Picks the highlight colour: the first theme accent that is actually visible.
   * Some themes define focusBorder (etc.) as fully transparent, which a CSS
   * var() fallback cannot catch.
   */
  function pickAccent() {
    const probe = document.createElement('span');
    probe.style.display = 'none';
    document.body.appendChild(probe);
    let chosen = '#3794ff';
    for (const name of [
      '--vscode-focusBorder',
      '--vscode-textLink-foreground',
      '--vscode-editor-findMatchBorder',
      '--vscode-button-background',
      '--vscode-progressBar-background',
    ]) {
      probe.style.color = '';
      probe.style.color = `var(${name})`;
      const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(probe).color);
      const parts = m ? m[1].split(/[ ,/]+/).filter(Boolean).map(Number) : [];
      const alpha = parts.length > 3 ? parts[3] : 1;
      if (m && alpha >= 0.5 && getComputedStyle(document.documentElement).getPropertyValue(name).trim()) {
        chosen = `var(${name})`;
        break;
      }
    }
    probe.remove();
    document.documentElement.style.setProperty('--ra-highlight', chosen);
  }
  pickAccent();
  // VS Code swaps the theme variables on <html style> and the theme class on <body>.
  new MutationObserver(pickAccent).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  new MutationObserver(pickAccent).observe(document.body, { attributes: true, attributeFilter: ['class'] });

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
    // Don't clear first: drawBoxes() reuses the existing boxes so they glide to the new sentence.
    const block = state === 'stopped' || index < 0 || index >= lines.length ? null : findBlock(lines[index]);
    if (!block) {
      clearHighlight();
      return;
    }
    const range = findTextRange(block, texts[index] || '');
    target = range || block;
    drawBoxes();
    if (scroll) {
      const rect = target.getBoundingClientRect();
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
    // Follow the link's real href (what was written in the markdown), not a data-* copy.
    const href = a.getAttribute('href') || '';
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
