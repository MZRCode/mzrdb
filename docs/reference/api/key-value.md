# Key-Value, Batch & TTL
Core CRUD operations, atomic helpers, batched writes, and time-to-live (TTL) expiration.

## `set(key, value, options?)` <Badge type="info" text="Emits: set" /> <Badge type="info" text="Async: setAsync" /> {#set}
```ts
set<T>(key: string, value: T, options?: SetOptions): T | Promise<T>
```

Stores any JSON-serializable value at `key` (supports nested dot-notation). Preserves `0`, `false`, and `""`. Rejects prototype-pollution segments (`__proto__`, `constructor`, `prototype`) and path traversal (`../`). Accepts `{ ttl: number | Date, keepTtl?: boolean }`. In-memory adapters deep-clone values on write and read to prevent reference mutation.

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `key` | `string` | — | Dot-notation key path (e.g. `'users.101.name'`). |
| `value` | `T` | — | Value to store (`object`, `array`, `string`, `number`, `boolean`, `null`). |
| `options` | [`SetOptions`](/reference/api/options#setoptions) | — | Optional `{ ttl, keepTtl }` expiration settings. |

```js
db.set('users.101', { name: 'Kaan', coins: 0, banned: false });
db.set('cooldown.101', true, { ttl: 60_000 });
```

---

## `get(key)` <Badge type="info" text="Alias: fetch" /> <Badge type="info" text="Async: getAsync" /> {#get}
```ts
get<T>(key: string): T | undefined | Promise<T | undefined>
```

Reads the value stored at `key`, or returns `undefined` if missing or expired. Automatically prunes expired TTL keys (emitting `'expire'`) and returns deep-cloned values on in-memory caches.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Key path to retrieve. |

```js
const coins = db.get('users.101.coins') ?? 0;
const name = db.fetch('users.101.name');
```

---

## `has(key)` <Badge type="info" text="Alias: check" /> {#has}
```ts
has(key: string): boolean | Promise<boolean>
```

Returns `true` if `key` exists and has not expired — even when its value is `0`, `false`, `""`, or `null`.

```js
if (!db.has('users.101')) {
  db.set('users.101.coins', 0);
}
```

---

## `type(key)` {#type}
```ts
type(key: string): string | null | Promise<string | null>
```

Returns `'array'`, `'null'`, `'object'`, `'string'`, `'number'`, `'boolean'`, or `null` if the key does not exist.

```js
db.set('inventory', ['sword', 'shield']);
console.log(db.type('inventory')); // 'array'
```

---

## `delete(key)` <Badge type="info" text="Alias: del" /> <Badge type="info" text="Emits: delete" /> {#delete}
```ts
delete(key: string): boolean | Promise<boolean>
```

Removes `key` (or nested property) along with any attached TTL entry. Returns `true` if removed, `false` if not found.

```js
db.delete('cooldown.101');
db.del('users.101.tempFlag');
```

---

## `ensure(key, defaultValue)` {#ensure}
```ts
ensure<T>(key: string, defaultValue: T): T | Promise<T>
```

Returns the existing value if `key` is defined; otherwise writes `defaultValue` and returns it.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Key path to read or initialize. |
| `defaultValue` | `T` | Value written if `key` is `undefined`. |

```js
const profile = db.ensure('users.101', { coins: 100, xp: 0 });
```

---

## `update(key, updater, options?)` {#update}
```ts
update<T>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): T | Promise<T>
```

Reads `key`, passes the current value to `updater`, and saves the returned value. If `updater` returns `undefined`, the key is deleted.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Key path to transform. |
| `updater` | `(current: T \| undefined) => T` | Transformation function. |
| `options` | [`SetOptions`](/reference/api/options#setoptions) | Optional `{ ttl, keepTtl }`. |

```js
db.update('users.101.coins', (n = 0) => n + 50, { keepTtl: true });
```

---

## `setMany(entries, options?)` <Badge type="tip" text="Fast Batch" /> {#setmany}
```ts
setMany(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Record<string, any>
```

Writes multiple entries in a single batched flush (or single SQLite transaction). Up to 100x faster than looping `db.set()` on local adapters.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `entries` | `Record<string, any> \| Array<[string, any]>` | Plain object or `[key, value]` tuples. |
| `options` | [`SetOptions`](/reference/api/options#setoptions) | Optional `{ ttl, keepTtl }` applied to all entries. |

```js
db.setMany({
  'config.prefix': '?',
  'users.101.name': 'Kaan',
  'users.102.name': 'Deniz',
});
```

---

## `getMany(keys)` {#getmany}
```ts
getMany<T>(keys: string[]): Record<string, T | undefined>
```

Reads an array of keys and returns an object mapping each requested key to its value (or `undefined`).

```js
const res = db.getMany(['config.prefix', 'users.101.coins']);
// { 'config.prefix': '?', 'users.101.coins': 150 }
```

---

## `deleteMany(keys)` <Badge type="info" text="Emits: delete" /> {#deletemany}
```ts
deleteMany(keys: string[]): number | Promise<number>
```

Deletes all keys in the array and returns the count of removed keys.

```js
const removed = db.deleteMany(['temp.a', 'temp.b']);
```

---

## `ttl(key)` {#ttl}
```ts
ttl(key: string): number | null | Promise<number | null>
```

Returns remaining time-to-live in milliseconds, or `null` if the key has no expiration. Uses Redis `PTTL` natively on `redisdb`.

```js
const msRemaining = db.ttl('cooldown.101');
```

---

## `persist(key)` {#persist}
```ts
persist(key: string): boolean | Promise<boolean>
```

Removes an active TTL expiration timer from `key`, making it permanent. Returns `true` if a timer was removed.

```js
db.persist('cooldown.101');
```

---

## `pruneExpired()` {#pruneexpired}
```ts
pruneExpired(): number | Promise<number>
```

Immediately deletes all expired TTL entries across the store, emits `'expire'` for each purged key, and returns the number of purged keys.

> **Async Twins:** Every method on this page also has an explicit `*Async` variant (`setAsync`, `getAsync`, `fetchAsync`, `hasAsync`, `checkAsync`, `typeAsync`, `deleteAsync`, `delAsync`, `ensureAsync`, `updateAsync`, `setManyAsync`, `getManyAsync`, `deleteManyAsync`, `ttlAsync`, `persistAsync`, `pruneExpiredAsync`) that always returns a `Promise`.

```js
const cleaned = db.pruneExpired();
```