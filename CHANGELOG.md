# Changelog

All notable changes to this extension are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-04

First public release.

### Added

- **🎧 Read Aloud button** in the editor title bar. It switches the file to a preview in place, shows the floating player and starts reading from the cursor.
- **Floating player** in the preview's top-right corner: previous / play-pause / next sentence, a progress indicator, speed (0.5×–2×) and voice selection.
- **Sentence highlighting**: a box around the current sentence in the preview and a highlight in the editor, with automatic scrolling.
- **Preview** rendered with VS Code's built-in Markdown engine. Front matter is hidden. Double-click a paragraph to read from there, and use **Open Source** to return to the editor.
- **Read Aloud panel** in the bottom panel that mirrors the player, plus a status bar item.
- **Markdown-aware reading**: syntax is stripped, and link text, image alt text, lists, block quotes and table rows are read. Front matter, comments and `<script>`/`<style>` are skipped. Very long sentences are split into natural pieces.
- **Smart code blocks** (`mdReadAloud.readCodeBlocks`, default `smart`): short shell commands are read, and other code is announced with its language and length.
- Playback continues while the document is edited.
- Keyboard shortcuts and settings for speed, voice, code blocks, follow-along and automatic preview.
- Support for `.md` files assigned to other languages by other extensions (e.g. Nuxt MDC `mdc`, MDX, Copilot prompt files).

### Security

- Strict Content Security Policy in all webviews, and sanitization of HTML in rendered Markdown.
- File links are confined to the document's workspace folder. Web links go through VS Code's trusted-domain prompt, and `command:` links are never followed.
- Messages from webviews are validated, and script nonces are cryptographically random.
- Protection against regular-expression denial of service when parsing hostile Markdown, with regression tests.
- Declared safe for Restricted Mode (untrusted workspaces).
