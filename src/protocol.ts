import * as vscode from 'vscode';

export type PlaybackState = 'stopped' | 'playing' | 'paused';

/** Messages sent from the extension to a player webview (panel or preview). */
export type ToWebview =
  /** A new document: sentences to speak and the 0-based source line each starts on. */
  | { type: 'load'; loadId: number; texts: string[]; lines: number[]; index: number; title: string }
  /** The same document was edited: swap the queue without interrupting speech. */
  | { type: 'update'; texts: string[]; lines: number[]; index: number }
  | { type: 'play'; index?: number }
  | { type: 'pause' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'stop' }
  | { type: 'clear' }
  | { type: 'settings'; rate: number; voice: string }
  /** Whether this webview speaks (engine) or only mirrors the engine's state (remote). */
  | { type: 'role'; engine: boolean }
  /** Engine state, sent to remotes so their UI stays in sync. */
  | { type: 'mirror'; state: PlaybackState; index: number }
  /** Rendered markdown for the preview. */
  | { type: 'html'; html: string };

export type PlayerCommand = 'playPause' | 'next' | 'previous' | 'stop';

/** Messages sent from a player webview to the extension. */
export type FromWebview =
  | { type: 'ready' }
  | { type: 'position'; loadId: number; index: number }
  | { type: 'state'; loadId: number; state: PlaybackState; index: number }
  | { type: 'command'; command: PlayerCommand }
  | { type: 'playFromLine'; line: number }
  | { type: 'openLink'; href: string }
  | { type: 'settings'; rate: number; voice: string }
  | { type: 'error'; message: string };

/** A webview that runs `media/player.js`. */
export interface PlayerHost {
  readonly kind: 'panel' | 'preview';
  readonly onMessage: vscode.Event<FromWebview>;
  post(msg: ToWebview): void;
  clearQueue(): void;
}

/**
 * Before a webview is ready, only engine commands and the rendered html are worth
 * queueing; everything else is re-sent in full when it reports `ready`.
 */
export function enqueue(queue: ToWebview[], msg: ToWebview): void {
  switch (msg.type) {
    case 'html':
      for (let i = queue.length - 1; i >= 0; i--) {
        if (queue[i].type === 'html') {
          queue.splice(i, 1);
        }
      }
      queue.push(msg);
      break;
    case 'play':
    case 'pause':
    case 'next':
    case 'prev':
    case 'stop':
      queue.push(msg);
      break;
  }
}

const STATES = new Set(['stopped', 'playing', 'paused']);
const COMMANDS = new Set(['playPause', 'next', 'previous', 'stop']);
const isIndex = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1e7;

/**
 * Messages from webviews are treated as untrusted input: anything malformed or
 * out of range is dropped before the extension acts on it.
 */
export function isValidMessage(m: unknown): m is FromWebview {
  if (!m || typeof m !== 'object') {
    return false;
  }
  const msg = m as Record<string, unknown>;
  switch (msg.type) {
    case 'ready':
      return true;
    case 'position':
      return isIndex(msg.loadId) && isIndex(msg.index);
    case 'state':
      return isIndex(msg.loadId) && isIndex(msg.index) && STATES.has(msg.state as string);
    case 'command':
      return COMMANDS.has(msg.command as string);
    case 'playFromLine':
      return isIndex(msg.line);
    case 'openLink':
      return typeof msg.href === 'string' && msg.href.length > 0 && msg.href.length <= 2048;
    case 'settings':
      return (
        typeof msg.rate === 'number' &&
        Number.isFinite(msg.rate) &&
        msg.rate >= 0.5 &&
        msg.rate <= 2 &&
        typeof msg.voice === 'string' &&
        msg.voice.length <= 200
      );
    case 'error':
      return typeof msg.message === 'string';
    default:
      return false;
  }
}
