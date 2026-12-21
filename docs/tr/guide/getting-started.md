# Başlangıç
**mzrdb**, Node.js (`>=18`) ve TypeScript uygulamaları için tek arayüz üzerinden JSON, Multi-File JSON, SQLite, Redis, PostgreSQL, MySQL, Firebase, BSON, YAML, Memory ve MongoDB destekleyen veritabanı modülüdür.

## Kurulum
```bash
npm install mzrdb
```

Yalnızca kullanacağınız isteğe bağlı sürücüleri kurabilirsiniz:

```bash
npm install mongoose       # mongodb adaptörü için
npm install ioredis        # redisdb adaptörü için (veya 'redis')
npm install pg             # postgresdb adaptörü için
npm install mysql2         # mysqldb adaptörü için
npm install firebase-admin # firebasedb adaptörü için
npm install bson           # bsondb adaptörü için
npm install yaml           # yamldb adaptörü için
npm install better-sqlite3 # Node.js < 22.5 üzerinde sqlitedb için
```

## Çoklu Instance ve Tekil (Singleton) Kullanım

### İzole Instance Kullanımı (Önerilen)
```ts
import { createDatabase } from 'mzrdb';

const usersDb = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
  language: 'tr',
  showSupportLink: false,
});

usersDb.ensure('123', { coins: 100, active: false });
usersDb.update('123.coins', (n) => (n || 0) + 50);
```

### Klasik Tekil (Singleton) Kullanım
```js
const db = require('mzrdb');

db.setAdapter('jsondb');
db.setFolder('./mzrdb');
db.setFile('app');
db.set('settings.maintenance', false);
```

## `0`, `false` ve Boş String Saklama
`mzrdb`, `0`, `false` ve `""` değerlerini silmez, olduğu gibi saklar. Böylece `db.get('key') ?? varsayilan` gibi kontrollerde yanlışlıkla varsayılan değere düşülmez. Boş string ve `null` değerlerinin yazarken temizlenmesini istiyorsanız `noBlankData: true` seçeneğini açabilirsiniz.

## Ön Ekli Alt Veritabanı (`db.path`) ve `*Async` Metotlar
İlgili anahtarları `db.path()` ile gruplayabilir, hem senkron hem asenkron adaptörlerde `*Async` metotlarını (`setAsync`, `getAsync`, `deleteAsync` vb.) aynı imzayla kullanabilirsiniz:

```js
const users = db.path('users');
users.set('123.name', 'Ada');
await users.getAsync('123'); // { name: 'Ada' }
```

## Gömülü Web Panel ve Studio Arayüzü
Çalışan uygulamanızın içinden (`db.setWebPanel`) veya CLI üzerinden (`npx mzrdb studio`) tarayıcı arayüzünü (`http://127.0.0.1:4545`) açabilirsiniz:

```js
db.setWebPanel(true, 2229, { password: 'secret' });
```

```bash
npx mzrdb studio --adapter multifile-jsondb --folder ./mzrdb --port 4545
```

Tüm bayraklar (`--readonly`, `--key`, `--file`, `--password`, `--url`) ve güvenlik ayrıntıları için [CLI, Studio ve MCP Sunucusu](/tr/guide/cli-and-mcp) rehberine bakın.