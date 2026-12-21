# Queries & Scans
Mongo-like array filtering, bulk updates/deletes, and key scanning helpers. All methods also support `*Async` variants (`findAsync`, `findOneAsync`, `allAsync`, `deleteAllAsync`, `startsWithAsync`, etc.), and mutating `find*` helpers emit `'set'`.

## `find(key, query, options?)` <Badge type="tip" text="Mongo-style" /> {#find}
```ts
find<T>(key: string, query: FindQuery<T>, options?: FindOptions<T>): T[]
```

Filters an array of objects stored at `key` using query operators or a callback function, with optional sorting and pagination.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Array key path containing objects. |
| `query` | [`FindQuery<T>`](/reference/api/options#findquery-and-queryoperators) | Operator filter object or `(doc) => boolean` predicate. |
| `options` | [`FindOptions<T>`](/reference/api/options#findoptions) | Optional `{ sort, skip, limit }`. |

```js
const topMods = db.find(
  'players',
  { age: { $gte: 18 }, roles: { $includes: 'mod' } },
  { sort: { score: -1 }, limit: 10 }
);

const startsWithA = db.find('players', (p) => p.name.startsWith('A'));
```

---

## `findOne(key, query)` {#findone}
```ts
findOne<T>(key: string, query: FindQuery<T>): T | null
```

Returns the first matching element from an array key, or `null` if none matches.

```js
const owner = db.findOne('players', { role: 'owner' });
```

---

## `findAndUpdate(key, query, update)` {#findandupdate}
```ts
findAndUpdate<T>(
  key: string,
  query: FindQuery<T>,
  update: Partial<T> | ((doc: T) => Partial<T>)
): Array<{ old: T; new: T }>
```

Updates every matching document inside an array key and returns `{ old, new }` pairs for all modified entries.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Array key path. |
| `query` | [`FindQuery<T>`](/reference/api/options#findquery-and-queryoperators) | Filter criteria. |
| `update` | `Partial<T> \| ((doc: T) => Partial<T>)` | Fields to merge or mapper function. |

```js
const updated = db.findAndUpdate(
  'players',
  { active: true },
  (p) => ({ score: p.score + 10 })
);
```

---

## `findOneAndUpdate(key, query, update)` {#findoneandupdate}
```ts
findOneAndUpdate<T>(
  key: string,
  query: FindQuery<T>,
  update: Partial<T> | ((doc: T) => Partial<T>)
): { old: T; new: T }
```

Updates the first matching document in an array key and returns its `{ old, new }` snapshot.

```js
db.findOneAndUpdate('players', { id: '101' }, { verified: true });
```

---

## `findAndDelete(key, query)` {#findanddelete}
```ts
findAndDelete<T>(key: string, query: FindQuery<T>): T[]
```

Removes every matching element from an array key and returns the removed documents.

```js
const banned = db.findAndDelete('players', { warnings: { $gte: 3 } });
```

---

## `findOneAndDelete(key, query)` {#findoneanddelete}
```ts
findOneAndDelete<T>(key: string, query: FindQuery<T>): T
```

Removes and returns the first matching document from an array key.

```js
const removed = db.findOneAndDelete('players', { id: '101' });
```

---

## `all(modeOrKey?)` <Badge type="info" text="Aliases: getAll, fetchAll" /> {#all}
```ts
all(modeOrKey?: 'all' | 'object' | 'keys' | 'values' | string): any
```

Returns all non-expired entries in the selected shape, or fetches a specific key/table subtree when given a key name such as `'users'` or `'users.admins'`. Aggregates every table file automatically on `multifile-jsondb`.

| `modeOrKey` | Return Shape |
| :--- | :--- |
| `'all'` *(default)* | Plain object `{ key: value }` |
| `'object'` | Entries array `Array<[string, DataValue]>` |
| `'keys'` | Key names `string[]` |
| `'values'` | Values `DataValue[]` |
| `'<key>'` *(e.g. `'users'`)* | Stored value or subtree at that key (`undefined` if missing) |

```js
const allKeys = db.all('keys');
const users = db.all('users');
const snapshot = db.all();
```

---

## `deleteAll()` <Badge type="info" text="Alias: clear" /> <Badge type="info" text="Emits: clear" /> {#deleteall}
```ts
deleteAll(): true | Promise<true>
```

Clears all records and TTL timers while keeping the underlying database file(s) intact.

```js
db.clear();
```

---

## `startsWith(prefix)` {#startswith}
```ts
startsWith<T>(prefix: string): Array<KeyDataPair<T>>
```

Returns all entries whose key begins with `prefix` as [`KeyDataPair`](/reference/api/options#pingmetrics-and-keydatapair) objects.

```js
const users = db.startsWith('users.');
```

---

## `endsWith(suffix)` {#endswith}
```ts
endsWith<T>(suffix: string): Array<KeyDataPair<T>>
```

Returns all entries whose key ends with `suffix`.

```js
const logs = db.endsWith('_log');
```

---

## `includes(substring)` {#includes}
```ts
includes<T>(substring: string): Array<KeyDataPair<T>>
```

Returns all entries whose key contains `substring`.

```js
const matches = db.includes('premium');
```

---

## `length(type?)` {#length}
```ts
length(type?: 'all' | 'char' | 'object' | 'word'): number
```

Counts entries (`'all'`, default), nested objects (`'object'`), characters (`'char'`), or words (`'word'`).

```js
console.log(db.length('all'));
```