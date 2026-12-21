# Querying, TTL & Encryption

## Advanced Collection Querying
Arrays of objects stored under a key can be filtered, sorted, paginated, and updated atomically.

```js
db.set('players', [
  { name: 'Ada', age: 25, score: 340, roles: ['admin', 'mod'] },
  { name: 'Bob', age: 17, score: 120, roles: ['user'] },
  { name: 'Eve', age: 22, score: 250, roles: ['mod'] },
]);

// Filter with operators + sort + pagination
const topMods = db.find(
  'players',
  { age: { $gte: 18 }, roles: { $includes: 'mod' } },
  { sort: { score: -1 }, limit: 10, skip: 0 }
);

// Filter with predicate function
const aNames = db.find('players', (p) => p.name.startsWith('A'));

// Atomic functional updates
db.findOneAndUpdate(
  'players',
  { name: 'Bob' },
  (doc) => ({ score: doc.score + 50 })
);
```

Supported operators: `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$includes`, `$regex`, `$exists`.

## Time-To-Live (TTL)
Auto-expire keys using milliseconds or a `Date` expiration timestamp across all local adapters as well as `redisdb`, `postgresdb`, `mysqldb`, and `firebasedb`. Listen for automatic expirations with the `'expire'` event:

```js
db.on('expire', ({ key }) => console.log('Expired:', key));

db.set('cooldown.user_1', true, { ttl: 60_000 }); // Expires in 60s
db.set('promo.banner', 'sale', { ttl: new Date(Date.now() + 3600_000) });
db.ttl('cooldown.user_1');     // Remaining ms (or null if no TTL)
db.persist('cooldown.user_1'); // Keep forever
db.pruneExpired();             // Immediately purge all expired entries
```

## AES-256-GCM Encryption
Encrypt database payloads at rest with zero external dependencies across local adapters (`jsondb`, `multifile-jsondb`, `sqlitedb`, `bsondb`, `yamldb`) and remote adapters (`redisdb`, `postgresdb`, `mysqldb`, `firebasedb`):

```js
const db = createDatabase({
  adapter: 'sqlitedb',
  folder: './secure-data',
  file: 'secrets',
  encryptionKey: process.env.MZRDB_SECRET,
});
```

## Security Hardening
- Rejects `__proto__`, `constructor`, and `prototype` key segments to prevent prototype pollution.
- Resolves file paths strictly inside `folder` to block `../` path traversal.