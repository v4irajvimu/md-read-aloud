import * as vscode from 'vscode';

export type PlaybackState = 'stopped' | 'playing' | 'paused';

/** Messages sent from the extension to the webview player. */
export type ToWebview =
  | { type: 'load'; loadId: number; texts: string[]; index: number; title: string }
  | { type: 'update'; texts: string[]; index: number }
  | { type: 'play'; index?: number }
  | { type: 'pause' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'stop' }
  | { type: 'clear' }
  | { type: 'settings'; rate: number; voice: string };

/** Messages sent from the webview player to the extension. */
export type FromWebview =
  | { type: 'ready' }
  | { type: 'position'; loadId: number; index: number }
  | { type: 'state'; loadId: number; state: PlaybackState; index: number }
  | { type: 'command'; command: 'playPause' | 'next' | 'previous' | 'stop' }
  | { type: 'settings'; rate: number; voice: string }
  | { type: 'error'; message: string };

export class PlayerViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {
  public static readonly viewId = 'mdReadAloud.player';

  private view: vscode.WebviewView | undefined;
  private ready = false;
  private queue: ToWebview[] = [];
  private readonly disposables: vscode.Disposable[] = [];

  private readonly _onMessage = new vscode.EventEmitter<FromWebview>();
  /** Fires for every message from the webview. `ready` fires before queued messages are flushed. */
  public readonly onMessage = this._onMessage.event;

  private readonly _onDidDispose = new vscode.EventEmitter<void>();
  public readonly onDidDispose = this._onDidDispose.event;

  constructor(private readonly extensionUri: vscode.Uri) {}

  get isResolved(): boolean {
    return this.view !== undefined;
  }

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    this.ready = false;
    const mediaRoot = vscode.Uri.joinPath(this.extensionUri, 'media');
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [mediaRoot],
    };
    webviewView.webview.html = this.getHtml(webviewView.webview, mediaRoot);

    this.disposables.push(
      webviewView.webview.onDidReceiveMessage((msg: FromWebview) => {
        if (msg.type === 'ready') {
          this.ready = true;
          this._onMessage.fire(msg);
          const pending = this.queue;
          this.queue = [];
          for (const m of pending) {
            void webviewView.webview.postMessage(m);
          }
          return;
        }
        this._onMessage.fire(msg);
      }),
      webviewView.onDidDispose(() => {
        this.view = undefined;
        this.ready = false;
        this._onDidDispose.fire();
      }),
    );
  }

  /** Posts a message, queueing it until the webview has loaded. */
  post(msg: ToWebview): void {
    if (this.view && this.ready) {
      void this.view.webview.postMessage(msg);
    } else {
      this.queue.push(msg);
    }
  }

  /** Drops queued messages (e.g. when switching documents before the view loads). */
  clearQueue(): void {
    this.queue = [];
  }

  /** Shows the player without taking focus from the editor. */
  async reveal(): Promise<void> {
    if (this.view) {
      this.view.show(true);
      return;
    }
    try {
      await vscode.commands.executeCommand(`${PlayerViewProvider.viewId}.open`, { preserveFocus: true });
    } catch {
      // Older VS Code builds lack the `.open` view command; fall back to focus + restore.
      await vscode.commands.executeCommand(`${PlayerViewProvider.viewId}.focus`);
      await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');
    }
  }

  private getHtml(webview: vscode.Webview, mediaRoot: vscode.Uri): string {
    const nonce = getNonce();
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'player.js'));
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'player.css'));
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${styleUri}" rel="stylesheet">
  <title>Read Aloud</title>
</head>
<body>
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
      <label>Speed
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
      <label>Voice
        <select id="voice" title="Voice"><option value="">System default</option></select>
      </label>
    </div>
  </div>
  <div id="now" class="now" title=""></div>
  <div id="notice" class="notice" hidden></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }

  dispose(): void {
    this._onMessage.dispose();
    this._onDidDispose.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 32; i++) {
    s += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return s;
}
