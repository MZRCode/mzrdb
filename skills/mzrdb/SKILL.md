---
name: mzrdb
description: Use when building, migrating, or debugging Node.js/TypeScript applications using mzrdb (jsondb, multifile-jsondb, sqlitedb, bsondb, yamldb, memorydb, redisdb, postgresdb, mysqldb, firebasedb, or mongodb adapters).
---

# mzrdb Usage Guide for AI Coding Agents

## Choosing the Right Adapter
- Small config / simple prototype: `jsondb`
- Growing bot / app with multiple tables (`users`, `economy`, `config`): `multifile-jsondb` (isolates tables into separate atomic `.json` files and avoids full-DB reserialization)
- Large local dataset or high write concurrency: `sqlitedb` (uses Node 22.5+ built-in `node:sqlite` in WAL mode)
- Unit tests / ephemeral cache: `memorydb`
- Multi-server / distributed deployment: `mongodb`, `redisdb`, `postgresdb`, `mysqldb`, or `firebasedb` (async `await` required, or use `*Async` twins consistently across adapters)

## Recommended Patterns
- Prefer `const { createDatabase } = require('mzrdb')` (or `import { createDatabase } from 'mzrdb'`) over mutating the global singleton when an app needs multiple stores.
- Use `db.path('users')` for prefix-scoped sub-databases and `db.ensure(key, defaultObj)` instead of manual `if (!db.has(key)) db.set(...)` boilerplate.
- Use `db.setMany(entries)` for bulk/loop writes (`80x–100x` faster on `jsondb` and `sqlitedb`).
- Use `{ ttl: ms | Date }` for cooldowns, temporary locks, and verification tokens instead of storing manual expiry timestamps, and listen to `db.on('expire', ...)` if cleanup hooks are needed.
- Use `db.registerMigration(name, fn)` + `await db.migrate()` for repeatable schema/data migrations, or `db.setWebPanel(true, 2229, { password })` to inspect live apps.
- Pass `showSupportLink: false` in production libraries/APIs so thrown validation errors do not include Discord invite links.
- Use `npx mzrdb mcp --adapter multifile-jsondb --folder ./mzrdb` to inspect database contents read-only from MCP-enabled agents.