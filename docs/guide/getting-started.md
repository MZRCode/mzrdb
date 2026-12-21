# Getting Started
**mzrdb** is a database module for Node.js (`>=18`) and TypeScript apps providing a single unified interface across JSON, Multi-File JSON, SQLite, Redis, PostgreSQL, MySQL, Firebase, BSON, YAML, Memory, and MongoDB.

## Installation
```bash
npm install mzrdb
```

Install optional drivers only if you need them:

```bash
npm install mongoose       # mongodb adapter
npm install ioredis        # redisdb adapter (or 'redis')
npm install pg             # postgresdb adapter
npm install mysql2         # mysqldb adapter
npm install firebase-admin # firebasedb adapter
npm install bson           # bsondb adapter
npm install yaml           # yamldb adapter
npm install better-sqlite3 # sqlitedb fallback on Node.js < 22.5
```

## Isolated Instances vs Singleton

### Isolated Instances (Recommended)
Use `createDatabase()` or `new MZRdb()` when you want multiple independent databases or cleaner TypeScript inference:

```ts
import { createDatabase } from 'mzrdb';

const usersDb = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
  language: 'en',
  showSupportLink: false,
});

usersDb.ensure('123', { coins: 100, active: false });
usersDb.update('123.coins', (n) => (n || 0) + 50);
```

### Classic Singleton
```js
const db = require('mzrdb');

db.setAdapter('jsondb');
db.setFolder('./mzrdb');
db.setFile('app');
db.set('settings.maintenance', false);
```

## Storing `0`, `false`, and Empty Strings
`mzrdb` preserves `0`, `false`, and `""` as valid stored values so default fallbacks (`db.get('key') ?? defaultVal`) behave predictably. If you explicitly want empty strings (`""`) and `null` stripped on write, enable `noBlankData`:

```js
const db = createDatabase({ adapter: 'jsondb', noBlankData: true });
```

## Scoped Paths (`db.path`) & `*Async` Methods
Namespace related keys with `db.path()` and use `*Async` methods (`setAsync`, `getAsync`, `deleteAsync`, etc.) across both sync and async adapters:

```js
const users = db.path('users');
users.set('123.name', 'Ada');
await users.getAsync('123'); // { name: 'Ada' }
```

## Embedded Web Panel & Studio UI
Launch an admin web UI directly from your running application (`db.setWebPanel`) or from the CLI (`npx mzrdb studio`):

```js
db.setWebPanel(true, 2229, { password: 'secret' });
```

```bash
npx mzrdb studio --adapter multifile-jsondb --folder ./mzrdb --port 4545
```

See [CLI, Studio & MCP Server](/guide/cli-and-mcp) for all flags (`--readonly`, `--key`, `--file`, `--password`, `--url`) and security details.