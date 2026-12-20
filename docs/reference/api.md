# API Reference

## Configuration & Lifecycle
- `createDatabase(options?)` / `new MzrDB(options?)`
- `MzrDB.registerAdapter(name, AdapterClass)` / `registerAdapter(name, AdapterClass)`
- `setAdapter(nameOrClass, options?)`
- `setFolder(dir)`, `setFile(name)`, `setSeparator(char)` (alias `setSeperator`)
- `setReadable(bool)`, `setNoBlankData(bool)`, `setLanguage('en' | 'tr' | 'es' | 'de' | 'pt')`
- `setShowSupportLink(bool)`, `setEncryption(secret)`, `setAutoFlush(bool)`, `setCheckUpdates(bool)`
- `flush()`, `close()`, `destroy()`
- `on(event, fn)`, `once(event, fn)`, `off(event, fn)` (`'set'`, `'delete'`, `'clear'`)

## Key-Value & Helpers
- `set(key, value, { ttl?, keepTtl? }?)`
- `get(key)` / `fetch(key)`
- `has(key)` / `check(key)`
- `type(key)`
- `delete(key)` / `del(key)`
- `ensure(key, defaultValue)`
- `update(key, (current) => nextValue, options?)`
- `setMany(entries, options?)`, `getMany(keys)`, `deleteMany(keys)`
- `ttl(key)`, `persist(key)`, `pruneExpired()`

## Numbers & Arrays
- `add(key, num)`, `subtract(key, num)` / `sub(key, num)`
- `push(key, item)`, `unpush(key, item)`
- `setByPriority(key, value, index)`, `delByPriority(key, index)`

## Queries, Scans & Backups
- `find(key, query, { sort?, limit?, skip? }?)`
- `findOne(key, query)`
- `findAndUpdate(key, query, updateOrFn)`
- `findOneAndUpdate(key, query, updateOrFn)`
- `findAndDelete(key, query)`
- `findOneAndDelete(key, query)`
- `all(mode?)`, `getAll()`, `fetchAll()`, `deleteAll()`, `clear()`
- `startsWith(prefix)`, `endsWith(suffix)`, `includes(substr)`
- `backup(name)`, `loadBackup(path)`, `export(file)` / `exports(file)`
- `tables()`, `migrate(sourcePath?)`
- `length('all' | 'object')`, `size`, `ping`, `version`
- MongoDB async helpers: `uptime()`, `connection()`, `disconnect()`, `deleteMongo()`, `move(quickDb)`, `moveToMongo(source)`