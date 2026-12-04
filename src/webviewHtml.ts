import { randomBytes } from 'crypto';

/** Per-load script nonce (cryptographically random). */
export function getNonce(): string {
  return randomBytes(24).toString('hex');
}

/**
 * Content Security Policy for our webviews: nothing but our own nonce'd scripts
 * and stylesheets runs, no inline styles or scripts, no frames, forms, plugins
 * or <base> rewriting. `extra` adds sources such as images for the preview.
 */
export function contentSecurityPolicy(cspSource: string, nonce: string, extra = ''): string {
  return [
    "default-src 'none'",
    `style-src ${cspSource}`,
    `script-src 'nonce-${nonce}'`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    extra,
  ]
    .filter(Boolean)
    .join('; ');
}

/** Player controls shared by the panel and the preview. Element ids are used by media/player.js. */
export function playerMarkup(): string {
  return /* html */ `
  <div class="player" role="toolbar" aria-label="Read aloud player">
    <div class="controls">
      <button id="prev" class="icon" title="Previous sentence" aria-label="Previous sentence">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.25" y="3" width="1.9" height="10" rx="0.95"/><path d="M13.75 3.6v8.8a.8.8 0 0 1-1.24.67L6.1 8.67a.8.8 0 0 1 0-1.34l6.41-4.4a.8.8 0 0 1 1.24.67z"/></svg>
      </button>
      <button id="play" class="icon primary" title="Play" aria-label="Play">
        <svg class="i-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.1v9.8a.9.9 0 0 0 1.37.77l7.9-4.9a.9.9 0 0 0 0-1.54l-7.9-4.9A.9.9 0 0 0 5 3.1z"/></svg>
        <svg class="i-pause" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.75" y="2.75" width="3" height="10.5" rx="1.1"/><rect x="9.25" y="2.75" width="3" height="10.5" rx="1.1"/></svg>
      </button>
      <button id="next" class="icon" title="Next sentence" aria-label="Next sentence">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="11.85" y="3" width="1.9" height="10" rx="0.95"/><path d="M2.25 3.6v8.8a.8.8 0 0 0 1.24.67L9.9 8.67a.8.8 0 0 0 0-1.34L3.49 2.93a.8.8 0 0 0-1.24.67z"/></svg>
      </button>
    </div>
    <span class="divider" aria-hidden="true"></span>
    <span id="progress" class="progress" aria-live="polite">–</span>
    <span class="divider" aria-hidden="true"></span>
    <div class="options">
      <label class="select-pill rate-option" title="Speech rate"><span class="label-text">Speed</span>
        <select id="rate" aria-label="Speech rate">
          <option value="0.5">0.5×</option>
          <option value="0.75">0.75×</option>
          <option value="1">1×</option>
          <option value="1.25">1.25×</option>
          <option value="1.5">1.5×</option>
          <option value="1.75">1.75×</option>
          <option value="2">2×</option>
        </select>
      </label>
      <label class="select-pill voice-option" title="Voice"><span class="label-text">Voice</span>
        <select id="voice" aria-label="Voice"><option value="">System default</option></select>
      </label>
      <button id="more" class="icon more-btn" title="Voice" aria-label="Voice settings" aria-expanded="false">
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="12.5" cy="8" r="1.25"/></svg>
      </button>
    </div>
    <div class="track" aria-hidden="true"><span id="track-fill"></span></div>
  </div>
  <div id="now" class="now" title=""></div>
  <div id="notice" class="notice" hidden></div>`;
}
