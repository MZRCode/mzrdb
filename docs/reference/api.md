# API Reference
Browse every class, option, property, method, and event in **mzrdb**. Click any entry below to view its full signature, parameter/options table, and runnable code example.

## Classes & Factories
| Symbol | Summary |
| :--- | :--- |
| [`createDatabase(options?)`](/reference/api/configuration#createdatabase) | Create an isolated `MZRdb` or `AsyncMZRdb` instance (recommended) |
| [`new MZRdb(options?)`](/reference/api/configuration#new-mzrdb) | Instantiate the primary `MZRdb` database class |
| [`db.path(prefix)`](/reference/api/configuration#path) | Create a prefix-scoped sub-database wrapper (`ScopedDatabase`) |
| [`BaseAdapter`](/reference/api/migration-events#baseadapter) | Base class for building custom storage adapters |
| [`registerAdapter(name, AdapterClass)`](/reference/api/migration-events#registeradapter) | Register a custom adapter plugin globally |

## Options & Types
| Type | Summary |
| :--- | :--- |
| [`MZRdbOptions`](/reference/api/options#mzrdboptions) | Constructor, local, MultiFile, Web Panel, encryption, and remote connection options |
| [`SetOptions`](/reference/api/options#setoptions) | `{ ttl, keepTtl }` expiration options (`number \| Date`) for `set`, `update`, and `setMany` |
| [`FindQuery` & `QueryOperators`](/reference/api/options#findquery-and-queryoperators) | Mongo-like filter object (`$eq`..`$exists`) or callback predicate |
| [`FindOptions`](/reference/api/options#findoptions) | `{ sort, skip, limit }` sorting and pagination options for `find` |
| [`MongoOptions`](/reference/api/options#mongooptions) | Dedicated MongoDB connection configuration object |
| [`MySQLOptions` & `FirebaseOptions`](/reference/api/options#mysqloptions-and-firebaseoptions) | Connection options for `mysqldb` and `firebasedb` |
| [`WebPanelOptions`](/reference/api/options#webpaneloptions) | Embedded panel title, auth, theme, and action flags for `setWebPanel()` |
| [`PingMetrics` & `KeyDataPair`](/reference/api/options#pingmetrics-and-keydatapair) | Return types for `.ping` and prefix/suffix scan helpers |

## Properties
- [`.version`](/reference/api/configuration#version) · [`.size`](/reference/api/configuration#size) · [`.ping`](/reference/api/configuration#ping) · [`.webPanelServer`](/reference/api/configuration#webpanelserver)

## Configuration & Lifecycle
- [`setAdapter(adapter, options?)`](/reference/api/configuration#setadapter) · [`setFolder(dir)`](/reference/api/configuration#setfolder) · [`setFile(name)`](/reference/api/configuration#setfile) · [`setSeparator(char)`](/reference/api/configuration#setseparator)
- [`setReadable(bool)`](/reference/api/configuration#setreadable) · [`setNoBlankData(bool)`](/reference/api/configuration#setnoblankdata) · [`setLanguage(lang)`](/reference/api/configuration#setlanguage) · [`setShowSupportLink(bool)`](/reference/api/configuration#setshowsupportlink)
- [`setEncryption(secret)`](/reference/api/configuration#setencryption) (`setEncryptionKey`) · [`setAutoFlush(bool)`](/reference/api/configuration#setautoflush) · [`setCheckUpdates(bool)`](/reference/api/configuration#setcheckupdates) · [`setWebPanel(enabled, portOrOpts, opts)`](/reference/api/configuration#setwebpanel)
- [`path(prefix)`](/reference/api/configuration#path) · [`transaction(fn)`](/reference/api/configuration#transaction) · [`flush()`](/reference/api/configuration#flush) · [`close()`](/reference/api/configuration#close) · [`destroy()`](/reference/api/configuration#destroy)

## Key-Value, Batch & TTL
- [`set(key, value, options?)`](/reference/api/key-value#set) · [`get(key)`](/reference/api/key-value#get) (`fetch`) · [`has(key)`](/reference/api/key-value#has) (`check`) · [`type(key)`](/reference/api/key-value#type) · [`delete(key)`](/reference/api/key-value#delete) (`del`)
- [`ensure(key, defaultValue)`](/reference/api/key-value#ensure) · [`update(key, updater, options?)`](/reference/api/key-value#update)
- [`setMany(entries, options?)`](/reference/api/key-value#setmany) · [`getMany(keys)`](/reference/api/key-value#getmany) · [`deleteMany(keys)`](/reference/api/key-value#deletemany)
- [`ttl(key)`](/reference/api/key-value#ttl) · [`persist(key)`](/reference/api/key-value#persist) · [`pruneExpired()`](/reference/api/key-value#pruneexpired)

## Numbers & Arrays
- [`add(key, value)`](/reference/api/numbers-arrays#add) · [`subtract(key, value)`](/reference/api/numbers-arrays#subtract) (`sub`)
- [`push(key, item)`](/reference/api/numbers-arrays#push) · [`unpush(key, item)`](/reference/api/numbers-arrays#unpush)
- [`setByPriority(key, value, index)`](/reference/api/numbers-arrays#setbypriority) · [`delByPriority(key, index)`](/reference/api/numbers-arrays#delbypriority)

## Queries & Scans
- [`find(key, query, options?)`](/reference/api/queries#find) · [`findOne(key, query)`](/reference/api/queries#findone)
- [`findAndUpdate(key, query, update)`](/reference/api/queries#findandupdate) · [`findOneAndUpdate(key, query, update)`](/reference/api/queries#findoneandupdate)
- [`findAndDelete(key, query)`](/reference/api/queries#findanddelete) · [`findOneAndDelete(key, query)`](/reference/api/queries#findoneanddelete)
- [`all(mode?)`](/reference/api/queries#all) (`getAll`, `fetchAll`) · [`deleteAll()`](/reference/api/queries#deleteall) (`clear`) · [`length(type?)`](/reference/api/queries#length)
- [`startsWith(prefix)`](/reference/api/queries#startswith) · [`endsWith(suffix)`](/reference/api/queries#endswith) · [`includes(substring)`](/reference/api/queries#includes)

## Tables, Backups, Migration & Events
- [`tables()`](/reference/api/migration-events#tables) · [`registerMigration(name, fn)`](/reference/api/migration-events#registermigration) · [`migrate(...)`](/reference/api/migration-events#migrate)
- [`backup(fileName)`](/reference/api/migration-events#backup) · [`loadBackup(filePath)`](/reference/api/migration-events#loadbackup) · [`export(fileName)`](/reference/api/migration-events#export)
- [`move(quickDB)`](/reference/api/migration-events#move) · [`moveToMongo(source)`](/reference/api/migration-events#movetomongo) · [`moveFromMongo(source)`](/reference/api/migration-events#movefrommongo)
- [`on / once / off`](/reference/api/migration-events#events) (`set`, `delete`, `expire`, `clear`) · [`uptime()`](/reference/api/migration-events#uptime) · [`connection()`](/reference/api/migration-events#connection) · [`disconnect()`](/reference/api/migration-events#disconnect) · [`deleteMongo()`](/reference/api/migration-events#deletemongo)

> All CRUD, TTL, number, array, query, and scan methods also provide `*Async` Promise variants (such as `setAsync`, `getAsync`, `allAsync`, `findAsync`).