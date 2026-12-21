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

## Yerel JSON'dan MongoDB'ye Geçiş
```js
const db = require('mzrdb');
db.setAdapter('mongodb', { url: process.env.MONGO_URL });
await db.moveToMongo('./mzrdb/mzrdb.json');
```