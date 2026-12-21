# Adaptörler ve Özel Eklentiler
Sorgu kodunuza dokunmadan depolama motorunu değiştirebilirsiniz.

## Yerleşik Adaptörler
| Adaptör | Bağımlılık | Çalışma Modu | Kullanım Alanı |
| :--- | :--- | :--- | :--- |
| `jsondb` | Yok | Senkron | Küçük botlar ve yapılandırma dosyaları |
| `multifile-jsondb` | Yok | Senkron | Tablo bazlı büyüyen Discord botları |
| `sqlitedb` | Yok (Node 22.5+) / `better-sqlite3` | Senkron | Transaction destekli yerel depolama (WAL) |
| `memorydb` | Yok | Senkron | Birim testleri ve geçici önbellek |
| `bsondb` | `bson` | Senkron | İkili (binary) yerel depolama |
| `yamldb` | `yaml` | Senkron | Elle düzenlenebilir ayar dosyaları |
| `mongodb` | `mongoose` | Asenkron (`await`) | Çok sunuculu üretim ortamları |
| `redisdb` | `ioredis` / `redis` | Asenkron (`await`) | Dağıtık önbellek ve hızlı key-value |
| `postgresdb` | `pg` | Asenkron (`await`) | İlişkisel SQL ve bulut altyapıları |
| `mysqldb` | `mysql2` | Asenkron (`await`) | MySQL / MariaDB tablosu, SQL `transaction()` ve TTL |
| `firebasedb` | `firebase-admin` | Asenkron (`await`) | Firebase Realtime Database ve şifreli depolama |

> `adapter` ve `setAdapter()` seçeneklerinde kısa takma adlar (`json`, `yaml`, `bson`, `sqlite`, `memory`, `redis`, `postgres`, `mysql`, `firebase`, `mongo`) da kabul edilir.

---

## Her Adaptör İçin Kurulum Örnekleri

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

### 2. Çoklu Dosya JSON (`multifile-jsondb`)
Üst seviye anahtarları ayrı atomik `.json` dosyalarına (`users.json`, `config.json`) böler. Yoğun döngülerde `autoFlush: false` açıp çıkışta `db.flush()` veya `db.close()` çağırabilirsiniz:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
  autoFlush: true, // toplu yazma için false + writeDelay: 100
});

db.set('users.123.coins', 500);
console.log(db.tables()); // ['mzrdb', 'users']
```

### 3. SQLite (`sqlitedb`)
Node.js 22.5+ üzerinde ek paket kurmadan yerleşik `node:sqlite` (WAL modu) kullanır (eski sürümlerde `better-sqlite3`):

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'sqlitedb',
  folder: './mzrdb',
  file: 'store', // veya ':memory:'
});

db.transaction((tx) => {
  tx.subtract('economy.ali', 50);
  tx.add('economy.veli', 50);
});
```

### 4. Bellek İçi (`memorydb`)
```js
const { createDatabase } = require('mzrdb');

const cache = createDatabase({ adapter: 'memorydb' });
cache.set('rateLimit.127_0_0_1', 1, { ttl: 10_000 });
```

### 5. BSON (`bsondb`)
`npm install bson` gerektirir:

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
`npm install yaml` gerektirir:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'yamldb',
  folder: './mzrdb',
  file: 'settings',
  readable: true,
});

db.set('bot.language', 'tr');
```

### 7. MongoDB (`mongodb`)
`npm install mongoose` gerektirir (tüm işlemler asenkrondur, `await` ile kullanılır):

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
`npm install ioredis` (veya `npm install redis`) gerektirir. `{ ttl }` için doğrudan Redis `PX` süresini kullanır:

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
`npm install pg` gerektirir. Tabloyu otomatik oluşturur, yerel SQL `transaction()` ve TTL destekler:

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'postgresdb',
  url: process.env.DATABASE_URL,
  tableName: 'mzrdb_kv',
});

await db.transaction(async (tx) => {
  await tx.subtract('economy.ali', 100);
  await tx.add('economy.veli', 100);
});
await db.disconnect();
```

### 10. MySQL / MariaDB (`mysqldb`)
`npm install mysql2` gerektirir. Tabloyu otomatik oluşturur, yerel SQL `transaction()`, `expires_at` TTL ve AES-256-GCM şifreleme destekler:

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
  await tx.subtract('economy.ali', 100);
  await tx.add('economy.veli', 100);
});
await db.disconnect();
```

### 11. Firebase Realtime Database (`firebasedb`)
`npm install firebase-admin` gerektirir. Firebase RTDB'deki özel karakterleri (`.`, `$`, `#`, `[`, `]`, `/`) güvenli biçimde kodlar; TTL meta verisi ve isteğe bağlı şifreleme destekler:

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

---

## Özel Adaptör Yazma
`BaseAdapter` sınıfını genişleterek `add`, `subtract`, `push`, `find*`, `ensure`, `transaction`, `TTL` ve `ping` özelliklerini otomatik miras alabilirsiniz:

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