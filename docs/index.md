---
layout: home

hero:
  name: mzrdb
  text: One Unified Interface for Local & Cloud Node.js Databases
  tagline: Start with zero-dependency JSON or table-split MultiFile JSON, scale to SQLite WAL or MongoDB without rewriting your queries.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: Compare Adapters
      link: /guide/adapters
    - theme: alt
      text: View Benchmarks
      link: /reference/benchmarks

features:
  - title: Table-Split MultiFile JSON
    details: Split monolithic JSON files into atomic per-table files (users.json, config.json) with non-Latin filename normalization and ~360x faster hot reads.
  - title: Built-in SQLite & Memory
    details: Use Node 22.5+ built-in node:sqlite in WAL mode without C++ build tools, or memorydb for fast ephemeral caches and tests.
  - title: TTL, Encryption & Rich Queries
    details: Auto-expiring keys ({ ttl }), transparent AES-256-GCM encryption, and Mongo-like filters ($gt, $in, $regex, callbacks, sort, limit).
  - title: CLI & MCP Server Ready
    details: Inspect, migrate, backup, or expose local mzrdb databases to AI coding assistants via stdio Model Context Protocol (npx mzrdb mcp).
---

## Install in Seconds
```bash
npm install mzrdb
```

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './data',
  readable: true,
});

db.set('users.123.name', 'Ada');
db.add('users.123.coins', 100);
db.set('cooldown.123', true, { ttl: 60_000 });
```

## Measured Performance (Node.js v26.13.0)
| Adapter | Bulk Write (5,000) | Hot Read (avg) | Incremental (300) | `setMany` (300) |
| :--- | :---: | :---: | :---: | :---: |
| `jsondb` | 6.82 ms | 2.892 ms | 99.79 ms | 1.17 ms |
| `multifile-jsondb` (`autoFlush: true`) | 1.73 ms | **0.008 ms** | 25.77 ms | 1.55 ms |
| `multifile-jsondb` (`autoFlush: false`) | **0.86 ms** | **0.007 ms** | **2.34 ms** | **1.08 ms** |
| `sqlitedb` (`node:sqlite` WAL) | 7.35 ms | 2.902 ms | 96.17 ms | **0.84 ms** |
| `memorydb` | 0.11 ms | 0.000 ms | 0.48 ms | 1.05 ms |

See [Benchmarks](/reference/benchmarks) and [FAQ](/reference/faq).