# Options & Types
All configuration interfaces and query types accepted across `mzrdb`.

## `MZRdbOptions` {#mzrdboptions}
Passed to [`createDatabase(options)`](/reference/api/configuration#createdatabase) or [`new MZRdb(options)`](/reference/api/configuration#new-mzrdb). Every property is optional.

### Core & Local Storage Options
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `adapter` | `'jsondb' \| 'multifile-jsondb' \| 'sqlitedb' \| 'bsondb' \| 'yamldb' \| 'memorydb' \| 'redisdb' \| 'postgresdb' \| 'mongodb' \| CustomClass` | `'jsondb'` | Storage engine name or custom [`BaseAdapter`](/reference/api/migration-events#baseadapter) subclass. |
| `folder` / `dbFolder` | `string` | `'mzrdb'` | Directory path for local files and backups. |
| `file` / `dbName` | `string` | `'mzrdb'` | Base filename (without extension) or root table name. Pass `':memory:'` for in-memory `sqlitedb`. |
| `separator` / `seperator` | `string` | `'.'` | Nested dot-notation path delimiter. |
| `readable` | `boolean` | `false` | Pretty-prints JSON files with 2-space indentation when `true`. |
| `noBlankData` | `boolean` | `false` | Strips empty strings (`""`) and `null` on write (`0` and `false` are always kept). |
| `language` | `'en' \| 'tr' \| 'es' \| 'de' \| 'pt'` | `'en'` | Locale for built-in validation and error messages. |
| `showSupportLink` | `boolean` | `true` | Appends the Discord invite link to thrown validation errors when `true`. |
| `checkUpdates` | `boolean` | `false` | Runs a one-time non-blocking npm update check on initialization. |
| `encryptionKey` | `string \| null` | `null` | Passphrase enabling AES-256-GCM encryption at rest on supported local adapters. |
| `autoFlush` | `boolean` | `true` | `multifile-jsondb`: `true` flushes immediately on every write; `false` batches writes in RAM. |
| `writeDelay` | `number` | `100` | `multifile-jsondb`: debounce delay in ms when `autoFlush: false`. |

### Remote Adapter Options (`mongodb`, `redisdb`, `postgresdb`)
| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `url` / `connectionString` | `string` | — | Connection URI for MongoDB, Redis, or PostgreSQL. |
| `schema` | `string \| null` | `'mzrdb'` | MongoDB Mongoose model / collection name. |
| `mongoOptions` | [`MongoOptions`](#mongooptions) | — | Explicit MongoDB configuration object. |
| `prefix` | `string` | `'mzrdb:'` | Key namespace prefix used by `redisdb`. |
| `tableName` | `string` | `'mzrdb_kv'` | PostgreSQL table name (created automatically if missing). |
| `host` | `string` | `'127.0.0.1'` | Redis or PostgreSQL hostname. |
| `port` | `number` | `6379` / `5432` | Redis or PostgreSQL port. |
| `user` | `string` | — | PostgreSQL username. |
| `password` | `string` | — | Redis or PostgreSQL password. |
| `db` / `database` | `number \| string` | `0` | Redis database index (`db`) or PostgreSQL database name (`database`). |
| `ssl` | `boolean \| object` | — | PostgreSQL SSL configuration passed to `pg.Pool`. |
| `redisOptions` | `Record<string, any>` | `{}` | Additional options forwarded to `ioredis` or `redis`. |
| `client` / `pool` | `any` | — | Inject an existing `ioredis`/`redis` client or `pg.Pool` instance. |

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  file: 'main',
  readable: true,
  autoFlush: true,
  writeDelay: 100,
  language: 'en',
  showSupportLink: false,
  encryptionKey: process.env.MZRDB_SECRET,
});
```

---

## `SetOptions` {#setoptions}
Optional 3rd argument for [`set()`](/reference/api/key-value#set), [`update()`](/reference/api/key-value#update), and [`setMany()`](/reference/api/key-value#setmany).

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `ttl` | `number` | — | Positive duration in milliseconds before the key expires automatically. |
| `keepTtl` | `boolean` | `false` | Keeps the remaining expiration time when overwriting an existing key. |

```js
db.set('cooldown.user_1', true, { ttl: 60_000 });
db.update('cooldown.user_1', () => false, { keepTtl: true });
```

---

## `FindQuery` & `QueryOperators` {#findquery-and-queryoperators}
Accepted by [`find()`](/reference/api/queries#find), [`findOne()`](/reference/api/queries#findone), [`findAndUpdate()`](/reference/api/queries#findandupdate), [`findOneAndUpdate()`](/reference/api/queries#findoneandupdate), [`findAndDelete()`](/reference/api/queries#findanddelete), and [`findOneAndDelete()`](/reference/api/queries#findoneanddelete).

Pass either a filter object or a callback `(doc) => boolean`.

| Operator | Type | Description |
| :--- | :--- | :--- |
| `$eq` | `any` | Strictly equal to target value. |
| `$ne` | `any` | Not equal to target value. |
| `$gt` | `number` | Greater than (`>`). |
| `$gte` | `number` | Greater than or equal (`>=`). |
| `$lt` | `number` | Less than (`<`). |
| `$lte` | `number` | Less than or equal (`<=`). |
| `$in` | `any[]` | Value is included in the given array. |
| `$nin` | `any[]` | Value is not included in the given array. |
| `$includes` | `any` | Array or string field contains the given element/substring. |
| `$regex` | `RegExp \| string` | String field matches the regular expression. |
| `$exists` | `boolean` | Field is defined (`true`) or undefined (`false`). |

```js
const matches = db.find('players', {
  score: { $gte: 100, $lt: 1000 },
  roles: { $includes: 'mod' },
  name: { $regex: /^K/i },
});
```

---

## `FindOptions` {#findoptions}
Optional 3rd argument for [`find()`](/reference/api/queries#find).

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `sort` | `Record<string, 1 \| -1 \| 'asc' \| 'desc'> \| ((a, b) => number)` | — | Sort fields ascending (`1`/`'asc'`), descending (`-1`/`'desc'`), or via custom comparator. |
| `skip` | `number` | `0` | Number of matching items to skip (offset pagination). |
| `limit` | `number` | — | Maximum number of items to return. |

```js
const page2 = db.find('players', { active: true }, {
  sort: { score: -1 },
  skip: 10,
  limit: 10,
});
```

---

## `MongoOptions` {#mongooptions}
| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `url` | `string` | *(required)* | MongoDB connection URI. |
| `schema` | `string \| null` | `'mzrdb'` | Mongoose model / collection name. |
| `separator` / `seperator` | `string` | `'.'` | Nested key path separator. |
| `connectionOptions` | `Record<string, any>` | `{}` | Extra options forwarded to `mongoose.connect()`. |

---

## `PingMetrics` & `KeyDataPair` {#pingmetrics-and-keydatapair}
```ts
interface PingMetrics {
  read: string;    // e.g. '0ms'
  write: string;   // e.g. '1ms'
  average: string; // e.g. '0.5ms'
}

interface KeyDataPair<T = DataValue> {
  key: string;
  data: T;
}
```