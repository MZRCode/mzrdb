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

## Local JSON to MongoDB (and Back)
```js
const db = require('mzrdb');
db.setAdapter('mongodb', { url: process.env.MONGO_URL });

await db.moveToMongo('./mzrdb/mzrdb.json');
```

To copy entries from MongoDB back into any active adapter:

```js
const mongoDb = createDatabase({ adapter: 'mongodb', url: process.env.MONGO_URL });
const localDb = createDatabase({ adapter: 'multifile-jsondb', folder: './mzrdb' });

await localDb.moveFromMongo(mongoDb);
```

## Programmatic Data Migrations
Register ordered migration callbacks with `registerMigration(name, fn)` and run them with `await db.migrate()` on any adapter:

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