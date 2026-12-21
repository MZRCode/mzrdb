# Veri Taşıma Rehberi

## Tek Dosya `jsondb`'den `multifile-jsondb`'ye Geçiş
Üst seviye nesneler ayrı tablo dosyalarına (`users.json`, `config.json`) bölünür. Türkçe ve Latin dışı karakterler de otomatik olarak ASCII dosya adlarına dönüştürülür (`günlük` → `gunluk.json`).

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
});

db.migrate('./old-db/mzrdb.json');
console.log(db.tables());
```

## `quick.db`'den `mzrdb`'ye Geçiş
```js
const db = require('mzrdb');
const quickdb = require('quick.db');

db.setAdapter('multifile-jsondb');
await db.move(quickdb);
```

## Yerel JSON'dan MongoDB'ye (ve Geri) Geçiş
```js
const db = require('mzrdb');
db.setAdapter('mongodb', { url: process.env.MONGO_URL });
await db.moveToMongo('./mzrdb/mzrdb.json');
```

MongoDB verilerini aktif adaptöre aktarmak için:

```js
const mongoDb = createDatabase({ adapter: 'mongodb', url: process.env.MONGO_URL });
const localDb = createDatabase({ adapter: 'multifile-jsondb', folder: './mzrdb' });

await localDb.moveFromMongo(mongoDb);
```

## Programatik Veri Taşıma (`registerMigration`)
Tüm adaptörlerde sıralı şema/veri migration adımları tanımlayıp `await db.migrate()` ile çalıştırabilirsiniz:

```js
const db = createDatabase({ adapter: 'sqlitedb', folder: './mzrdb' });

db.registerMigration('rename-legacy-key', async (database) => {
  const oldVal = await database.getAsync('legacy.token');
  if (oldVal !== undefined) {
    await database.setAsync('auth.token', oldVal);
    await database.deleteAsync('legacy.token');
  }
});

await db.migrate();
```