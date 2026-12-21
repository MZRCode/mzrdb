# Adapters & Custom Plugins
Switch storage formats without rewriting application queries.

## Built-in Adapters
| Adapter | Dependencies | Persistence | Notes |
| :--- | :--- | :--- | :--- |
| `jsondb` | None | Single `.json` file | Great for configs and small projects |
| `multifile-jsondb` | None | Per-table `.json` files | Caches tables in memory; normalizes non-Latin table names |
| `sqlitedb` | None (Node 22.5+) / `better-sqlite3` | `.sqlite` (WAL) or `:memory:` | Transactional `setMany` & `transaction()`, native SQLite TTL |
| `memorydb` | None | RAM | Ideal for unit tests & ephemeral caches |
| `bsondb` | `bson` | `.bson` binary | Compact binary format (16 MB BSON doc limit applies) |
| `yamldb` | `yaml` | `.yaml` file | Human-friendly configuration storage |
| `mongodb` | `mongoose` | MongoDB collection | Asynchronous (`await` required on all operations) |
| `redisdb` | `ioredis` / `redis` | Redis keyspace | Asynchronous (`await` required), native `PX` TTL |
| `postgresdb` | `pg` | PostgreSQL table | Asynchronous (`await` required), native SQL `transaction()` |
| `mysqldb` | `mysql2` | MySQL / MariaDB table | Asynchronous (`await` required), native SQL `transaction()` & TTL |
| `firebasedb` | `firebase-admin` | Firebase Realtime DB | Asynchronous (`await` required), metadata TTL & encryption |

> Short adapter aliases (`json`, `yaml`, `bson`, `sqlite`, `memory`, `redis`, `postgres`, `mysql`, `firebase`, `mongo`) are also accepted by `adapter` and `setAdapter()`.

---

## Setup Examples for Every Adapter

### 1. JSON (`jsondb`)
```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'jsondb',
  folder: './mzrdb',
  file: 'mzrdb',
  readable: true,
});

db.set('config.prefix', '!');
```

### 2. Multi-File JSON (`multifile-jsondb`)
Splits top-level keys into separate atomic `.json` files (`users.json`, `config.json`). Set `autoFlush: false` for bursty loops and call `db.flush()` or `db.close()` on exit:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
  autoFlush: true, // set false + writeDelay: 100 for debounced batching
});

db.set('users.123.coins', 500);
console.log(db.tables()); // ['mzrdb', 'users']
```

### 3. SQLite (`sqlitedb`)
Uses Node.js 22.5+ built-in `node:sqlite` in WAL mode with zero external packages (or `better-sqlite3` on older Node.js):

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'sqlitedb',
  folder: './mzrdb',
  file: 'store', // or ':memory:'
});

db.transaction((tx) => {
  tx.subtract('economy.alice', 50);
  tx.add('economy.bob', 50);
});
```

### 4. In-Memory (`memorydb`)
```js
const { createDatabase } = require('mzrdb');

const cache = createDatabase({ adapter: 'memorydb' });
cache.set('rateLimit.127_0_0_1', 1, { ttl: 10_000 });
```

### 5. BSON (`bsondb`)
Requires `npm install bson`:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'bsondb',
  folder: './mzrdb',
  file: 'mzrdb',
});

db.set('stats.visits', 1);
```

### 6. YAML (`yamldb`)
Requires `npm install yaml`:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'yamldb',
  folder: './mzrdb',
  file: 'settings',
  readable: true,
});

db.set('bot.language', 'en');
```

### 7. MongoDB (`mongodb`)
Requires `npm install mongoose` (all calls are asynchronous and return Promises):

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'mongodb',
  url: process.env.MONGO_URL,
  schema: 'mzrdb',
});

await db.set('users.123.coins', 500);
const coins = await db.get('users.123.coins');
```

### 8. Redis (`redisdb`)
Requires `npm install ioredis` (or `npm install redis`). Uses native Redis `PX` expiration for `{ ttl }`:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'redisdb',
  url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  prefix: 'mzrdb:',
});

await db.set('session.abc', { userId: '123' }, { ttl: 60_000 });
const session = await db.get('session.abc');
await db.disconnect();
```

### 9. PostgreSQL (`postgresdb`)
Requires `npm install pg`. Auto-creates the key-value table and supports native SQL `transaction()` and TTL:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'postgresdb',
  url: process.env.DATABASE_URL,
  tableName: 'mzrdb_kv',
});

await db.transaction(async (tx) => {
  await tx.subtract('economy.alice', 100);
  await tx.add('economy.bob', 100);
});
await db.disconnect();
```

### 10. MySQL / MariaDB (`mysqldb`)
Requires `npm install mysql2`. Auto-creates the key-value table with `expires_at` support and supports native SQL `transaction()` and AES-256-GCM encryption:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'mysqldb',
  host: 'localhost',
  user: 'root',
  password: process.env.MYSQL_PASSWORD,
  database: 'app_db',
  table: 'mzrdb_kv',
});

await db.transaction(async (tx) => {
  await tx.subtract('economy.alice', 100);
  await tx.add('economy.bob', 100);
});
await db.disconnect();
```

### 11. Firebase Realtime Database (`firebasedb`)
Requires `npm install firebase-admin`. Safely encodes reserved Firebase key characters (`.`, `$`, `#`, `[`, `]`, `/`) and supports TTL metadata and optional encryption:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'firebasedb',
  databaseURL: 'https://your-project-default-rtdb.firebaseio.com',
  serviceAccount: require('./service-account.json'),
  path: 'mzrdb',
});

await db.set('users.123.name', 'Ada', { ttl: 60_000 });
await db.disconnect();
```

## Writing a Custom Adapter
Extend `BaseAdapter` to inherit `add`, `subtract`, `push`, `unpush`, `find*`, `ensure`, `update`, `transaction`, `startsWith`, `TTL`, and `ping`:

```js
const { BaseAdapter, registerAdapter, createDatabase } = require('mzrdb');

class CustomMapAdapter extends BaseAdapter {
  constructor(options) {
    super(options);
    this.store = new Map();
  }

  set(key, value) { this.store.set(key, value); return value; }
  get(key) { return this.store.get(key); }
  delete(key) { return this.store.delete(key); }
  getAllData() { return Object.fromEntries(this.store.entries()); }
  deleteAll() { this.store.clear(); return true; }
}

registerAdapter('custom-map', CustomMapAdapter);

const db = createDatabase({ adapter: 'custom-map' });
db.set('score', 10);
db.add('score', 5); // 15 (inherited from BaseAdapter)
```