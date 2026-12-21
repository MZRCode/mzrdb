# Migration, Events & Plugins
MultiFile tables, backup/restore, data migration, real-time events, remote connection helpers, and custom adapter plugins.

## MultiFile Tables & Migration

### `tables()` <Badge type="info" text="multifile-jsondb" /> {#tables}
```ts
tables(): string[]
```

Lists all table files managed by `multifile-jsondb`. Throws an `Error` on non-multifile adapters.

```js
db.set('users.101.name', 'Kaan');
db.set('economy.101.coins', 500);
console.log(db.tables()); // ['mzrdb', 'users', 'economy']
```

### `migrate(sourcePath?)` <Badge type="info" text="multifile-jsondb" /> {#migrate}
```ts
migrate(sourcePath?: string): true
```

Splits a monolithic single-file JSON database into atomic per-table `.json` files, normalizes non-Latin table names (`günlük` -> `gunluk.json`), and saves a backup of the original file.

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `sourcePath` | `string` | `<folder>/<file>.json` | Path to the legacy JSON file to split. |

```js
const db = createDatabase({ adapter: 'multifile-jsondb', folder: './mzrdb', readable: true });
db.migrate('./old/mzrdb.json');
```

### `backup(fileName)` {#backup}
```ts
backup(fileName: string): true | string
```

Creates a backup snapshot of the current database on supported local adapters.

```js
db.backup('daily-snapshot');
```

### `loadBackup(filePath)` {#loadbackup}
```ts
loadBackup(filePath: string): true
```

Restores database data from a previously created backup file.

```js
db.loadBackup('./mzrdb/daily-snapshot.json');
```

### `export(fileName)` <Badge type="info" text="Alias: exports" /> {#export}
```ts
export(fileName: string): true | Promise<true>
```

Exports all records into a standalone JSON file.

```js
db.export('./export-2026.json');
```

### `move(quickDB)` <Badge type="info" text="Async" /> {#move}
```ts
move(quickDB: QuickDB): Promise<true>
```

Imports all entries from a `quick.db` instance (both legacy `fetchAll()` and async `all()` formats).

```js
const quickdb = require('quick.db');
await db.move(quickdb);
```

### `moveToMongo(source)` <Badge type="info" text="Async · mongodb" /> {#movetomongo}
```ts
moveToMongo(source: string | Record<string, any>): Promise<true>
```

Copies entries from a local JSON file path or plain object into MongoDB.

```js
db.setAdapter('mongodb', { url: process.env.MONGO_URL });
await db.moveToMongo('./mzrdb/mzrdb.json');
```

---

## Real-Time Events

### `on / once / off` <Badge type="tip" text="EventEmitter" /> {#events}
```ts
on(event: 'set' | 'delete' | 'clear' | string, listener: (payload: any) => void): this
once(event: string, listener: (payload: any) => void): this
off(event: string, listener: (payload: any) => void): this
```

Subscribe to database write events in real time.

| Event | Payload |
| :--- | :--- |
| `'set'` | `{ key, value, options, result }` |
| `'delete'` | `{ key, result }` |
| `'clear'` | `{ result }` |

```js
db.on('set', ({ key, value }) => {
  console.log(`[SET] ${key} =>`, value);
});

db.once('clear', () => console.log('Database cleared'));
```

---

## Remote Helpers (`mongodb`, `redisdb`, `postgresdb`)

### `uptime()` <Badge type="info" text="Async" /> {#uptime}
```ts
uptime(): Promise<number>
```

Returns remote connection uptime in milliseconds.

```js
const ms = await db.uptime();
```

### `connection()` <Badge type="info" text="Async · Alias: connecetion" /> {#connection}
```ts
connection(): Promise<string | boolean>
```

Checks the active connection state on MongoDB, Redis, or PostgreSQL.

```js
const state = await db.connection();
```

### `disconnect()` <Badge type="info" text="Async" /> {#disconnect}
```ts
disconnect(): Promise<boolean>
```

Cleanly closes the remote database client or connection pool.

```js
await db.disconnect();
```

### `deleteMongo()` {#deletemongo}
```ts
deleteMongo(): true
```

Disposes the active MongoDB adapter and switches the instance back to local `jsondb`.

```js
db.deleteMongo();
```

---

## Custom Adapter Plugins

### `BaseAdapter` {#baseadapter}
Shared base class for synchronous/custom adapters. Implement `get`, `set`, `delete`, `getAllData`, and `deleteAll` to inherit `add`, `subtract`, `push`, `find*`, `ensure`, `transaction`, `TTL`, and `ping` automatically.

### `registerAdapter(name, AdapterClass)` <Badge type="info" text="Static & Named Export" /> {#registeradapter}
```ts
MZRdb.registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean
```

Registers a custom adapter globally so any `MZRdb` instance can select it by string name.

```js
const { BaseAdapter, registerAdapter, createDatabase } = require('mzrdb');

class CustomMapAdapter extends BaseAdapter {
  constructor(options) { super(options); this.store = new Map(); }
  set(key, val) { this.store.set(key, val); return val; }
  get(key) { return this.store.get(key); }
  delete(key) { return this.store.delete(key); }
  getAllData() { return Object.fromEntries(this.store.entries()); }
  deleteAll() { this.store.clear(); return true; }
}

registerAdapter('custom-map', CustomMapAdapter);
const db = createDatabase({ adapter: 'custom-map' });
```