# Markdown Read Aloud

Listen to your markdown files. A small player shows up in the bottom panel when you open a `.md` file. It reads the document sentence by sentence and highlights each sentence in the editor as it is read.

Speech comes from the speech engine built into VS Code (the Web Speech API in Chromium), which uses your operating system's voices. Nothing is sent to a cloud service.

## Features

- **Player panel**: previous sentence, play/pause, next sentence, a speed setting (0.5×–2×) and a voice picker.
- **🎧 Read Aloud button**: click the headphones in the editor title bar. The editor switches to a rendered preview, a compact player appears in its top-right corner, and reading starts from your cursor. The sentence being read is highlighted in the preview. Double-click a paragraph to read from there, and use **Open Source** (in the preview's title bar) to go back to editing while it keeps reading.
- **Preview beside the editor**: `Cmd+Alt+V` / `Ctrl+Alt+V` opens the same preview next to the editor instead. The sentence is then highlighted in both.
- **Starts at your cursor**: playback begins at the sentence under the cursor.
- **Follow along**: the current sentence is highlighted, and the editor scrolls to keep it visible.
- **Understands markdown**: markdown syntax isn't read out. Link text, image alt text, list items and table rows are read; front matter and HTML comments are skipped. Code blocks are announced ("JavaScript code, 12 lines", "Mermaid diagram"), while short commands like `npm install` are read out. See `mdReadAloud.readCodeBlocks`.
- **Keeps reading while you edit**: changing the document doesn't stop playback.

## Commands & shortcuts

| Command | macOS | Windows / Linux |
| --- | --- | --- |
| Read Aloud: Play / Pause | `Cmd+Alt+R` | `Ctrl+Alt+R` |
| Read Aloud: Next Sentence | `Cmd+Alt+]` | `Ctrl+Alt+]` |
| Read Aloud: Previous Sentence | `Cmd+Alt+[` | `Ctrl+Alt+[` |
| Read Aloud: Stop | `Cmd+Alt+.` | `Ctrl+Alt+.` |
| Read Aloud (🎧: preview in place and start reading) | editor title bar | editor title bar |
| Read Aloud: Open Preview with Player (beside) | `Cmd+Alt+V` | `Ctrl+Alt+V` |
| Read Aloud: Read From Cursor | editor context menu | editor context menu |

There is also a **Read Aloud** item in the status bar.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `mdReadAloud.autoReveal` | `true` | Open the player panel when a markdown file is opened. |
| `mdReadAloud.autoOpenPreview` | `false` | Open the preview (with its floating player) instead when a markdown file is opened. |
| `mdReadAloud.rate` | `1` | Speech rate (0.5–2). |
| `mdReadAloud.voice` | `""` | Voice name. Empty means the system default. |
| `mdReadAloud.readCodeBlocks` | `smart` | `smart` reads 1–2 line shell commands and announces other code; `announce` always announces; `skip` leaves code out; `read` reads every line. |
| `mdReadAloud.followAlong` | `true` | Scroll the editor to the sentence being read. |

## Requirements

- **macOS / Windows**: works out of the box with the system voices.
- **Linux**: install `speech-dispatcher` and a synthesizer such as `espeak-ng`, then restart VS Code. If no voices are found, the player shows a notice.

## Privacy & security

Everything runs locally: there is no telemetry, no network access, and no code execution. The preview is sandboxed and sanitizes any HTML in your markdown. See [SECURITY.md](SECURITY.md) for details and how to report a vulnerability.

## Development

```bash
npm install
npm test          # compile + unit tests for the markdown segmenter
```

Press **F5** in VS Code to launch an Extension Development Host. It opens the `sample/` folder, which contains a test document.

Package a `.vsix` with `npm run package`.
