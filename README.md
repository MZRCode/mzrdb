<div align="center">

<p>
  <a href="https://mzrdb.js.org">
    <img alt="mzrdb" src="https://raw.githubusercontent.com/MZRCode/mzrdb/main/assets/wordmark.png" width="420">
  </a>
</p>

**Lightweight, multi-adapter Node.js & TypeScript database module.**

Store data in single-file JSON, table-split Multi-file JSON (`multifile-jsondb`), zero-dependency SQLite (`sqlitedb`), BSON, YAML, In-Memory, Redis, PostgreSQL, MySQL, Firebase, or MongoDB - with **a single unified interface**.

<p>
  <a href="https://www.npmjs.com/package/mzrdb"><img src="https://img.shields.io/npm/dt/mzrdb?style=for-the-badge" alt="Total Downloads" /></a>
  <a href="https://www.npmjs.com/package/mzrdb"><img src="https://img.shields.io/npm/dw/mzrdb?style=for-the-badge" alt="Weekly Downloads" /></a>
  <a href="https://www.npmjs.com/package/mzrdb"><img src="https://img.shields.io/npm/dm/mzrdb?style=for-the-badge" alt="Monthly Downloads" /></a>
</p>

<p>
  <a href="https://www.npmjs.com/package/mzrdb"><img src="https://img.shields.io/npm/v/mzrdb?style=for-the-badge" alt="Version" /></a>
  <a href="https://www.npmjs.com/package/mzrdb"><img src="https://img.shields.io/npm/l/mzrdb?style=for-the-badge" alt="License" /></a>
  <a href="https://mzrdb.js.org/" target="_blank"><img alt="Docs" src="https://img.shields.io/badge/Docs-mzrdb.js.org-5865F2?style=for-the-badge" /></a>
  <a href="https://discord.gg/ktVdQYrtXF" target="_blank"><img alt="Discord" src="https://img.shields.io/badge/Discord-%20Support%20Server-7289da?style=for-the-badge&logo=discord&logoColor=white" /></a>
</p>

<p>
  <a href="https://mzrdb.js.org"><strong>Documentation</strong></a> ·
  <a href="https://github.com/MZRCode/mzrdb/blob/main/BENCHMARKS.md"><strong>Benchmarks</strong></a> ·
  <a href="https://mzrdb.js.org/llms.txt"><strong>llms.txt</strong></a>
</p>

</div>

---

**mzrdb** is a zero-build, multi-adapter embedded and cloud database library for Node.js (`>=18`) and TypeScript. It solves the single-file JSON bottleneck with **`multifile-jsondb`** (splitting top-level objects into separate atomic table files) and **`sqlitedb`** (using Node.js built-in `node:sqlite`), while keeping seamless compatibility with single-file JSON, BSON, YAML, Memory, Redis, PostgreSQL, MySQL, Firebase, and MongoDB.

## Table of Contents
- [Installation](#installation)
- [Quick Start (CommonJS, ESM & TypeScript)](#quick-start)
- [Adapters Comparison](#adapters-comparison)
- [mzrdb vs Alternatives](#mzrdb-vs-alternatives)
- [Verified Benchmarks](#verified-benchmarks)
- [Key Features](#key-features)
- [Core API Examples](#core-api-examples)
- [Multi-File Table Splitting & Migration](#multi-file-table-splitting--migration)
- [CLI, Studio UI & MCP Server](#cli-studio-ui--mcp-server)
- [Frequently Asked Questions (FAQ)](#frequently-asked-questions-faq)
- [Contributing & Support](#contributing--support)

---

## Installation
```bash
npm install mzrdb
```

Optional peer dependencies (install only what you use):

```bash
npm install mongoose       # Only for 'mongodb' adapter
npm install ioredis        # Only for 'redisdb' adapter (or 'redis')
npm install pg             # Only for 'postgresdb' adapter
npm install mysql2         # Only for 'mysqldb' adapter
npm install firebase-admin # Only for 'firebasedb' adapter
npm install bson           # Only for 'bsondb' adapter
npm install yaml           # Only for 'yamldb' adapter
npm install better-sqlite3 # Only for 'sqlitedb' on Node.js < 22.5 (built-in on Node 22.5+)
```

---

## Quick Start

### CommonJS (Singleton or Isolated Instances)
```js
// 1. Classic singleton API
const db = require('mzrdb');
db.setAdapter('multifile-jsondb');
db.setReadable(true);

db.set('users.123.name', 'Ada');
db.add('users.123.coins', 100);
console.log(db.get('users.123')); // { name: 'Ada', coins: 100 }
```

```js
// 2. Isolated multi-instance API (recommended for larger apps)
const { createDatabase } = require('mzrdb');

const usersDb = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
});

const cacheDb = createDatabase({
  adapter: 'memorydb',
});

usersDb.set('cooldown.123', true, { ttl: 60_000 }); // Auto-expires in 60s
```

### ESM & TypeScript

```ts
import { createDatabase } from 'mzrdb';

interface UserProfile {
  name: string;
  coins: number;
}

const db = createDatabase({
  adapter: 'sqlitedb',
  folder: './mzrdb',
  file: 'app',
  encryptionKey: process.env.DB_SECRET, // Optional AES-256-GCM encryption
});

db.set<UserProfile>('users.123', { name: 'Ada', coins: 250 });
const user = db.get<UserProfile>('users.123');
```

---

## Adapters Comparison
| Adapter | Storage Target | Extra Dependency | Sync / Async | TTL & Encryption | Best Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`jsondb`** | Single `.json` file | None | Sync | Yes | Small bots, config files, quick prototypes |
| **`multifile-jsondb`** | One `.json` file per table | None | Sync | Yes | Discord bots & medium apps outgrowing single JSON |
| **`sqlitedb`** | Single `.sqlite` (WAL mode) | None (Node 22.5+) / `better-sqlite3` | Sync | Yes | High-reliability local persistence, large datasets |
| **`memorydb`** | In-memory JS store | None | Sync | Yes | Unit tests, ephemeral caches, rate limiting |
| **`bsondb`** | Single `.bson` binary | `bson` | Sync | Yes | Compact binary local storage |
| **`yamldb`** | Single `.yaml` file | `yaml` | Sync | Yes | Human-editable config & settings storage |
| **`mongodb`** | MongoDB via Mongoose | `mongoose` | Async (`await`) | Query parity | Multi-server / distributed production workloads |
| **`redisdb`** | Redis keyspace | `ioredis` / `redis` | Async (`await`) | Native `PX` TTL + encryption | Distributed cache, sessions, rate limiting |
| **`postgresdb`** | PostgreSQL table | `pg` | Async (`await`) | Native SQL `transaction()` + TTL | Relational / cloud SQL persistence |
| **`mysqldb`** | MySQL / MariaDB table | `mysql2` | Async (`await`) | Native SQL `transaction()` + TTL | Relational MySQL / MariaDB persistence |
| **`firebasedb`** | Firebase Realtime DB | `firebase-admin` | Async (`await`) | Yes (metadata TTL + encryption) | Serverless / Firebase RTDB backends |
| **Custom** | User-defined (`BaseAdapter`) | Optional | Sync / Async | Customizable | Cloudflare KV, DynamoDB, custom backends |

---

## mzrdb vs Alternatives
| Feature | **mzrdb** | `quick.db` | `lowdb` | `enmap` |
| :--- | :--- | :--- | :--- | :--- |
| **Multiple backends behind one API** | 11 built-in + custom plugins | SQLite only | JSON / adapter DIY | SQLite only |
| **Table-split multi-file JSON** | Built-in (`multifile-jsondb`) | No | No | No |
| **Zero native C++ build tools** | Yes (`jsondb`, `multifile`, Node `sqlitedb`) | Requires SQLite bindings | Yes | Requires `better-sqlite3` |
| **MongoDB adapter included** | Yes (`mongodb`) | No | No | No |
| **Atomic writes & path/proto guards** | Yes | SQLite WAL | Manual | SQLite WAL |
| **Query operators (`$gt`, `$in`, `sort`, `limit`)** | Built-in | Filter callback | JS array | Filter callback |
| **Built-in TTL & AES-256-GCM encryption** | Yes | No | No | No |
| **CLI + MCP server for AI tools** | Built-in (`npx mzrdb`) | No | No | No |

---

## Verified Benchmarks
Measured on **Node.js v26.13.0** (`linux x64`) with `node benchmarks/run.js` (5,000 bulk records, 300 incremental writes, 50 repeated reads):

| Adapter | Bulk Write (5,000) | Cold Read | Hot Read (50x avg) | Incremental Write (300) | `setMany` (300) | Disk Size |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`jsondb`** | 7.61 ms | 7.77 ms | 2.825 ms | 93.83 ms | 1.12 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: true`)** | 1.32 ms | **2.84 ms** | **0.008 ms** | 23.50 ms | 1.65 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: false`)** | **0.88 ms** | 3.41 ms | **0.009 ms** | **1.89 ms** | 0.98 ms | 424.54 Kb |
| **`sqlitedb` (`node:sqlite`)** | 4.78 ms | 3.07 ms | 2.826 ms | 91.40 ms | **0.80 ms** | 498.73 Kb |
| **`memorydb`** | 0.09 ms | - | 0.000 ms | 0.46 ms | 0.51 ms | 424.54 Kb |
| **`bsondb`** (`bson`) | 9.47 ms | 6.91 ms | **0.000 ms** | 53.41 ms | 1.67 ms | 486.13 Kb |
| **`yamldb`** (`yaml`) | 355.15 ms | 206.68 ms | 180.291 ms | 4188.14 ms | 22.65 ms | 527.07 Kb |
| **`redisdb`** (`ioredis`, Docker localhost) | 1.32 ms | 5.20 ms | 3.110 ms | 93.44 ms | 80.51 ms | Remote (redis) |
| **`postgresdb`** (`pg`, Docker localhost) | 15.50 ms | 18.29 ms | 6.601 ms | 1939.35 ms | 1815.28 ms | Remote (postgres) |
| **`mysqldb`** (`mysql2`, Docker localhost) | 385.76 ms | 24.00 ms | 6.723 ms | 5907.24 ms | 5535.50 ms | Remote (mysql) |
| **`mongodb`** (`mongoose`, Docker localhost) | 85.50 ms | 9.95 ms | 4.274 ms | 374.28 ms | 329.92 ms | Remote (MongoDB) |
| **`firebasedb`** (`firebase-admin`, RTDB Emulator) | 231.27 ms | 84.94 ms | 40.416 ms | 1630.05 ms | 1234.51 ms | Remote (firebase) |

> `redisdb`, `postgresdb`, `mysqldb`, and `mongodb` were measured against local Docker containers on `127.0.0.1`, and `firebasedb` against the local Firebase RTDB Emulator (`setMany` reflects sequential per-key awaits over TCP in `AsyncBaseAdapter`). Reproduce locally with `node benchmarks/run.js` (supporting `--redis-url`, `--postgres-url`, `--mysql-url`, `--mongo-url`, and `--firebase-url`). Full methodology in [BENCHMARKS.md](./BENCHMARKS.md).

---

## Key Features
- **Isolated Instances + Singleton Compatibility:** Use `createDatabase(options)` or `new MZRdb(options)` alongside classic `require('mzrdb')`.
- **11 Built-in Adapters + Custom Plugins:** `jsondb`, `multifile-jsondb`, `sqlitedb`, `memorydb`, `bsondb`, `yamldb`, `mongodb`, `redisdb`, `postgresdb`, `mysqldb`, `firebasedb`, plus `BaseAdapter` / `registerAdapter()`.
- **Scoped Sub-DB Paths (`db.path`) & `*Async` Methods:** Isolate namespaces with `const users = db.path('users')` and use `setAsync`/`getAsync` across any adapter.
- **Atomic `transaction(fn)`:** Native SQL `BEGIN/COMMIT/ROLLBACK` on `sqlitedb`, `postgresdb`, & `mysqldb` and snapshot rollback on local/memory adapters.
- **Safe Falsy Storage & Deep Cloned Reads:** Properly stores `0`, `false`, and `""` and isolates in-memory reads against caller mutation.
- **TTL (Auto-Expiration):** `db.set('cooldown.123', true, { ttl: 60000 })` (supports ms or `Date`), `db.ttl(key)`, `db.persist(key)`, `db.pruneExpired()`.
- **AES-256-GCM Encryption:** Pass `encryptionKey` to encrypt stored data transparently.
- **Rich Query Engine:** Filter array collections with `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$includes`, `$regex`, `$exists`, or callback predicates, plus `{ sort, limit, skip }`.
- **Batch Operations & Helpers:** `setMany()`, `getMany()`, `deleteMany()`, `ensure()`, `update()`, `registerMigration()`.
- **Events:** Listen to `db.on('set', ...)`, `db.on('delete', ...)`, `db.on('expire', ...)`, `db.on('clear', ...)`.
- **Embedded Web Panel, Studio UI & MCP Server:** Launch in-process with `db.setWebPanel(true, 2229, { password })`, visually inspect via `npx mzrdb studio`, or connect AI tools via `npx mzrdb mcp`.
- **Multi-Language Error Messages:** `en`, `tr`, `es`, `de`, `pt` (disable Discord link in production with `showSupportLink: false`).
- **Security Hardened:** Blocks `__proto__`, `constructor`, `prototype` key pollution and `../` path traversal.

---

## Core API Examples

### Local Adapters (`jsondb`, `multifile-jsondb`, `sqlitedb`, `bsondb`, `yamldb`, `memorydb`)
```js
const db = require('mzrdb');

db.setLanguage('en'); // 'en' | 'tr' | 'es' | 'de' | 'pt'
db.setShowSupportLink(false); // Optional: omit Discord link from error messages
db.setReadable(true);
db.setNoBlankData(false);
db.setCheckUpdates(false);
db.setAdapter('multifile-jsondb');
db.setFolder('mzrdb');
db.setFile('mzrdb');
db.setSeparator('.');

// Basic key-value & dot-notation
db.set('user.123.name', 'Kaan');
db.set('user.123.active', false); // Falsy values are preserved safely
db.set('user.123.warnings', 0);
db.get('user.123.name'); // "Kaan"
db.has('user.123.active'); // true
db.type('user.123.warnings'); // "number"

// Defaults, updates & batching
db.ensure('user.123.coins', 100); // Sets 100 only if missing
db.update('user.123.coins', (c) => (c || 0) + 50); // 150
db.setMany({ 'config.theme': 'dark', 'config.lang': 'en' });
db.getMany(['config.theme', 'config.lang']); // { 'config.theme': 'dark', 'config.lang': 'en' }

// Numbers & arrays
db.add('stats.visits', 1); // 1
db.subtract('stats.visits', 1); // 0 (deletes key when <= 0)
db.push('tags', 'nodejs'); // ['nodejs']
db.push('tags', 'database'); // ['nodejs', 'database']
db.unpush('tags', 'nodejs'); // ['database']
db.setByPriority('tags', 'ts', 1); // ['ts']
db.delByPriority('tags', 1); // []

// Advanced array querying + leaderboard sorting
db.set('players', [
  { name: 'Ada', score: 300, role: 'admin' },
  { name: 'Bob', score: 150, role: 'user' },
  { name: 'Eve', score: 420, role: 'mod' },
]);

db.find('players', { score: { $gte: 200 } }, { sort: { score: -1 }, limit: 2 });
// [{ name: 'Eve', score: 420, ... }, { name: 'Ada', score: 300, ... }]

db.findOne('players', (p) => p.role === 'admin');
db.findAndUpdate('players', { role: 'user' }, (p) => ({ score: p.score + 50 }));
db.findOneAndUpdate('players', { name: 'Ada' }, { role: 'owner' });
db.findOneAndDelete('players', { name: 'Bob' });

// Key search & read all
db.all(); // Full key-value object
db.all('users'); // Fetch only the 'users' key/table subtree
db.all('keys'); // ['user', 'config', ...]
db.all('values'); // [...]
db.all('object'); // [['user', {...}], ...]
db.startsWith('user'); // [{ key: 'user', data: {...} }]
db.includes('onfi'); // [{ key: 'config', data: {...} }]
db.endsWith('gers');

// Backups & diagnostics
db.backup('mzrdb-backup');
db.loadBackup('./mzrdb-backup');
db.length('object'); // Key/table count
db.ping; // { read: "0ms", write: "1ms", average: "0.5ms" }
db.size; // "1.24 Kb"
db.version; // "2.1.1"
```

### MongoDB Adapter (`async/await`)
```js
const { createDatabase } = require('mzrdb');

async function main() {
  const db = createDatabase({
    adapter: 'mongodb',
    url: process.env.MONGO_URL,
    schema: 'mzrdb',
    separator: '.',
  });

  await db.set('users.123.coins', 500);
  await db.add('users.123.coins', 50);
  const coins = await db.get('users.123.coins'); // 550
  const status = await db.connection(); // "Connected with mzrdb"
  await db.export('mongo-dump');
  await db.disconnect();
}
```

---

## Multi-File Table Splitting & Migration

### Moving from Single-File `jsondb` to `multifile-jsondb`
Top-level objects (like `users`, `config`, `afk`) automatically become separate atomic JSON files (`users.json`, `config.json`, `afk.json`), while non-Latin characters in table names (Turkish, Greek, Cyrillic, etc.) are safely normalized to ASCII filenames (`günlük` -> `gunluk.json`).

```js
const db = require('mzrdb');
db.setAdapter('multifile-jsondb');
db.migrate(); // Migrates ./mzrdb/mzrdb.json (or pass a custom path)
console.log(db.tables()); // ['mzrdb', 'users', 'config']
```

### Moving from `quick.db` or JSON to MongoDB
```js
const db = require('mzrdb');
const quickdb = require('quick.db');
await db.move(quickdb);
```

```js
const db = require('mzrdb');
db.setAdapter('mongodb', { url: process.env.MONGO_URL });
await db.moveToMongo('./mzrdb/mzrdb.json');
```

---

## CLI, Studio UI & MCP Server
Use `mzrdb` directly from the terminal, inspect data in a local browser UI (`mzrdb studio`), or connect AI coding tools (Antigravity, Claude Desktop, Cursor) via Model Context Protocol (MCP):

```bash
# Inspect database tables & stats
npx mzrdb info --adapter multifile-jsondb --folder ./mzrdb
npx mzrdb tables --folder ./mzrdb

# Launch local Studio web UI on http://127.0.0.1:4545
npx mzrdb studio --adapter multifile-jsondb --folder ./mzrdb --port 4545

# Read, query, migrate, and backup
npx mzrdb get users.123 --adapter multifile-jsondb
npx mzrdb set config.maintenance false --adapter sqlitedb
npx mzrdb find players '{"score":{"$gte":200}}'
npx mzrdb migrate --source ./mzrdb/mzrdb.json --readable

# Start read-only stdio MCP server (pass --write to enable edits)
npx mzrdb mcp --adapter multifile-jsondb --folder ./mzrdb
```

---

## Frequently Asked Questions (FAQ)

### How do I split a large JSON database file into separate table files in Node.js?
Switch `mzrdb` to the `multifile-jsondb` adapter and call `db.migrate()`. Every top-level object key (such as `users` or `economy`) becomes its own atomic `.json` table file without changing any `db.get('users.123')` or `db.set('users.123', data)` code in your app.

### How do I switch from local JSON to MongoDB without rewriting queries?
Initialize `mzrdb` with `adapter: 'mongodb'` (or call `db.setAdapter('mongodb', { url })`) and `await` your database calls. All core key-value, numeric, array, and `find` methods share the exact same signature across local and MongoDB adapters.

### Does mzrdb require C++ build tools or Python like `better-sqlite3` or `quick.db`?
No. `jsondb`, `multifile-jsondb`, and `memorydb` are 100% pure JavaScript with zero dependencies. On Node.js 22.5+, `sqlitedb` also runs with zero external installs using Node's built-in `node:sqlite`.

### How do I store `0`, `false`, or empty strings without mzrdb rejecting them?
`mzrdb` v1.8+ treats `undefined` as missing and preserves `0`, `false`, and `""` across all adapters. If you want empty strings and `null` automatically stripped during writes, enable `setNoBlankData(true)`.

---

## Contributing & Support
Contributions, custom adapters, and language translations are welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md).

- **GitHub Issues:** [github.com/MZRCode/mzrdb/issues](https://github.com/MZRCode/mzrdb/issues)
- **Discord Community:** [discord.gg/ktVdQYrtXF](https://discord.gg/ktVdQYrtXF)
- **License:** [MIT](./LICENSE)