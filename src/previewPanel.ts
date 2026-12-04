import * as vscode from 'vscode';
import * as path from 'path';
import { FromWebview, PlayerHost, ToWebview, enqueue } from './protocol';
import { getNonce, playerMarkup } from './webviewHtml';

/**
 * A rendered preview of the loaded markdown document with a floating player in
 * its top-right corner. While open, it is the speech engine.
 */
export class PreviewPanel implements PlayerHost, vscode.Disposable {
  public static readonly viewType = 'mdReadAloud.preview';
  public readonly kind = 'preview' as const;

  private panel: vscode.WebviewPanel | undefined;
  private ready = false;
  private queue: ToWebview[] = [];
  private doc: vscode.TextDocument | undefined;
  private renderSeq = 0;
  private rootsKey = '';
  private panelDisposables: vscode.Disposable[] = [];

  private readonly _onMessage = new vscode.EventEmitter<FromWebview>();
  public readonly onMessage = this._onMessage.event;

  private readonly _onDidClose = new vscode.EventEmitter<void>();
  public readonly onDidClose = this._onDidClose.event;

  constructor(private readonly extensionUri: vscode.Uri) {}

  get isOpen(): boolean {
    return this.panel !== undefined;
  }

  get document(): vscode.TextDocument | undefined {
    return this.doc;
  }

  get viewColumn(): vscode.ViewColumn | undefined {
    return this.panel?.viewColumn;
  }

  /**
   * Opens the preview in `column` (moving it there if it is already open) and renders `doc`.
   * `ViewColumn.Active` replaces the editor's tab view, like the built-in "Open Preview".
   */
  async show(doc: vscode.TextDocument, column: vscode.ViewColumn, preserveFocus: boolean): Promise<void> {
    if (!this.panel) {
      this.createPanel(doc, column, preserveFocus);
    } else {
      this.panel.reveal(column, preserveFocus);
    }
    await this.render(doc);
  }

  /** Re-renders the preview for `doc` (e.g. after an edit or switching documents). */
  async render(doc: vscode.TextDocument): Promise<void> {
    if (!this.panel) {
      return;
    }
    this.doc = doc;
    this.panel.title = `Read Aloud: ${path.basename(doc.uri.path)}`;
    const options = this.webviewOptions(doc);
    const rootsKey = (options.localResourceRoots ?? []).map((u) => u.toString()).join('|');
    if (rootsKey !== this.rootsKey) {
      this.rootsKey = rootsKey;
      this.panel.webview.options = options;
    }
    const seq = ++this.renderSeq;
    let html: string;
    try {
      html = await vscode.commands.executeCommand<string>('markdown.api.render', blankFrontMatter(doc.getText()));
    } catch {
      // Built-in markdown extension disabled: fall back to plain text.
      html = `<pre>${escapeHtml(doc.getText())}</pre>`;
    }
    if (seq !== this.renderSeq || !this.panel) {
      return; // a newer render started, or the panel was closed
    }
    this.post({ type: 'html', html: this.resolveResources(html ?? '', doc, this.panel.webview) });
  }

  post(msg: ToWebview): void {
    if (this.panel && this.ready) {
      void this.panel.webview.postMessage(msg);
    } else if (this.panel) {
      enqueue(this.queue, msg);
    }
  }

  clearQueue(): void {
    // Keep the latest rendered html so the preview isn't blank once it loads.
    this.queue = this.queue.filter((m) => m.type === 'html');
  }

  close(): void {
    this.panel?.dispose();
  }

  private createPanel(doc: vscode.TextDocument, column: vscode.ViewColumn, preserveFocus: boolean): void {
    const panel = vscode.window.createWebviewPanel(
      PreviewPanel.viewType,
      `Read Aloud: ${path.basename(doc.uri.path)}`,
      { viewColumn: column, preserveFocus },
      { ...this.webviewOptions(doc), retainContextWhenHidden: true, enableFindWidget: true },
    );
    panel.iconPath = {
      light: vscode.Uri.joinPath(this.extensionUri, 'images', 'headphones-light.svg'),
      dark: vscode.Uri.joinPath(this.extensionUri, 'images', 'headphones-dark.svg'),
    };
    this.panel = panel;
    this.rootsKey = (this.webviewOptions(doc).localResourceRoots ?? []).map((u) => u.toString()).join('|');
    this.ready = false;
    this.queue = [];
    panel.webview.html = this.getHtml(panel.webview);

    this.panelDisposables.push(
      panel.webview.onDidReceiveMessage((msg: FromWebview) => {
        if (msg.type === 'ready') {
          this.ready = true;
          this._onMessage.fire(msg);
          const pending = this.queue;
          this.queue = [];
          for (const m of pending) {
            void panel.webview.postMessage(m);
          }
          return;
        }
        if (msg.type === 'openLink') {
          void this.openLink(msg.href);
          return;
        }
        this._onMessage.fire(msg);
      }),
      panel.onDidDispose(() => {
        this.panel = undefined;
        this.ready = false;
        this.queue = [];
        this.doc = undefined;
        for (const d of this.panelDisposables) {
          d.dispose();
        }
        this.panelDisposables = [];
        this._onDidClose.fire();
      }),
    );
  }

  private webviewOptions(doc: vscode.TextDocument): vscode.WebviewOptions {
    const roots = [vscode.Uri.joinPath(this.extensionUri, 'media')];
    for (const f of vscode.workspace.workspaceFolders ?? []) {
      roots.push(f.uri);
    }
    if (doc.uri.scheme === 'file') {
      roots.push(vscode.Uri.joinPath(doc.uri, '..'));
    }
    return { enableScripts: true, localResourceRoots: roots };
  }

  /** Rewrites relative image sources so the webview can load them. */
  private resolveResources(html: string, doc: vscode.TextDocument, webview: vscode.Webview): string {
    const docDir = vscode.Uri.joinPath(doc.uri, '..');
    const root = vscode.workspace.getWorkspaceFolder(doc.uri)?.uri ?? docDir;
    return html.replace(/(<(?:img|source|video|audio)\b[^>]*?\ssrc=")([^"]*)(")/gi, (m, pre: string, src: string, post: string) => {
      if (!src || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src)) {
        return m; // absolute URL (https:, data:, …)
      }
      try {
        const clean = decodeURIComponent(src.replace(/[?#].*$/, ''));
        const uri = clean.startsWith('/') ? vscode.Uri.joinPath(root, clean) : vscode.Uri.joinPath(docDir, clean);
        return pre + webview.asWebviewUri(uri).toString() + post;
      } catch {
        return m;
      }
    });
  }

  private async openLink(href: string): Promise<void> {
    if (/^(https?|mailto):/i.test(href)) {
      await vscode.env.openExternal(vscode.Uri.parse(href));
      return;
    }
    if (!this.doc || /^[a-z][a-z0-9+.-]*:/i.test(href)) {
      return;
    }
    const [file] = href.split('#');
    const target = file.startsWith('/')
      ? vscode.Uri.joinPath(vscode.workspace.getWorkspaceFolder(this.doc.uri)?.uri ?? this.doc.uri, decodeURIComponent(file))
      : vscode.Uri.joinPath(this.doc.uri, '..', decodeURIComponent(file));
    await vscode.commands.executeCommand('vscode.open', target, { viewColumn: vscode.ViewColumn.One });
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = getNonce();
    const media = vscode.Uri.joinPath(this.extensionUri, 'media');
    const uri = (f: string) => webview.asWebviewUri(vscode.Uri.joinPath(media, f));
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: data:; media-src ${webview.cspSource} https:; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${uri('player.css')}" rel="stylesheet">
  <link href="${uri('preview.css')}" rel="stylesheet">
  <title>Read Aloud Preview</title>
</head>
<body class="preview">
  <main id="content" class="markdown-body"></main>
  <div class="floating" id="floating">
    ${playerMarkup()}
  </div>
  <script nonce="${nonce}" src="${uri('preview.js')}"></script>
  <script nonce="${nonce}" src="${uri('player.js')}"></script>
</body>
</html>`;
  }

  dispose(): void {
    this.panel?.dispose();
    this._onMessage.dispose();
    this._onDidClose.dispose();
  }
}

/**
 * Hides YAML front matter (as VS Code's preview does) by blanking its lines, so the
 * rendered blocks keep their `data-line` numbers.
 */
export function blankFrontMatter(text: string): string {
  const m = /^---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/.exec(text);
  return m ? m[0].replace(/[^\r\n]/g, '') + text.slice(m[0].length) : text;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
