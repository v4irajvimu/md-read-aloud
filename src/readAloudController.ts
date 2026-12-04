import * as vscode from 'vscode';
import * as path from 'path';
import { CodeBlockMode, Segment, segment, segmentIndexAt } from './markdownSegmenter';
import { FromWebview, PlaybackState, PlayerViewProvider } from './playerViewProvider';

const CONFIG = 'mdReadAloud';
const REPARSE_DELAY_MS = 400;

/**
 * Markdown-family language ids. Other extensions often claim `.md` files for
 * their own language (Nuxt MDC maps `*.md` to `mdc`; Copilot uses `prompt`,
 * `instructions`, … for `*.prompt.md` etc.), so the language id alone is not enough.
 */
const MARKDOWN_LANGUAGES = new Set([
  'markdown',
  'mdc',
  'mdx',
  'quarto',
  'rmd',
  'prompt',
  'instructions',
  'chatagent',
  'chatmode',
  'skill',
]);
const MARKDOWN_EXTENSIONS = /\.(md|markdown|mdown|mkd|mkdn|mdwn|mdx|mdc|qmd|rmd)$/i;

function isMarkdown(doc: vscode.TextDocument | undefined): doc is vscode.TextDocument {
  return !!doc && (MARKDOWN_LANGUAGES.has(doc.languageId) || MARKDOWN_EXTENSIONS.test(doc.uri.path));
}

/**
 * Owns the reading session: which document is loaded, its sentences, the current
 * sentence and playback state. Speech itself happens in the webview player.
 */
export class ReadAloudController implements vscode.Disposable {
  private doc: vscode.TextDocument | undefined;
  private segments: Segment[] = [];
  private index = 0;
  private state: PlaybackState = 'stopped';
  private loadId = 0;
  /** Source offset of the current sentence, kept in step with edits. */
  private anchor: number | undefined;
  private reparseTimer: NodeJS.Timeout | undefined;
  private readonly revealedFor = new Set<string>();
  private readonly decoration: vscode.TextEditorDecorationType;
  private readonly statusBar: vscode.StatusBarItem;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(private readonly player: PlayerViewProvider) {
    this.decoration = vscode.window.createTextEditorDecorationType({
      backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
      borderRadius: '2px',
      overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.findMatchForeground'),
      overviewRulerLane: vscode.OverviewRulerLane.Center,
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
    });

    this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.statusBar.command = 'mdReadAloud.playPause';

    this.disposables.push(
      this.decoration,
      this.statusBar,
      player.onMessage((m) => this.onWebviewMessage(m)),
      player.onDidDispose(() => this.setState('stopped')),
      vscode.window.onDidChangeActiveTextEditor((ed) => this.onActiveEditorChanged(ed)),
      vscode.window.onDidChangeVisibleTextEditors(() => this.applyHighlight()),
      vscode.workspace.onDidChangeTextDocument((e) => this.onDocumentChanged(e)),
      vscode.workspace.onDidCloseTextDocument((d) => {
        if (d === this.doc) {
          this.unload();
        }
      }),
      vscode.window.tabGroups.onDidChangeTabs(() => this.onTabsChanged()),
      vscode.workspace.onDidChangeConfiguration((e) => this.onConfigChanged(e)),
    );

    this.onActiveEditorChanged(vscode.window.activeTextEditor);
  }

  // ---------------------------------------------------------------- commands

  async playPause(): Promise<void> {
    if (!(await this.prepare())) {
      return;
    }
    if (this.state === 'playing') {
      this.player.post({ type: 'pause' });
      this.setState('paused');
    } else if (this.state === 'paused') {
      this.player.post({ type: 'play', index: this.index });
      this.setState('playing');
    } else {
      this.startAt(this.cursorIndex() ?? 0);
    }
  }

  async readFromCursor(): Promise<void> {
    if (!(await this.prepare())) {
      return;
    }
    this.startAt(this.cursorIndex() ?? this.index);
  }

  next(): void {
    if (this.doc) {
      this.player.post({ type: 'next' });
    }
  }

  previous(): void {
    if (this.doc) {
      this.player.post({ type: 'prev' });
    }
  }

  stop(): void {
    if (!this.doc) {
      return;
    }
    this.player.post({ type: 'stop' });
    this.setState('stopped');
  }

  // ---------------------------------------------------------------- loading

  /** Makes sure the active markdown document is loaded and the player exists. */
  private async prepare(): Promise<boolean> {
    const active = vscode.window.activeTextEditor?.document;
    if (isMarkdown(active) && active !== this.doc) {
      this.load(active);
    }
    if (!this.doc) {
      void vscode.window.showInformationMessage('Open a markdown file to read it aloud.');
      return false;
    }
    if (this.segments.length === 0) {
      void vscode.window.showInformationMessage('There is nothing to read in this file.');
      return false;
    }
    if (!this.player.isResolved) {
      // Speech runs in the webview, so it has to exist before we can play.
      await this.player.reveal();
    }
    return true;
  }

  private startAt(index: number): void {
    const i = Math.max(0, Math.min(index, this.segments.length - 1));
    this.player.post({ type: 'play', index: i });
    this.index = i;
    this.setState('playing');
  }

  private load(doc: vscode.TextDocument): void {
    if (this.doc && this.state !== 'stopped') {
      this.player.post({ type: 'stop' });
    }
    this.player.clearQueue();
    this.doc = doc;
    this.segments = segment(doc.getText(), { codeBlocks: this.codeBlockMode() });
    this.index = 0;
    this.anchor = undefined;
    this.state = 'stopped';
    this.loadId++;
    this.sendLoad();
    this.applyHighlight();
    this.updateUi();
  }

  private sendLoad(): void {
    if (!this.doc) {
      return;
    }
    this.player.post({
      type: 'load',
      loadId: this.loadId,
      texts: this.segments.map((s) => s.text),
      index: this.index,
      title: path.basename(this.doc.uri.path),
    });
  }

  private unload(): void {
    if (!this.doc) {
      return;
    }
    this.player.post({ type: 'stop' });
    this.player.post({ type: 'clear' });
    this.doc = undefined;
    this.segments = [];
    this.index = 0;
    this.anchor = undefined;
    this.loadId++;
    this.setState('stopped');
  }

  private reparse(): void {
    if (!this.doc) {
      return;
    }
    this.segments = segment(this.doc.getText(), { codeBlocks: this.codeBlockMode() });
    if (this.segments.length === 0) {
      this.index = 0;
    } else if (this.anchor !== undefined) {
      this.index = segmentIndexAt(this.segments, this.anchor);
    } else {
      this.index = Math.min(this.index, this.segments.length - 1);
    }
    this.anchor = this.segments[this.index]?.start;
    // The player swaps its queue without interrupting the sentence being spoken.
    this.player.post({ type: 'update', texts: this.segments.map((s) => s.text), index: this.index });
    this.applyHighlight();
  }

  // ---------------------------------------------------------------- events

  private onWebviewMessage(m: FromWebview): void {
    switch (m.type) {
      case 'ready':
        this.player.post({ type: 'settings', ...this.speechSettings() });
        if (!this.doc && isMarkdown(vscode.window.activeTextEditor?.document)) {
          this.load(vscode.window.activeTextEditor!.document);
        } else {
          this.sendLoad();
        }
        break;
      case 'position':
        if (m.loadId !== this.loadId) {
          return;
        }
        this.index = m.index;
        this.anchor = this.segments[m.index]?.start;
        this.applyHighlight(true);
        this.updateUi();
        break;
      case 'state':
        if (m.loadId !== this.loadId) {
          return;
        }
        this.index = m.index;
        this.anchor = this.segments[m.index]?.start;
        this.setState(m.state);
        break;
      case 'command':
        void this.runPlayerCommand(m.command);
        break;
      case 'settings':
        void this.saveSpeechSettings(m.rate, m.voice);
        break;
      case 'error':
        void vscode.window.showWarningMessage(`Read Aloud: ${m.message}`);
        break;
    }
  }

  private async runPlayerCommand(cmd: 'playPause' | 'next' | 'previous' | 'stop'): Promise<void> {
    switch (cmd) {
      case 'playPause':
        return this.playPause();
      case 'next':
        return this.next();
      case 'previous':
        return this.previous();
      case 'stop':
        return this.stop();
    }
  }

  private onActiveEditorChanged(ed: vscode.TextEditor | undefined): void {
    const doc = ed?.document;
    if (isMarkdown(doc)) {
      if (doc !== this.doc) {
        this.load(doc);
      }
      const key = doc.uri.toString();
      if (!this.revealedFor.has(key) && vscode.workspace.getConfiguration(CONFIG).get<boolean>('autoReveal', true)) {
        this.revealedFor.add(key);
        void this.player.reveal();
      }
    }
    this.applyHighlight();
    this.updateUi();
  }

  private onDocumentChanged(e: vscode.TextDocumentChangeEvent): void {
    if (e.document !== this.doc || e.contentChanges.length === 0) {
      return;
    }
    if (this.anchor !== undefined) {
      // Apply from the end so earlier offsets stay valid.
      const changes = [...e.contentChanges].sort((a, b) => b.rangeOffset - a.rangeOffset);
      for (const c of changes) {
        if (c.rangeOffset + c.rangeLength <= this.anchor) {
          this.anchor += c.text.length - c.rangeLength;
        } else if (c.rangeOffset < this.anchor) {
          this.anchor = c.rangeOffset;
        }
      }
    }
    clearTimeout(this.reparseTimer);
    this.reparseTimer = setTimeout(() => this.reparse(), REPARSE_DELAY_MS);
  }

  private onTabsChanged(): void {
    if (!this.doc) {
      return;
    }
    const uri = this.doc.uri.toString();
    const stillOpen = vscode.window.tabGroups.all.some((g) =>
      g.tabs.some((t) => t.input instanceof vscode.TabInputText && t.input.uri.toString() === uri),
    );
    if (!stillOpen) {
      this.unload();
      const active = vscode.window.activeTextEditor?.document;
      if (isMarkdown(active)) {
        this.load(active);
      }
    }
  }

  private onConfigChanged(e: vscode.ConfigurationChangeEvent): void {
    if (e.affectsConfiguration(`${CONFIG}.rate`) || e.affectsConfiguration(`${CONFIG}.voice`)) {
      this.player.post({ type: 'settings', ...this.speechSettings() });
    }
    if (e.affectsConfiguration(`${CONFIG}.readCodeBlocks`)) {
      this.reparse();
    }
  }

  // ---------------------------------------------------------------- helpers

  private cursorIndex(): number | undefined {
    const ed = vscode.window.activeTextEditor;
    if (!ed || ed.document !== this.doc) {
      return undefined;
    }
    const i = segmentIndexAt(this.segments, this.doc.offsetAt(ed.selection.active));
    return i < 0 ? undefined : i;
  }

  private setState(state: PlaybackState): void {
    this.state = state;
    this.applyHighlight();
    this.updateUi();
  }

  private applyHighlight(reveal = false): void {
    const seg = this.state !== 'stopped' ? this.segments[this.index] : undefined;
    const follow = vscode.workspace.getConfiguration(CONFIG).get<boolean>('followAlong', true);
    let revealed = false;
    for (const ed of vscode.window.visibleTextEditors) {
      if (seg && this.doc && ed.document === this.doc) {
        const range = new vscode.Range(this.doc.positionAt(seg.start), this.doc.positionAt(seg.end));
        ed.setDecorations(this.decoration, [range]);
        if (reveal && follow && !revealed) {
          ed.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
          revealed = true;
        }
      } else {
        ed.setDecorations(this.decoration, []);
      }
    }
  }

  private updateUi(): void {
    const activeIsMd = isMarkdown(vscode.window.activeTextEditor?.document);
    void vscode.commands.executeCommand('setContext', 'mdReadAloud.activeIsMarkdown', activeIsMd);
    void vscode.commands.executeCommand('setContext', 'mdReadAloud.hasDocument', !!this.doc);
    void vscode.commands.executeCommand('setContext', 'mdReadAloud.playing', this.state === 'playing');

    if (this.state === 'playing') {
      this.statusBar.text = `$(debug-pause) Reading ${this.index + 1}/${this.segments.length}`;
      this.statusBar.tooltip = 'Pause reading aloud';
    } else if (this.state === 'paused') {
      this.statusBar.text = '$(play) Paused';
      this.statusBar.tooltip = 'Resume reading aloud';
    } else {
      this.statusBar.text = '$(unmute) Read Aloud';
      this.statusBar.tooltip = 'Read this markdown file aloud';
    }
    if (activeIsMd || this.state !== 'stopped') {
      this.statusBar.show();
    } else {
      this.statusBar.hide();
    }
  }

  private codeBlockMode(): CodeBlockMode {
    return vscode.workspace.getConfiguration(CONFIG).get<CodeBlockMode>('readCodeBlocks', 'announce');
  }

  private speechSettings(): { rate: number; voice: string } {
    const cfg = vscode.workspace.getConfiguration(CONFIG);
    return { rate: cfg.get<number>('rate', 1), voice: cfg.get<string>('voice', '') };
  }

  private async saveSpeechSettings(rate: number, voice: string): Promise<void> {
    const cfg = vscode.workspace.getConfiguration(CONFIG);
    if (cfg.get<number>('rate') !== rate) {
      await cfg.update('rate', rate, vscode.ConfigurationTarget.Global);
    }
    if (cfg.get<string>('voice') !== voice) {
      await cfg.update('voice', voice, vscode.ConfigurationTarget.Global);
    }
  }

  /** Snapshot for the integration smoke test. */
  snapshot(): { state: PlaybackState; index: number; total: number; file: string | undefined } {
    return { state: this.state, index: this.index, total: this.segments.length, file: this.doc?.uri.path };
  }

  dispose(): void {
    clearTimeout(this.reparseTimer);
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
