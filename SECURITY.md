# Security Policy

## Reporting a vulnerability

Please report security issues privately through
[GitHub Security Advisories](https://github.com/v4irajvimu/md-read-aloud/security/advisories/new)
instead of opening a public issue. You should get a reply within a few days.

## How the extension is built to be safe

- **No network or code execution.** It has no runtime dependencies, makes no network requests, and never runs code from your workspace. Speech is generated locally by the operating system's voices.
- **Sandboxed preview.** The preview webview has a strict Content Security Policy: only the extension's own scripts can run (authorized by a random per-load nonce), with no inline scripts or styles and no frames, forms, plugins or `<base>`. Raw HTML in markdown is also sanitized before display: scripts, event handlers, forms, frames, `javascript:` URLs, inline styles and DOM-clobbering `name`/`id` attributes are removed.
- **Links.** Web links open through VS Code, which asks for confirmation before opening domains you haven't trusted. File links can only open files inside the document's workspace folder. `command:` and other URI schemes are never followed.
- **Untrusted input.** Messages from webviews are validated before the extension acts on them. The markdown parser is protected against regex denial-of-service, and tests check that hostile input can't stall the extension host.
- **Restricted Mode.** Because of the protections above, it is safe to enable in untrusted workspaces.
