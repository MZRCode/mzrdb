# Getting Started
**mzrdb** is a database module for Node.js (`>=18`) and TypeScript apps providing a single unified interface across JSON, Multi-File JSON, SQLite, Redis, PostgreSQL, BSON, YAML, Memory, and MongoDB.

## Installation
```bash
npm install mzrdb
```

Install optional drivers only if you need them:

```bash
npm install mongoose       # mongodb adapter
npm install ioredis        # redisdb adapter (or 'redis')
npm install pg             # postgresdb adapter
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

## Visual Database Browser (`mzrdb studio`)
You can inspect and edit your local database directly in your browser at `http://127.0.0.1:4545`:

```bash
npx mzrdb studio --adapter multifile-jsondb --folder ./mzrdb --port 4545
```

See [CLI, Studio & MCP Server](/guide/cli-and-mcp) for all flags (`--readonly`, `--key`, `--file`) and security details.