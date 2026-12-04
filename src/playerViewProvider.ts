import * as vscode from 'vscode';
import { FromWebview, PlayerHost, ToWebview, enqueue, isValidMessage } from './protocol';
import { contentSecurityPolicy, getNonce, playerMarkup } from './webviewHtml';

/** The player in the bottom panel ("Read Aloud" view). */
export class PlayerViewProvider implements vscode.WebviewViewProvider, PlayerHost, vscode.Disposable {
  public static readonly viewId = 'mdReadAloud.player';
  public readonly kind = 'panel' as const;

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
      webviewView.webview.onDidReceiveMessage((msg: unknown) => {
        if (!isValidMessage(msg)) {
          return;
        }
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
      enqueue(this.queue, msg);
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
  <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(webview.cspSource, nonce)}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${styleUri}" rel="stylesheet">
  <title>Read Aloud</title>
</head>
<body class="panel">
  ${playerMarkup()}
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
