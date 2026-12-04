# Markdown Read Aloud

Listen to your markdown files. A small player shows up in the bottom panel when you open a `.md` file. It reads the document sentence by sentence and highlights each sentence in the editor as it is read.

Speech comes from the speech engine built into VS Code (the Web Speech API in Chromium), which uses your operating system's voices. Nothing is sent to a cloud service.

## Features

- **Player panel**: stop, previous sentence, play/pause, next sentence, a speed setting (0.5×–2×) and a voice picker.
- **Preview with a floating player**: click the preview button in the editor title bar (or press `Cmd+Alt+V` / `Ctrl+Alt+V`) to open a rendered preview beside the editor, with a compact player in its top-right corner. The sentence being read is highlighted in both the preview and the editor. Double-click a paragraph in the preview to start reading from there.
- **Starts at your cursor**: playback begins at the sentence under the cursor.
- **Follow along**: the current sentence is highlighted, and the editor scrolls to keep it visible.
- **Understands markdown**: markdown syntax isn't read out. Link text, image alt text, list items and table rows are read; front matter and HTML comments are skipped. Code blocks are announced ("python code block").
- **Keeps reading while you edit**: changing the document doesn't stop playback.

## Commands & shortcuts

| Command | macOS | Windows / Linux |
| --- | --- | --- |
| Read Aloud: Play / Pause | `Cmd+Alt+R` | `Ctrl+Alt+R` |
| Read Aloud: Next Sentence | `Cmd+Alt+]` | `Ctrl+Alt+]` |
| Read Aloud: Previous Sentence | `Cmd+Alt+[` | `Ctrl+Alt+[` |
| Read Aloud: Stop | `Cmd+Alt+.` | `Ctrl+Alt+.` |
| Read Aloud: Open Preview with Player | `Cmd+Alt+V` | `Ctrl+Alt+V` |
| Read Aloud: Read From Cursor | editor context menu | editor context menu |

There is also a play button in the editor title bar and a **Read Aloud** item in the status bar.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `mdReadAloud.autoReveal` | `true` | Open the player panel when a markdown file is opened. |
| `mdReadAloud.autoOpenPreview` | `false` | Open the preview (with its floating player) instead when a markdown file is opened. |
| `mdReadAloud.rate` | `1` | Speech rate (0.5–2). |
| `mdReadAloud.voice` | `""` | Voice name. Empty means the system default. |
| `mdReadAloud.readCodeBlocks` | `announce` | `skip`, `announce` or `read`. |
| `mdReadAloud.followAlong` | `true` | Scroll the editor to the sentence being read. |

## Requirements

- **macOS / Windows**: works out of the box with the system voices.
- **Linux**: install `speech-dispatcher` and a synthesizer such as `espeak-ng`, then restart VS Code. If no voices are found, the player shows a notice.

## Development

```bash
npm install
npm test          # compile + unit tests for the markdown segmenter
```

Press **F5** in VS Code to launch an Extension Development Host. It opens the `sample/` folder, which contains a test document.

Package a `.vsix` with `npm run package`.
