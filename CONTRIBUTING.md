# Contributing

Thanks for helping improve Markdown Read Aloud!

## Setup

```bash
git clone https://github.com/v4irajvimu/md-read-aloud.git
cd md-read-aloud
npm install
```

Press **F5** in VS Code to start an Extension Development Host. It opens the `sample/` folder:

- `test.md` exercises most features and edge cases.
- `demo.md` is the realistic document used for the screenshots in `images/screenshots/` and the user guide.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run compile` | Type-check and build to `out/` |
| `npm run watch` | Rebuild on change |
| `npm test` | Build and run the unit tests (Node's built-in test runner) |
| `npm run package` | Build a `.vsix` with `vsce` |
| `npm run release:verify` | Check that your Microsoft Entra ID sign-in can publish |
| `npm run release:publish` | Publish to the Marketplace with Microsoft Entra ID |
| `npm run release:openvsx:namespace` | One-time: create the `VimukthiJayasinghe` namespace on Open VSX |
| `npm run release:openvsx -- md-read-aloud-<version>.vsix` | Publish a built `.vsix` to Open VSX (for Cursor and other editors). Needs `OVSX_PAT` set |

## Project layout

| Path | Purpose |
| --- | --- |
| `src/markdownSegmenter.ts` | Turns Markdown into speakable sentences with source ranges. Pure, with no `vscode` import, and unit-tested. |
| `src/readAloudController.ts` | Owns the reading session, editor highlighting, commands and the status bar. |
| `src/previewPanel.ts` | The preview webview: rendering, resources, links. |
| `src/playerViewProvider.ts` | The bottom-panel player webview. |
| `src/protocol.ts` | Message types between the extension and webviews, and their validation. |
| `media/player.js` | The speech engine and player UI (shared by both webviews). |
| `media/preview.js` | Preview rendering, HTML sanitizing, sentence highlighting. |

## Guidelines

- **Tests:** add or update tests in `src/test/` for any change to how text is segmented or cleaned.
- **Untrusted input:** treat Markdown content and webview messages as untrusted. Keep regexes bounded (see the ReDoS regression test), and don't loosen the Content Security Policy or the sanitizer.
- **Dependencies:** keep the extension free of runtime dependencies where possible.
- **Before opening a pull request**, run `npm test` and `npm audit`.

## Releasing

See [docs/PUBLISHING.md](docs/PUBLISHING.md) for the release checklist, the two ways to publish to the VS Code Marketplace (uploading in the browser, or the command line with Microsoft Entra ID; personal access tokens no longer work), and publishing to Open VSX so the extension shows up in Cursor and other VS Code-based editors.
