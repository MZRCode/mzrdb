# CLI & MCP Server

## Terminal CLI
```bash
npx mzrdb info --adapter multifile-jsondb --folder ./mzrdb
npx mzrdb tables --folder ./mzrdb
npx mzrdb get users.123 --adapter multifile-jsondb
npx mzrdb set config.theme '"dark"' --adapter sqlitedb
npx mzrdb find players '{"score":{"$gte":100}}'
npx mzrdb migrate --source ./mzrdb/mzrdb.json --readable
npx mzrdb backup ./backups/daily
npx mzrdb export ./dump.json
```

## `mzrdb studio` (Local Web UI)
Launch a local browser UI to explore tables, filter keys, edit values with live JSON syntax highlighting, and manage groups via right-click context menus:

```bash
npx mzrdb studio --adapter multifile-jsondb --folder ./mzrdb --port 4545
```

Then open **`http://127.0.0.1:4545`** in your browser.

| Flag | Default | Description |
| :--- | :--- | :--- |
| `--adapter` | `multifile-jsondb` | Storage adapter (`jsondb`, `multifile-jsondb`, `sqlitedb`, `bsondb`, `yamldb`, etc.) |
| `--folder` | `mzrdb` | Path to your database folder |
| `--file` | `mzrdb` | Root database file name (without extension) |
| `--port` | `4545` | Local port to listen on |
| `--separator` | `.` | Nested dot-notation path delimiter |
| `--key` | — | Optional AES-256-GCM encryption passphrase |
| `--readonly` | `false` | Disables creating, editing, and deleting keys in the UI |

```bash
# Read-only inspection on SQLite:
npx mzrdb studio --adapter sqlitedb --folder ./mzrdb --file app --readonly
```

**Built-in Security:** Studio only runs when invoked manually, binds strictly to loopback (`127.0.0.1`), validates `Host` and `Origin` headers against DNS rebinding and cross-site requests, requires a per-session CSRF token (`X-MZRDB-Token`) on all API routes, and sends strict `Content-Security-Policy` headers.

## Model Context Protocol (MCP) Server
Expose your local `mzrdb` database directly to AI coding agents (Antigravity, Claude Desktop, Cursor) over stdio JSON-RPC. Read-only by default:

```bash
npx mzrdb mcp --adapter multifile-jsondb --folder ./mzrdb
```

Pass `--write` only if you want the agent to execute `mzrdb_set` and `mzrdb_delete`.

Available MCP tools:
- `mzrdb_stats`: Adapter, byte size, record count, and table list
- `mzrdb_tables`: List tables or top-level keys
- `mzrdb_get`: Read any dot-notation key
- `mzrdb_keys`: Filter keys (`startsWith`, `endsWith`, `includes`, `all`)
- `mzrdb_find`: Query collections with operators, `sort`, `limit`, and `skip`
- `mzrdb_set` / `mzrdb_delete` (only when `--write` is passed)