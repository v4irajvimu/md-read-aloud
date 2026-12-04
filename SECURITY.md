# Security Policy

## Supported versions

Security fixes are released for the latest published version of Markdown Read Aloud. Please update to the newest version before reporting an issue.

## Reporting a vulnerability

Please report vulnerabilities **privately** through
[GitHub Security Advisories](https://github.com/v4irajvimu/md-read-aloud/security/advisories/new).
Don't open a public issue.

Include the steps to reproduce, the affected version, and a sample Markdown file if relevant. You can expect an acknowledgement within a few days. Once a fix is released, you'll be credited in the changelog unless you'd rather stay anonymous.

## Security model

Markdown Read Aloud reads and displays Markdown files that may come from untrusted sources, such as cloned repositories. It is designed so that opening a hostile file is safe:

- **No network access and no code execution.** There are no runtime dependencies and no telemetry, and the extension never runs code from your workspace. Speech is generated locally by the operating system's voices.
- **Sandboxed webviews.** Every webview has a strict Content Security Policy:
  - only the extension's own scripts run, each authorized by a cryptographically random per-load nonce;
  - inline scripts and inline styles are blocked;
  - frames, forms, plugins and `<base>` are blocked.
- **Sanitized preview.** HTML inside Markdown is sanitized before display. Scripts, event handlers, forms, frames, `meta`/`base` tags, SVG animation, `javascript:` and non-image `data:` URLs, inline styles, and DOM-clobbering `name`/`id` attributes are all removed.
- **Safe links.** `http(s)` and `mailto` links open through VS Code, which asks before opening domains you haven't trusted. File links can only open files inside the document's workspace folder. `command:` and every other URI scheme are ignored.
- **Validated messages.** Messages from webviews are checked for type, range and length before the extension acts on them.
- **Bounded parsing.** The Markdown parser is protected against regular-expression denial of service, so a crafted file can't stall the extension host. A regression test enforces this.
- **Restricted Mode.** Because of the protections above, the extension declares support for untrusted workspaces.

## Known behavior

- **Remote images.** The preview loads remote `https` images, as VS Code's own Markdown preview does. Opening a file therefore lets the image's server see your IP address.
