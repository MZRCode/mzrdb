# API Reference
Browse every class, option, property, method, and event in **mzrdb**. Click any entry below to view its full signature, parameter/options table, and runnable code example.

## Classes & Factories
| Symbol | Summary |
| :--- | :--- |
| [`createDatabase(options?)`](/reference/api/configuration#createdatabase) | Create an isolated `MZRdb` instance (recommended) |
| [`new MZRdb(options?)`](/reference/api/configuration#new-mzrdb) | Instantiate the primary `MZRdb` database class |
| [`BaseAdapter`](/reference/api/migration-events#baseadapter) | Base class for building custom storage adapters |
| [`registerAdapter(name, AdapterClass)`](/reference/api/migration-events#registeradapter) | Register a custom adapter plugin globally |

## Options & Types
| Type | Summary |
| :--- | :--- |
| [`MZRdbOptions`](/reference/api/options#mzrdboptions) | All 20+ constructor, local, MultiFile, encryption, and remote connection options |
| [`SetOptions`](/reference/api/options#setoptions) | `{ ttl, keepTtl }` expiration options for `set`, `update`, and `setMany` |
| [`FindQuery` & `QueryOperators`](/reference/api/options#findquery-and-queryoperators) | Mongo-like filter object (`$eq`..`$exists`) or callback predicate |
| [`FindOptions`](/reference/api/options#findoptions) | `{ sort, skip, limit }` sorting and pagination options for `find` |
| [`MongoOptions`](/reference/api/options#mongooptions) | Dedicated MongoDB connection configuration object |
| [`PingMetrics` & `KeyDataPair`](/reference/api/options#pingmetrics-and-keydatapair) | Return types for `.ping` and prefix/suffix scan helpers |

## Properties
- [`.version`](/reference/api/configuration#version) · [`.size`](/reference/api/configuration#size) · [`.ping`](/reference/api/configuration#ping)

## Configuration & Lifecycle
- [`setAdapter(adapter, options?)`](/reference/api/configuration#setadapter) · [`setFolder(dir)`](/reference/api/configuration#setfolder) · [`setFile(name)`](/reference/api/configuration#setfile) · [`setSeparator(char)`](/reference/api/configuration#setseparator)
- [`setReadable(bool)`](/reference/api/configuration#setreadable) · [`setNoBlankData(bool)`](/reference/api/configuration#setnoblankdata) · [`setLanguage(lang)`](/reference/api/configuration#setlanguage) · [`setShowSupportLink(bool)`](/reference/api/configuration#setshowsupportlink)
- [`setEncryption(secret)`](/reference/api/configuration#setencryption) · [`setAutoFlush(bool)`](/reference/api/configuration#setautoflush) · [`setCheckUpdates(bool)`](/reference/api/configuration#setcheckupdates)
- [`transaction(fn)`](/reference/api/configuration#transaction) · [`flush()`](/reference/api/configuration#flush) · [`close()`](/reference/api/configuration#close) · [`destroy()`](/reference/api/configuration#destroy)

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
- [`tables()`](/reference/api/migration-events#tables) · [`migrate(sourcePath?)`](/reference/api/migration-events#migrate)
- [`backup(fileName)`](/reference/api/migration-events#backup) · [`loadBackup(filePath)`](/reference/api/migration-events#loadbackup) · [`export(fileName)`](/reference/api/migration-events#export)
- [`move(quickDB)`](/reference/api/migration-events#move) · [`moveToMongo(source)`](/reference/api/migration-events#movetomongo)
- [`on / once / off`](/reference/api/migration-events#events) · [`uptime()`](/reference/api/migration-events#uptime) · [`connection()`](/reference/api/migration-events#connection) · [`disconnect()`](/reference/api/migration-events#disconnect) · [`deleteMongo()`](/reference/api/migration-events#deletemongo)