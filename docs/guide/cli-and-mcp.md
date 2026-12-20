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