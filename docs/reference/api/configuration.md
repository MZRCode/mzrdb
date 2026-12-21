# MZRdb, Properties & Lifecycle
Constructors, read-only properties, runtime configuration setters, and lifecycle methods on `MZRdb`.

## `createDatabase(options?)` <Badge type="tip" text="Recommended" /> {#createdatabase}
```ts
createDatabase(options: MZRdbOptions & { adapter: AsyncAdapterName }): AsyncMZRdb
createDatabase(options?: MZRdbOptions): MZRdb
```

Creates an isolated `MZRdb` (or `AsyncMZRdb` when given `'mongodb'`, `'redisdb'`, `'postgresdb'`, `'mysqldb'`, or `'firebasedb'`) instance with its own adapter, folder, language, encryption, and event emitter.

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `options` | [`MZRdbOptions`](/reference/api/options#mzrdboptions) | `{}` | Adapter, storage path, formatting, flush, encryption, and remote connection settings. |

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
});
```

---

## `new MZRdb(options?)` {#new-mzrdb}
```ts
new MZRdb(options?: MZRdbOptions): MZRdb
```

Primary class extending Node.js `EventEmitter`. Equivalent to `createDatabase(options)`.

```ts
import { MZRdb } from 'mzrdb';

const db = new MZRdb({
  adapter: 'sqlitedb',
  folder: './mzrdb',
  file: 'store',
});
```

---

## Properties

### `.version` <Badge type="info" text="readonly string" /> {#version}
Returns the installed `mzrdb` package version from `package.json`.

```js
console.log(db.version); // '2.1.0'
```

### `.size` <Badge type="info" text="readonly string" /> {#size}
Returns formatted storage size (e.g. `'424.54 Kb'`), summing all table files on `multifile-jsondb`, or `'Remote (redis)'` / `'Remote (postgres)'` / `'Remote (mysql)'` / `'Remote (firebase)'` / `'Remote (MongoDB)'` on remote backends.

```js
console.log(db.size);
```

### `.ping` <Badge type="info" text="readonly PingMetrics" /> {#ping}
Measures read, write, and average adapter latency. Returns [`PingMetrics`](/reference/api/options#pingmetrics-and-keydatapair).

```js
console.log(db.ping); // { read: '0ms', write: '1ms', average: '0.5ms' }
```

### `.webPanelServer` <Badge type="info" text="readonly WebPanelServer | null" /> {#webpanelserver}
Exposes the underlying HTTP server instance created by [`setWebPanel()`](#setwebpanel), or `null` when disabled.

---

## Runtime Configuration

### `setAdapter(adapter, options?)` {#setadapter}
```ts
setAdapter(adapter: AdapterName | CustomClass, options?: Record<string, any>): true
```

Switches the active storage engine and cleanly flushes/disposes the previous adapter.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `adapter` | `AdapterName \| CustomClass` | Built-in adapter name, registered custom name, or [`BaseAdapter`](/reference/api/migration-events#baseadapter) subclass. |
| `options` | `Record<string, any>` | Optional adapter settings (`url`, `schema`, `autoFlush`, `writeDelay`, `encryptionKey`, etc.). |

```js
const db = require('mzrdb');
db.setAdapter('multifile-jsondb', { autoFlush: false });
```

### `setFolder(folderName)` {#setfolder}
```ts
setFolder(folderName: string): true
```

Sets the directory path used by local file adapters (created automatically if missing).

```js
db.setFolder('./mzrdb');
```

### `setFile(fileName)` {#setfile}
```ts
setFile(fileName: string): true
```

Sets the primary file name (without extension) or root table name. Pass `':memory:'` for in-memory SQLite.

```js
db.setFile('economy');
```

### `setSeparator(separator)` <Badge type="info" text="Alias: setSeperator" /> {#setseparator}
```ts
setSeparator(separator: string): true
```

Sets the nested path delimiter (default `'.'`). Throws `TypeError` if empty or non-string.

```js
db.setSeparator('/');
db.set('users/101/coins', 250);
```

### `setReadable(readable)` {#setreadable}
```ts
setReadable(readable: boolean): boolean
```

Enables or disables 2-space pretty-printed JSON output.

```js
db.setReadable(true);
```

### `setNoBlankData(noBlankData)` {#setnoblankdata}
```ts
setNoBlankData(noBlankData: boolean): boolean
```

Strips empty strings (`""`) and `null` on write when `true`. Never strips `0` or `false`.

```js
db.setNoBlankData(true);
```

### `setLanguage(language)` {#setlanguage}
```ts
setLanguage(language: 'en' | 'tr' | 'es' | 'de' | 'pt'): string
```

Sets the error/validation message language (`'en'`, `'tr'`, `'es'`, `'de'`, `'pt'`).

```js
db.setLanguage('tr');
```

### `setShowSupportLink(showSupportLink)` {#setshowsupportlink}
```ts
setShowSupportLink(showSupportLink: boolean): boolean
```

Hides (`false`) or shows (`true`) the Discord support link appended to validation errors.

```js
db.setShowSupportLink(false);
```

### `setEncryption(encryptionKey)` <Badge type="info" text="Alias: setEncryptionKey" /> {#setencryption}
```ts
setEncryption(encryptionKey: string | null): boolean
```

Sets or clears the AES-256-GCM encryption passphrase for supported local and remote adapters. Returns `true` when encryption is active.

```js
db.setEncryption(process.env.MZRDB_SECRET);
```

### `setWebPanel(enabled, portOrOptions?, options?)` {#setwebpanel}
```ts
setWebPanel(enabled: boolean, portOrOptions?: number | WebPanelOptions, options?: WebPanelOptions): boolean
```

Starts or stops the embedded Studio Web UI attached directly to the live `db` instance (including `memorydb` and async adapters). See [`WebPanelOptions`](/reference/api/options#webpaneloptions).

```js
db.setWebPanel(true, 2229, {
  title: 'Admin Panel',
  password: 'secret',
  actions: { import: true, export: true, deleteAll: false },
});
```

### `path(prefix)` {#path}
```ts
path(prefix: string): ScopedDatabase | AsyncScopedDatabase
```

Returns a prefix-scoped database view where every key operation automatically prepends `prefix` (supports nested `.path()` chaining and all `*Async` methods).

```js
const users = db.path('users');
users.set('123.name', 'Ada');
users.get('123.name'); // 'Ada'
users.all();           // { '123': { name: 'Ada' } }
```

### `setAutoFlush(autoFlush)` {#setautoflush}
```ts
setAutoFlush(autoFlush: boolean): boolean
```

Controls whether `multifile-jsondb` flushes immediately (`true`) or batches writes in RAM using `writeDelay` (`false`).

```js
db.setAutoFlush(false);
```

### `setCheckUpdates(bool)` {#setcheckupdates}
```ts
setCheckUpdates(bool: boolean): boolean
```

Enables or disables the one-time npm version check on startup (default `false`).

```js
db.setCheckUpdates(false);
```

---

## Lifecycle & Transactions

### `transaction(fn)` <Badge type="tip" text="Atomic" /> {#transaction}
```ts
transaction<R>(fn: (tx: MZRdb) => R): R | Promise<R>
```

Executes a block atomically. If `fn` throws an error, every write inside the callback rolls back automatically (SQL `BEGIN/COMMIT/ROLLBACK` on `sqlitedb`, `postgresdb`, & `mysqldb`, snapshot rollback on file/memory adapters).

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `fn` | `(tx: MZRdb) => R` | Transactional callback. Throw any error to abort and roll back. |

```js
db.transaction((tx) => {
  if ((tx.get('economy.ali') ?? 0) < 100) throw new Error('Insufficient funds');

  tx.subtract('economy.ali', 100);
  tx.add('economy.veli', 100);
});
```

### `flush()` {#flush}
```ts
flush(): boolean
```

Writes any buffered dirty tables to disk immediately. Always call before exit when using `multifile-jsondb` with `autoFlush: false`.

```js
db.flush();
```

### `close()` {#close}
```ts
close(): boolean | Promise<boolean>
```

Flushes pending writes, stops any running `webPanelServer`, and cleanly closes open file, SQLite, or remote adapter handles.

```js
process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});
```

### `destroy()` <Badge type="warning" text="Destructive" /> {#destroy}
```ts
destroy(): true
```

Permanently deletes the underlying database file(s) from disk and resets in-memory state. Use [`deleteAll()`](/reference/api/queries#deleteall) to clear records without removing files.

```js
db.destroy();
```