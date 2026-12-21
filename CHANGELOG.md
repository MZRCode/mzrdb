# Changelog
All notable changes to **mzrdb** are documented in this file.

## [2.0.1] - 2026-12-21

### Changed
- Updated `README.md` hero wordmark to a centered, transparent, dual-contrast PNG/SVG (`assets/wordmark.png`) rendered cleanly without `<picture>`/`height` box artifacts on both light and dark themes across GitHub and npm.
- Updated `README.md` badges (`for-the-badge`), adapter descriptions (Redis & PostgreSQL), feature section title, and `package.json` description.

## [2.0.0] - 2026-12-21

### Breaking Changes
- Renamed `MzrDB`, `MzrDBOptions`, and `MzrDBSingleton` exports to `MZRdb`, `MZRdbOptions`, and `MZRdbSingleton`.

### Added
- **`redisdb` & `postgresdb` adapters** built on shared `AsyncBaseAdapter`.
- **`db.transaction(fn)`** with native SQL `BEGIN/COMMIT/ROLLBACK` (`sqlitedb`, `postgresdb`) and snapshot rollback on file/memory adapters.
- **`npx mzrdb studio` local web UI (`127.0.0.1`):** collapsible Explorer tree, live JSON syntax-highlighted editor with `Format` & `Tab` support, right-click context menu (new/edit/duplicate/copy/group delete), dark/light theme, and `--readonly` mode.
- **Studio localhost security hardening:** loopback `Host` validation (DNS rebinding protection), `Origin` / `Sec-Fetch-Site` checks, per-session `X-MZRDB-Token` CSRF protection, and strict `Content-Security-Policy` headers.
- **Full EN & TR VitePress documentation** (`/tr/`), multi-page clickable API Reference with complete option/parameter tables, `examples/` (`discord-bot`, `express-api`, `custom-adapter`), and `skills/mzrdb/SKILL.md`.
- **New `mzrdb` brand identity** (`assets/` transparent M-Z-R logo, favicons, light/dark README wordmarks) hosted externally to keep the npm package lightweight (`0` extra asset bytes).
- **Full 9-adapter benchmark suite** (`benchmarks/run.js`) supporting local and `--redis-url` / `--postgres-url` / `--mongo-url`.
- **CI & release automation:** TypeScript type verification (`tsconfig.types.json` + `test/types.test.ts`) and tag-based npm publish workflow.

### Fixed
- Prevented Mongoose `OverwriteModelError` when instantiating multiple MongoDB adapters (`adapters/mongodb/Schema.js`).
- Removed tracked scratch folder `mzrdb-test/` from the repository.

## [1.8.1] - 2026-12-20

### Changed
- Set package `homepage` to `https://mzrdb.js.org` and removed non-standard `deprecated` field from `package.json`.

## [1.8.0] - 2026-12-20

### Added
- `MZRdb` class and `createDatabase(options)` for isolated multi-database instances alongside classic singleton `require('mzrdb')`.
- Native ESM entrypoint (`file/index.mjs`) and package `exports` map.
- `sqlitedb` adapter (zero-dependency `node:sqlite` on Node 22.5+ with `better-sqlite3` fallback) and `memorydb` adapter.
- `BaseAdapter` and `registerAdapter(name, AdapterClass)` for custom adapter plugins.
- Built-in TTL expiration (`{ ttl }`, `ttl()`, `persist()`, `pruneExpired()`), optional AES-256-GCM encryption (`encryptionKey`), and `EventEmitter` events (`set`, `delete`, `clear`).
- Query operators (`$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$includes`, `$regex`, `$exists`), callback predicates, and `{ sort, limit, skip }`.
- Batch helpers: `ensure()`, `update()`, `setMany()`, `getMany()`, `deleteMany()`.
- `bin/mzrdb` CLI and `npx mzrdb mcp` stdio MCP server.
- Language packs `es`, `de`, `pt` and `showSupportLink: false` option.
- SEO/GEO/AEO docs (`docs/`, `llms.txt`, `llms-full.txt`, `context7.json`, `BENCHMARKS.md`).

### Fixed
- Eliminated per-call adapter reinstantiation in `setOptions()` so `MultiFileJsonDB` table cache and connections stay alive.
- Preserved `0`, `false`, and `""` across `set()` and `has()`.
- Fixed missing `return` in `check()`, `del()`, `sub()`, broken `setByPriority()`, `size` getter for `multifile-jsondb`/`mongodb`, `length()` error blocks, and async backup/destroy races.
- Added prototype pollution (`__proto__`, `constructor`, `prototype`) and path traversal (`../`) protections.