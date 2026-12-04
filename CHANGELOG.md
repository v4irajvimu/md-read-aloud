# Changelog

## 0.1.0

- Code blocks: new default `smart` mode reads short shell commands and announces other code with its language and length ("TypeScript code, 12 lines.", "Mermaid diagram.").
- 🎧 Read Aloud button in the editor title bar: switches the editor to the preview in place, shows the floating player and starts reading. "Open Source" returns to the editor.
- Preview with a floating player in the top-right corner (`Read Aloud: Open Preview with Player`, or the `mdReadAloud.autoOpenPreview` setting). The current sentence is highlighted in the preview and the editor, and double-clicking a paragraph reads from there.
- Works for `.md` files that other extensions assign to their own language (for example Nuxt MDC).
- Initial release: a read-aloud player for markdown, with sentence highlighting, speed and voice selection, and keyboard shortcuts.
