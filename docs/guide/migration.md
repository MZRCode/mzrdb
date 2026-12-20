# Migration Guide

## Single-File `jsondb` to `multifile-jsondb`
Top-level objects become individual atomic JSON files (`users.json`, `config.json`), while top-level primitives remain in the default root file (`mzrdb.json`). Non-Latin characters in table names are automatically normalized to ASCII filenames.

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

## `quick.db` to `mzrdb`
Supports both legacy (`fetchAll()`) and modern (`all()`) `quick.db` instances:

```js
const db = require('mzrdb');
const quickdb = require('quick.db');

db.setAdapter('multifile-jsondb');
await db.move(quickdb);
```

## Local JSON to MongoDB
```js
const db = require('mzrdb');
db.setAdapter('mongodb', { url: process.env.MONGO_URL });

await db.moveToMongo('./mzrdb/mzrdb.json');
```