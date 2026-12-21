---
name: mzrdb
description: Use when building, migrating, or debugging Node.js/TypeScript applications using mzrdb (jsondb, multifile-jsondb, sqlitedb, bsondb, yamldb, memorydb, or mongodb adapters).
---

# mzrdb Usage Guide for AI Coding Agents

## Choosing the Right Adapter
- Small config / simple prototype: `jsondb`
- Growing bot / app with multiple tables (`users`, `economy`, `config`): `multifile-jsondb` (isolates tables into separate atomic `.json` files and avoids full-DB reserialization)
- Large local dataset or high write concurrency: `sqlitedb` (uses Node 22.5+ built-in `node:sqlite` in WAL mode)
- Unit tests / ephemeral cache: `memorydb`
- Multi-server / distributed deployment: `mongodb` (async `await` required)

## Recommended Patterns
- Prefer `const { createDatabase } = require('mzrdb')` (or `import { createDatabase } from 'mzrdb'`) over mutating the global singleton when an app needs multiple stores.
- Use `db.ensure(key, defaultObj)` instead of manual `if (!db.has(key)) db.set(...)` boilerplate.
- Use `db.setMany(entries)` for bulk/loop writes (`80x–100x` faster on `jsondb` and `sqlitedb`).
- Use `{ ttl: ms }` for cooldowns, temporary locks, and verification tokens instead of storing manual expiry timestamps.
- Pass `showSupportLink: false` in production libraries/APIs so thrown validation errors do not include Discord invite links.
- Use `npx mzrdb mcp --adapter multifile-jsondb --folder ./mzrdb` to inspect database contents read-only from MCP-enabled agents.