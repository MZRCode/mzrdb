---
layout: home

hero:
  name: mzrdb
  text: One Unified Interface for Local & Cloud Node.js Databases
  tagline: Start with zero-dependency JSON or table-split MultiFile JSON, scale to SQLite WAL, Redis, PostgreSQL, MySQL, Firebase, or MongoDB without rewriting your queries.
  image:
    src: /logo.svg
    alt: mzrdb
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
  - title: Built-in SQLite, Redis, SQL & Firebase
    details: Use Node 22.5+ built-in node:sqlite in WAL mode without C++ build tools, plus redisdb, postgresdb, mysqldb, firebasedb, and memorydb adapters.
  - title: TTL, Encryption, Scoped Paths & Transactions
    details: 'Auto-expiring keys ({ ttl: ms | Date }, expire events), AES-256-GCM encryption, db.path() namespaces, atomic transaction(fn) rollback, and Mongo-like filters.'
  - title: Web Panel, Studio UI, CLI & MCP Ready
    details: Launch an embedded panel via db.setWebPanel(), inspect visually with npx mzrdb studio (events, import/export, auth), or connect AI agents via npx mzrdb mcp.
---

## Install in Seconds
```bash
npm install mzrdb
```

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
});

db.set('users.123.name', 'Ada');
db.add('users.123.coins', 100);
db.set('cooldown.123', true, { ttl: 60_000 });
```

## Measured Performance (Node.js v26.13.0)
| Adapter | Bulk Write (5,000) | Hot Read (avg) | Incremental (300) | `setMany` (300) |
| :--- | :---: | :---: | :---: | :---: |
| `jsondb` | 7.61 ms | 2.825 ms | 93.83 ms | 1.12 ms |
| `multifile-jsondb` (`autoFlush: true`) | 1.32 ms | **0.008 ms** | 23.50 ms | 1.65 ms |
| `multifile-jsondb` (`autoFlush: false`) | **0.88 ms** | **0.009 ms** | **1.89 ms** | 0.98 ms |
| `sqlitedb` (`node:sqlite` WAL) | 4.78 ms | 2.826 ms | 91.40 ms | **0.80 ms** |
| `memorydb` | 0.09 ms | 0.000 ms | 0.46 ms | 0.51 ms |
| `bsondb` (`bson`) | 9.47 ms | **0.000 ms** | 53.41 ms | 1.67 ms |
| `yamldb` (`yaml`) | 355.15 ms | 180.291 ms | 4188.14 ms | 22.65 ms |
| `redisdb` (`ioredis`, Docker localhost) | 1.32 ms | 3.110 ms | 93.44 ms | 80.51 ms |
| `postgresdb` (`pg`, Docker localhost) | 15.50 ms | 6.601 ms | 1939.35 ms | 1815.28 ms |
| `mongodb` (`mongoose`, Docker localhost) | 85.50 ms | 4.274 ms | 374.28 ms | 329.92 ms |

> `redisdb`, `postgresdb`, and `mongodb` were measured against local Docker containers on `127.0.0.1`. See [Benchmarks](/reference/benchmarks), [Adapters](/guide/adapters), and [FAQ](/reference/faq).