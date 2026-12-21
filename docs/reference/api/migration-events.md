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

### `registerMigration(name, fn)` {#registermigration}
```ts
registerMigration(name: string, fn: MigrationFn): true
registerMigration(fn: MigrationFn): true
```

Registers a named migration callback for sequential execution via `await db.migrate()` on any adapter.

```js
db.registerMigration('v1-normalize', async (database) => {
  const legacy = await database.getAsync('old.value');
  if (legacy !== undefined) {
    await database.setAsync('new.value', legacy);
    await database.deleteAsync('old.value');
  }
});

await db.migrate();
```

### `migrate(sourcePath?)` <Badge type="info" text="MultiFile & Runner" /> {#migrate}
```ts
migrate(sourcePath?: string): true | Promise<true>
migrate(migrations: Array<MigrationFn | { name?: string; fn: MigrationFn }>, context?: Record<string, any>): Promise<true>
```

When called on `multifile-jsondb` with a file path (or with no registered migrations), splits a monolithic single-file JSON database into atomic per-table `.json` files, normalizes non-Latin table names (`günlük` -> `gunluk.json`), and saves a backup. When migrations are registered or passed as an array, executes them sequentially and returns `Promise<true>`.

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

### `moveFromMongo(source)` <Badge type="info" text="Async" /> {#movefrommongo}
```ts
moveFromMongo(source: Array<{ key: string; value: any }> | Record<string, { key: string; value: any }> | MZRdb | AsyncMZRdb): Promise<true>
```

Copies entries from a MongoDB `MZRdb` instance or MongoDB document array into the currently active adapter.

```js
const mongoDb = createDatabase({ adapter: 'mongodb', url: process.env.MONGO_URL });
const localDb = createDatabase({ adapter: 'sqlitedb', folder: './mzrdb' });
await localDb.moveFromMongo(mongoDb);
```

---

## Real-Time Events

### `on / once / off` <Badge type="tip" text="EventEmitter" /> {#events}
```ts
on(event: 'set' | 'delete' | 'expire' | 'clear' | string, listener: (payload: any) => void): this
once(event: string, listener: (payload: any) => void): this
off(event: string, listener: (payload: any) => void): this
```

Subscribe to database write, delete, TTL expiration, and clear events in real time.

| Event | Payload |
| :--- | :--- |
| `'set'` | `{ key, value?, options?, result }` |
| `'delete'` | `{ key, result }` |
| `'expire'` | `{ key }` |
| `'clear'` | `{ result }` |

```js
db.on('set', ({ key, value }) => {
  console.log(`[SET] ${key} =>`, value);
});

db.on('expire', ({ key }) => console.log('TTL expired:', key));
db.once('clear', () => console.log('Database cleared'));
```

---

## Remote Helpers (`mongodb`, `redisdb`, `postgresdb`, `mysqldb`, `firebasedb`)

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

Checks the active connection state on MongoDB, Redis, PostgreSQL, MySQL, or Firebase.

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