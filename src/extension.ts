import * as vscode from 'vscode';
import { PlayerViewProvider } from './playerViewProvider';
import { ReadAloudController } from './readAloudController';

export function activate(context: vscode.ExtensionContext) {
  const player = new PlayerViewProvider(context.extensionUri);
  context.subscriptions.push(
    player,
    vscode.window.registerWebviewViewProvider(PlayerViewProvider.viewId, player, {
      // Keep the speech engine alive when the panel is hidden or another panel tab is shown.
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );

  const controller = new ReadAloudController(player);
  context.subscriptions.push(
    controller,
    vscode.commands.registerCommand('mdReadAloud.playPause', () => controller.playPause()),
    vscode.commands.registerCommand('mdReadAloud.readFromCursor', () => controller.readFromCursor()),
    vscode.commands.registerCommand('mdReadAloud.next', () => controller.next()),
    vscode.commands.registerCommand('mdReadAloud.previous', () => controller.previous()),
    vscode.commands.registerCommand('mdReadAloud.stop', () => controller.stop()),
  );

  // Used by the integration smoke test.
  return { isPlayerResolved: () => player.isResolved, snapshot: () => controller.snapshot() };
}

export function deactivate(): void {
  // Disposables registered on the context are cleaned up by VS Code.
}
