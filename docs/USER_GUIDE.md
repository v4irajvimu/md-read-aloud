# Markdown Read Aloud: Listen & Follow, User Guide

Markdown Read Aloud reads your Markdown files out loud inside Visual Studio Code. It highlights each sentence as it's spoken, so you can listen while you proofread, review documentation, or rest your eyes.

Everything runs on your computer, using your operating system's built-in voices. There is no account, no cloud service, and no data leaves your machine.

![Markdown Read Aloud reading a document, with the current sentence highlighted](../images/demo.gif)

## Contents

1. [Installation](#1-installation)
2. [Quick start](#2-quick-start)
3. [Three ways to listen](#3-three-ways-to-listen)
4. [The player](#4-the-player)
5. [Choosing where to start](#5-choosing-where-to-start)
6. [Following along](#6-following-along)
7. [What gets read](#7-what-gets-read)
8. [Voices and speed](#8-voices-and-speed)
9. [Settings](#9-settings)
10. [Keyboard shortcuts](#10-keyboard-shortcuts)
11. [Themes](#11-themes)
12. [Supported files](#12-supported-files)
13. [Troubleshooting](#13-troubleshooting)
14. [Privacy and security](#14-privacy-and-security)
15. [Getting help](#15-getting-help)

---

## 1. Installation

**From the Marketplace:** open the Extensions view (<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd> on macOS, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd> on Windows/Linux), search for **Markdown Read Aloud: Listen & Follow** (or *VimukthiJayasinghe*), and click **Install**.

You can also open Quick Open (<kbd>Cmd</kbd>+<kbd>P</kbd> or <kbd>Ctrl</kbd>+<kbd>P</kbd>) and run:

```text
ext install VimukthiJayasinghe.md-read-aloud
```

**From a `.vsix` file:** in the Extensions view, open the **…** menu, choose **Install from VSIX…**, and pick the file. Alternatively, run:

```bash
code --install-extension md-read-aloud-0.1.0.vsix
```

**Requirements:** you need VS Code 1.90 or later, plus speech voices on your system. macOS and Windows have them already. On Linux, see [Voices and speed](#8-voices-and-speed).

## 2. Quick start

1. Open a Markdown file.
2. Click the **🎧 headphones** button in the editor's title bar.
3. The file switches to a clean preview, a player appears in the top-right corner, and reading starts from your cursor.

![The headphones button in the editor title bar, and the Read Aloud item in the status bar](../images/screenshots/getting-started.png)

The **Read Aloud** item in the status bar (bottom right) shows your progress, such as *Reading 4/23*. Click it to pause or resume.

## 3. Three ways to listen

### Preview mode (🎧)

This is the best way to listen to a document. Clicking 🎧 replaces the editor with a rendered preview in the same tab group, the way VS Code's own **Open Preview** does.

![Preview mode, with its parts numbered](../images/screenshots/preview-mode.png)

1. **Floating player:** controls for playback, speed and voice. See [The player](#4-the-player).
2. **Current sentence:** the sentence being read is boxed, and the preview scrolls to keep it visible.
3. **Open Source:** switches back to the Markdown editor. Reading continues while you edit.
4. **Read Aloud tab:** the preview's tab. Close it to stop reading.

Click 🎧 again from the editor to return to the preview without restarting.

### Editor mode (<kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>R</kbd>)

To listen while staying in the Markdown source, press <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>R</kbd> (<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>R</kbd> on Windows/Linux). The current sentence is highlighted in the editor, and the player appears in the **Read Aloud** tab of the bottom panel.

![Listening in the editor, with the player in the bottom panel](../images/screenshots/editor-mode.png)

### Side by side (<kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>V</kbd>)

To see the source and the preview at the same time, press <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>V</kbd> (<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>V</kbd>), or run **Read Aloud: Open Preview with Player** from the Command Palette. The sentence is highlighted in both.

![Source and preview side by side](../images/screenshots/side-by-side.png)

> **Tip:** to open this side-by-side preview automatically for every Markdown file, turn on `mdReadAloud.autoOpenPreview`.

## 4. The player

![The player's controls, numbered](../images/screenshots/player.png)

| # | Control | What it does |
| --- | --- | --- |
| 1 | **Previous sentence** | Jumps back one sentence. |
| 2 | **Play / Pause** | Starts, pauses or resumes reading. Resuming starts the current sentence again from its beginning. |
| 3 | **Next sentence** | Skips ahead one sentence. A whole code block counts as one sentence, so one press skips it. |
| 4 | **Position** | Which sentence is being read, out of the total. The thin line along the bottom shows overall progress. |
| 5 | **Speed** | From 0.5× (slow) to 2× (fast). Takes effect immediately and is remembered. |
| 6 | **Voice** | Click **⋯** to show the voice picker. Your choice is remembered. |

The same controls appear in the bottom-panel player. Both always show the same state, because only one of them speaks at a time.

## 5. Choosing where to start

- **From the cursor:** reading starts at the sentence under your cursor. Click where you want to begin, then click 🎧 or press <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>R</kbd>.
- **From a paragraph in the preview:** double-click any paragraph, heading or list item.
- **From the context menu:** right-click in the editor and choose **Read From Cursor**.
- **Skipping around:** use the player's previous / next buttons, or <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>[</kbd> and <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>]</kbd>.

## 6. Following along

- **In the preview,** the sentence is surrounded by a box in your theme's accent color, and the box moves as reading progresses.
- **In the editor,** the sentence's source text is highlighted.
- **Both views scroll** to keep the sentence visible. To stop the editor from scrolling (for example while you edit elsewhere in the file), turn off `mdReadAloud.followAlong`.
- **Editing is safe.** You can edit while it reads: the text being spoken is updated, and playback continues from the same place.

## 7. What gets read

Markdown Read Aloud reads the *content* of your document, not its syntax.

| In your Markdown | What you hear |
| --- | --- |
| Headings, paragraphs, list items, block quotes | Their text, without `#`, `-`, `>` or other markers |
| **Bold**, *italic*, `inline code`, ~~strikethrough~~ | The text, without the formatting characters |
| `[link text](https://…)` | "link text" |
| A bare URL such as `https://example.com` | "link" |
| `![alt text](image.png)` | "alt text" |
| Tables | One row at a time, cells separated by short pauses: "city, none, City used when none is given" |
| Code blocks | Depends on the setting; see below |
| Front matter, HTML comments, `<script>`/`<style>`, horizontal rules | Skipped |
| Very long sentences | Split at natural pauses (commas, semicolons) so they're easier to follow |

### Code blocks

Reading code aloud symbol by symbol is rarely useful, so by default code blocks are handled in `smart` mode:

- **Short commands are read aloud.** This applies to a block of 1–2 short lines of shell commands or plain text, such as `npm install -g skycast`. A leading prompt like `$ ` isn't read.
- **Everything else is announced,** with its language and length, for example *"TypeScript code, 5 lines."*, *"Shell commands, 3 lines."* or *"Mermaid diagram."*

![A code block being announced, with the spoken text shown in the panel](../images/screenshots/code-blocks.png)

Change this with `mdReadAloud.readCodeBlocks`:

| Value | Behavior |
| --- | --- |
| `smart` *(default)* | Read short shell commands; announce other code. |
| `announce` | Always announce, never read. |
| `skip` | Leave code blocks out entirely. |
| `read` | Read every line of every code block. |

## 8. Voices and speed

Voices come from your operating system. Pick one from the player's **⋯** menu, or set `mdReadAloud.voice` to a voice's name.

**macOS:** open **System Settings → Accessibility → Spoken Content → System voice → Manage Voices…** to download more voices, including higher-quality "Enhanced" and "Premium" ones. Restart VS Code afterwards.

**Windows:** open **Settings → Time & language → Speech → Manage voices → Add voices**. Restart VS Code afterwards.

**Linux:** install Speech Dispatcher and a synthesizer, then restart VS Code:

```bash
# Debian / Ubuntu
sudo apt install speech-dispatcher espeak-ng
# Fedora
sudo dnf install speech-dispatcher espeak-ng
```

If no voices are available, the player shows a notice explaining what to install.

**Speed** can be changed at any time from the player (0.5×–2×) or with `mdReadAloud.rate`.

## 9. Settings

Open **Settings** (<kbd>Cmd</kbd>+<kbd>,</kbd> or <kbd>Ctrl</kbd>+<kbd>,</kbd>) and search for **Read Aloud**.

![Read Aloud settings](../images/screenshots/settings.png)

| Setting | Default | Description |
| --- | --- | --- |
| `mdReadAloud.readCodeBlocks` | `smart` | How code blocks are read. See [Code blocks](#code-blocks). |
| `mdReadAloud.rate` | `1` | Speech rate, from `0.5` to `2`. |
| `mdReadAloud.voice` | *(empty)* | Voice name. Empty uses the system default. |
| `mdReadAloud.followAlong` | `true` | Scroll the editor to keep the sentence being read visible. |
| `mdReadAloud.autoOpenPreview` | `false` | Open the preview beside the editor whenever a Markdown file is opened. |
| `mdReadAloud.autoReveal` | `true` | Show the Read Aloud panel at the bottom when a Markdown file is opened. |

## 10. Keyboard shortcuts

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| Play / Pause | <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>R</kbd> | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>R</kbd> |
| Next sentence | <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>]</kbd> | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>]</kbd> |
| Previous sentence | <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>[</kbd> | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>[</kbd> |
| Stop | <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>.</kbd> | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>.</kbd> |
| Open preview beside the editor | <kbd>Cmd</kbd>+<kbd>Alt</kbd>+<kbd>V</kbd> | <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>V</kbd> |

Playback shortcuts work whenever a Markdown file is loaded for reading, even while another panel has focus. The preview shortcut works while a Markdown file is active.

To change them, open **Keyboard Shortcuts** (<kbd>Cmd</kbd>+<kbd>K</kbd> <kbd>Cmd</kbd>+<kbd>S</kbd>) and search for **Read Aloud**. You can also give the 🎧 command (**Read Aloud**) a shortcut of your own there.

## 11. Themes

The player, the preview and the highlight all follow your VS Code theme: dark, light and high contrast.

![Markdown Read Aloud in a light theme](../images/screenshots/light-theme.png)

## 12. Supported files

Markdown Read Aloud works with files ending in `.md`, `.markdown`, `.mdown`, `.mkd`, `.mdx`, `.mdc`, `.qmd` and `.rmd`.

It also works when another extension has assigned Markdown files to its own language, for example Nuxt MDC (`mdc`), MDX, or Copilot prompt and instruction files.

## 13. Troubleshooting

**I don't hear anything.**
Check your system volume and output device. Then open the player's **⋯** menu and try a different voice; some voices only support certain languages. On Linux, make sure Speech Dispatcher is installed (see [Voices and speed](#8-voices-and-speed)).

**The 🎧 button is missing.**
When the editor is narrow, VS Code moves title-bar buttons into the **…** menu at the top right of the editor. You can also run **Read Aloud** from the Command Palette (<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>).

**The bottom player panel doesn't appear.**
Check that `mdReadAloud.autoReveal` is on. You can open it at any time: run **View: Open View…** from the Command Palette and choose **Read Aloud: Player**.

**Reading stopped when I switched files.**
This is by design: switching to a different Markdown file loads that file instead. Switching to a non-Markdown tab, such as a terminal or a settings page, doesn't stop reading.

**Pausing restarts the sentence.**
Also by design. VS Code's speech engine can't reliably pause in the middle of a sentence, so resuming starts the current sentence again.

**An image doesn't show in the preview.**
For safety, the preview only loads local images from inside the document's workspace folder (or the document's own folder if it isn't in a workspace). Images on `https` web addresses are shown.

**A diagram (e.g. Mermaid) isn't drawn.**
The preview uses VS Code's built-in Markdown renderer, which doesn't draw diagrams. Diagrams are announced when they're read, e.g. *"Mermaid diagram."*

**Does it work in Restricted Mode (untrusted workspaces)?**
Yes. The extension never runs code from your workspace, and the preview is sandboxed.

## 14. Privacy and security

- **Nothing leaves your machine.** There is no network access and no telemetry, and speech is generated locally.
- **The preview is sandboxed.** It has a strict security policy, and any HTML in your Markdown is sanitized before display, so opening a file from an untrusted source is safe.
- **Links are handled safely.** Web links open only after VS Code's trusted-domain prompt. File links can only open files inside the document's workspace folder.

The full details are in [SECURITY.md](../SECURITY.md).

## 15. Getting help

- **Questions and bug reports:** [GitHub Issues](https://github.com/v4irajvimu/md-read-aloud/issues)
- **Security issues:** please report them privately; see [SECURITY.md](../SECURITY.md).
- **What's new:** [CHANGELOG.md](../CHANGELOG.md)
