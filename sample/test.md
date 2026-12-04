---
title: Read Aloud sample
---

# Markdown Read Aloud

This is a sample document for trying the extension. Click the headphones button in the editor title bar, or use `Cmd+Alt+R`.

## Features

- Reads **headings**, paragraphs and lists.
- Skips markdown syntax like [links](https://example.com) and _emphasis_ markers.
- [x] Task list items work too.

> Block quotes are read as normal text.
> They can span several lines.

Short commands are read out:

```bash
$ npm install md-read-aloud
```

Longer code is announced instead:

```js
function greet(name) {
  console.log(`Hello, ${name}!`);
}
```

| Shortcut | Action |
|----------|--------|
| Cmd+Alt+R | Play or pause |
| Cmd+Alt+] | Next sentence |

That's the end of the sample. Thanks for listening!
