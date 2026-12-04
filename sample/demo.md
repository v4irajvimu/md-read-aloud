---
title: Getting started with Skycast
---

# Getting started with Skycast

Skycast is a small command-line tool that shows the weather forecast right in your terminal. This guide walks you through installing it, running your first forecast and tailoring the output to your taste.

## Installation

Skycast needs Node.js 20 or later. Install it globally with npm:

```bash
npm install -g skycast
```

## Your first forecast

Run `skycast` followed by a city name. The forecast for the next three days appears instantly.

- Use **`--days`** to change how many days are shown.
- Add **`--units imperial`** if you prefer Fahrenheit.
- Pass **`--json`** to get machine-readable output for scripts.

> Tip: set a default city once, and you can simply type `skycast` from then on.

## Configuration

Skycast reads its settings from a small configuration file in your home folder:

```ts
export default {
  city: 'Lisbon',
  units: 'metric',
  days: 5,
};
```

| Option | Default | Description |
|--------|---------|-------------|
| `city` | none | City used when none is given |
| `units` | `metric` | Metric or imperial units |
| `days` | `3` | Number of days to show |

That's everything you need. Enjoy clear skies!
