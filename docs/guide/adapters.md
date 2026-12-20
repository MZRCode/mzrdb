# Adapters & Custom Plugins
Switch storage formats without rewriting application queries.

## Built-in Adapters
| Adapter | Dependencies | Persistence | Notes |
| :--- | :--- | :--- | :--- |
| `jsondb` | None | Single `.json` file | Great for configs and small projects |
| `multifile-jsondb` | None | Per-table `.json` files | Caches tables in memory; normalizes non-Latin table names |
| `sqlitedb` | None (Node 22.5+) / `better-sqlite3` | `.sqlite` (WAL) or `:memory:` | Transactional `setMany`, native SQLite TTL |
| `memorydb` | None | RAM | Ideal for unit tests & ephemeral caches |
| `bsondb` | `bson` | `.bson` binary | Compact binary format (16 MB BSON doc limit applies) |
| `yamldb` | `yaml` | `.yaml` file | Human-friendly configuration storage |
| `mongodb` | `mongoose` | MongoDB collection | Asynchronous (`await` required on all operations) |

## Multi-File JSON Batch Mode
By default, `multifile-jsondb` flushes writes atomically right away (`autoFlush: true`). For high-frequency loops (e.g. game ticks or bulk imports), disable `autoFlush` and flush on shutdown:

```js
const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './data',
  autoFlush: false,
  writeDelay: 100,
});

for (let i = 0; i < 1000; i++) {
  db.set(`users.${i}`, { xp: i });
}

db.flush(); // or db.close()
```

## Writing a Custom Adapter
Extend `BaseAdapter` to inherit `add`, `subtract`, `push`, `unpush`, `find*`, `ensure`, `update`, `startsWith`, `TTL`, and `ping`:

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