import * as vscode from 'vscode';
import { PlayerViewProvider } from './playerViewProvider';
import { PreviewPanel } from './previewPanel';
import { ReadAloudController } from './readAloudController';

export function activate(context: vscode.ExtensionContext) {
  const panel = new PlayerViewProvider(context.extensionUri);
  const preview = new PreviewPanel(context.extensionUri);
  context.subscriptions.push(
    panel,
    preview,
    vscode.window.registerWebviewViewProvider(PlayerViewProvider.viewId, panel, {
      // Keep the speech engine alive when the panel is hidden or another panel tab is shown.
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );

  const controller = new ReadAloudController(panel, preview);
  context.subscriptions.push(
    controller,
    vscode.commands.registerCommand('mdReadAloud.playPause', () => controller.playPause()),
    vscode.commands.registerCommand('mdReadAloud.readFromCursor', () => controller.readFromCursor()),
    vscode.commands.registerCommand('mdReadAloud.next', () => controller.next()),
    vscode.commands.registerCommand('mdReadAloud.previous', () => controller.previous()),
    vscode.commands.registerCommand('mdReadAloud.stop', () => controller.stop()),
    vscode.commands.registerCommand('mdReadAloud.readAloud', () => controller.readAloud()),
    vscode.commands.registerCommand('mdReadAloud.showSource', () => controller.showSource()),
    vscode.commands.registerCommand('mdReadAloud.openPreview', () => controller.openPreview()),
  );

  // Test hook for the integration smoke test; not exposed to other extensions in production.
  if (context.extensionMode === vscode.ExtensionMode.Production) {
    return undefined;
  }
  return {
    isPlayerResolved: () => panel.isResolved,
    isPreviewOpen: () => preview.isOpen,
    snapshot: () => controller.snapshot(),
  };
}

export function deactivate(): void {
  // Disposables registered on the context are cleaned up by VS Code.
}
