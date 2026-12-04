// @ts-check
// Read Aloud player: runs inside a VS Code webview, where Chromium's
// speechSynthesis is available. The extension host sends the sentences;
// this script speaks them one utterance per sentence.
(function () {
  // @ts-ignore acquireVsCodeApi is injected by VS Code
  const vscode = acquireVsCodeApi();
  const synth = window.speechSynthesis;

  /** @type {string[]} */
  let texts = [];
  let index = 0;
  /** @type {'stopped' | 'playing' | 'paused'} */
  let state = 'stopped';
  let loadId = 0;
  let rate = 1;
  let voiceName = '';
  let title = '';
  /** false when another webview speaks and this one only mirrors its state. */
  let engine = true;
  /** Bumped on every cancel so callbacks from cancelled utterances are ignored. */
  let gen = 0;
  /** Strong reference: Chromium can garbage-collect an utterance and never fire onend. */
  /** @type {SpeechSynthesisUtterance | null} */
  let current = null;

  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const playBtn = $('play');
  const progress = $('progress');
  const now = $('now');
  const trackFill = $('track-fill');
  const notice = $('notice');
  const rateSel = /** @type {HTMLSelectElement} */ ($('rate'));
  const voiceSel = /** @type {HTMLSelectElement} */ ($('voice'));

  // ------------------------------------------------------------- UI wiring

  const send = (/** @type {any} */ msg) => vscode.postMessage(msg);
  // Lets preview.js (same page) talk to the extension: acquireVsCodeApi can only be called once.
  // @ts-ignore
  window.__readAloud = { post: send };
  $('play').addEventListener('click', () => send({ type: 'command', command: 'playPause' }));
  $('next').addEventListener('click', () => send({ type: 'command', command: 'next' }));
  $('prev').addEventListener('click', () => send({ type: 'command', command: 'previous' }));

  rateSel.addEventListener('change', () => {
    rate = Number(rateSel.value) || 1;
    saveSettings();
    if (state === 'playing') {
      speakCurrent(); // restart the sentence at the new speed
    }
  });
  voiceSel.addEventListener('change', () => {
    voiceName = voiceSel.value;
    saveSettings();
    if (state === 'playing') {
      speakCurrent();
    }
  });

  function saveSettings() {
    vscode.setState({ rate, voiceName });
    send({ type: 'settings', rate, voice: voiceName });
  }

  function render() {
    document.body.dataset.state = state;
    const playing = state === 'playing';
    playBtn.title = playing ? 'Pause' : state === 'paused' ? 'Resume' : 'Play';
    playBtn.setAttribute('aria-label', playBtn.title);
    if (texts.length === 0) {
      progress.textContent = title ? 'Nothing to read' : 'Open a markdown file';
      now.textContent = '';
      now.title = '';
    } else {
      const pos = state === 'stopped' ? '–' : String(index + 1);
      progress.textContent = `${pos} / ${texts.length}`;
      progress.title = title;
      now.textContent = state === 'stopped' ? title : texts[index] || '';
      now.title = now.textContent;
    }
    const done = texts.length === 0 || state === 'stopped' ? 0 : (index + 1) / texts.length;
    trackFill.style.width = `${(done * 100).toFixed(2)}%`;
    for (const id of ['play', 'next', 'prev']) {
      /** @type {HTMLButtonElement} */ ($(id)).disabled = texts.length === 0;
    }
    window.dispatchEvent(new CustomEvent('readaloud:render', { detail: { index, state } }));
  }

  // ------------------------------------------------------------- voices

  function pickVoice() {
    if (!voiceName) {
      return null;
    }
    return synth.getVoices().find((v) => v.name === voiceName) || null;
  }

  function populateVoices() {
    const voices = synth.getVoices();
    const previous = voiceName;
    voiceSel.textContent = '';
    const def = document.createElement('option');
    def.value = '';
    def.textContent = 'System default';
    voiceSel.appendChild(def);
    const sorted = [...voices].sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
    for (const v of sorted) {
      const opt = document.createElement('option');
      opt.value = v.name;
      opt.textContent = `${v.name} (${v.lang})`;
      voiceSel.appendChild(opt);
    }
    voiceSel.value = voices.some((v) => v.name === previous) ? previous : '';
    if (voices.length > 0) {
      notice.hidden = true;
    }
  }

  // ------------------------------------------------------------- engine

  function setState(/** @type {'stopped' | 'playing' | 'paused'} */ s) {
    state = s;
    send({ type: 'state', loadId, state, index });
    render();
  }

  function cancel() {
    gen++;
    current = null;
    synth.cancel();
  }

  function speakCurrent() {
    cancel();
    if (index >= texts.length) {
      index = 0;
      setState('stopped');
      return;
    }
    const g = gen;
    const u = new SpeechSynthesisUtterance(texts[index]);
    u.rate = rate;
    const v = pickVoice();
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    }
    u.onend = () => {
      if (g !== gen) {
        return;
      }
      advance();
    };
    u.onerror = (e) => {
      if (g !== gen || e.error === 'interrupted' || e.error === 'canceled') {
        return;
      }
      send({ type: 'error', message: `Speech failed (${e.error}).` });
      advance();
    };
    current = u;
    send({ type: 'position', loadId, index });
    render();
    // Speaking right after cancel() is sometimes dropped by Chromium; defer a tick.
    setTimeout(() => {
      if (g !== gen) {
        return;
      }
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(u);
    }, 30);
  }

  function advance() {
    if (index + 1 < texts.length) {
      index++;
      speakCurrent();
    } else {
      cancel();
      index = 0;
      setState('stopped');
    }
  }

  function play(/** @type {number | undefined} */ at) {
    if (texts.length === 0) {
      return;
    }
    if (typeof at === 'number') {
      index = Math.max(0, Math.min(at, texts.length - 1));
    }
    state = 'playing';
    send({ type: 'state', loadId, state, index });
    speakCurrent();
  }

  function pause() {
    // Implemented as cancel + remember: speechSynthesis.pause() is unreliable in Electron.
    cancel();
    setState(texts.length ? 'paused' : 'stopped');
  }

  function stop() {
    cancel();
    index = 0;
    setState('stopped');
  }

  function step(/** @type {number} */ delta) {
    if (texts.length === 0) {
      return;
    }
    if (state === 'stopped') {
      // Nothing selected yet: land on the first sentence rather than skipping it.
      index = 0;
    } else {
      index = Math.max(0, Math.min(index + delta, texts.length - 1));
    }
    if (state === 'playing') {
      speakCurrent();
    } else {
      setState('paused');
      send({ type: 'position', loadId, index });
    }
  }

  // ------------------------------------------------------------- messages

  window.addEventListener('message', (event) => {
    const msg = event.data;
    switch (msg.type) {
      case 'load':
        cancel();
        loadId = msg.loadId;
        texts = msg.texts;
        title = msg.title;
        index = Math.max(0, Math.min(msg.index, Math.max(texts.length - 1, 0)));
        state = 'stopped';
        render();
        break;
      case 'update': {
        // Document edited: swap the queue but let the current sentence finish.
        texts = msg.texts;
        index = Math.max(0, Math.min(msg.index, Math.max(texts.length - 1, 0)));
        if (texts.length === 0 && state !== 'stopped') {
          stop();
        } else {
          render();
        }
        break;
      }
      case 'role':
        engine = msg.engine;
        if (!engine) {
          cancel(); // the other webview speaks now
        }
        break;
      case 'mirror':
        if (!engine) {
          state = msg.state;
          index = Math.max(0, Math.min(msg.index, Math.max(texts.length - 1, 0)));
          render();
        }
        break;
      case 'play':
        if (engine) {
          play(msg.index);
        }
        break;
      case 'pause':
        if (engine) {
          pause();
        }
        break;
      case 'next':
        if (engine) {
          step(1);
        }
        break;
      case 'prev':
        if (engine) {
          step(-1);
        }
        break;
      case 'stop':
        if (engine) {
          stop();
        }
        break;
      case 'clear':
        cancel();
        texts = [];
        title = '';
        index = 0;
        state = 'stopped';
        render();
        break;
      case 'settings':
        rate = Math.min(2, Math.max(0.5, Number(msg.rate) || 1));
        voiceName = typeof msg.voice === 'string' ? msg.voice : '';
        rateSel.value = String(rate);
        if (rateSel.value !== String(rate)) {
          rateSel.value = '1';
        }
        populateVoices();
        vscode.setState({ rate, voiceName });
        break;
    }
  });

  // ------------------------------------------------------------- startup

  if (!synth) {
    notice.textContent = 'Speech synthesis is not available in this environment.';
    notice.hidden = false;
  } else {
    const saved = vscode.getState();
    if (saved) {
      rate = saved.rate ?? 1;
      voiceName = saved.voiceName ?? '';
      rateSel.value = String(rate);
    }
    populateVoices();
    synth.addEventListener('voiceschanged', populateVoices);
    setTimeout(() => {
      if (synth.getVoices().length === 0) {
        notice.textContent =
          'No speech voices were found. On Linux, install speech-dispatcher (and espeak-ng), then restart VS Code.';
        notice.hidden = false;
      }
    }, 2000);
  }

  window.addEventListener('unload', () => synth && synth.cancel());
  render();
  send({ type: 'ready' });
})();
