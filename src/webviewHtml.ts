export function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 32; i++) {
    s += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return s;
}

/** Player controls shared by the panel and the preview. Element ids are used by media/player.js. */
export function playerMarkup(): string {
  return /* html */ `
  <div class="player" role="toolbar" aria-label="Read aloud player">
    <div class="controls">
      <button id="stop" class="icon" title="Stop" aria-label="Stop">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1"/></svg>
      </button>
      <button id="prev" class="icon" title="Previous sentence" aria-label="Previous sentence">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="3" width="2" height="10" rx="0.5"/><path d="M13.5 3.2v9.6a.5.5 0 0 1-.78.42L5.6 8.42a.5.5 0 0 1 0-.84l7.12-4.8a.5.5 0 0 1 .78.42z"/></svg>
      </button>
      <button id="play" class="icon primary" title="Play" aria-label="Play">
        <svg class="i-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.7v10.6a.6.6 0 0 0 .9.52l8.7-5.3a.6.6 0 0 0 0-1.04L5.4 2.18a.6.6 0 0 0-.9.52z"/></svg>
        <svg class="i-pause" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="0.8"/><rect x="9.5" y="2.5" width="3" height="11" rx="0.8"/></svg>
      </button>
      <button id="next" class="icon" title="Next sentence" aria-label="Next sentence">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="11.5" y="3" width="2" height="10" rx="0.5"/><path d="M2.5 3.2v9.6a.5.5 0 0 0 .78.42l7.12-4.8a.5.5 0 0 0 0-.84L3.28 2.78a.5.5 0 0 0-.78.42z"/></svg>
      </button>
      <span id="progress" class="progress" aria-live="polite">–</span>
    </div>
    <div class="options">
      <label class="rate-option"><span class="label-text">Speed</span>
        <select id="rate" title="Speech rate">
          <option value="0.5">0.5×</option>
          <option value="0.75">0.75×</option>
          <option value="1">1×</option>
          <option value="1.25">1.25×</option>
          <option value="1.5">1.5×</option>
          <option value="1.75">1.75×</option>
          <option value="2">2×</option>
        </select>
      </label>
      <label class="voice-option"><span class="label-text">Voice</span>
        <select id="voice" title="Voice"><option value="">System default</option></select>
      </label>
      <button id="more" class="icon more-btn" title="Voice settings" aria-label="Voice settings" aria-expanded="false">
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="12.5" cy="8" r="1.3"/></svg>
      </button>
    </div>
  </div>
  <div id="now" class="now" title=""></div>
  <div id="notice" class="notice" hidden></div>`;
}
