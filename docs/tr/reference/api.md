# API Referansı
**mzrdb** içindeki tüm sınıf, seçenek, özellik, metot ve olayları buradan inceleyebilirsiniz. İmzayı, parametre/seçenek tablolarını ve örnek kodu görmek için istediğiniz başlığa tıklayın.

## Sınıflar ve Kurucular
| Sembol | Özet |
| :--- | :--- |
| [`createDatabase(options?)`](/tr/reference/api/configuration#createdatabase) | İzole bir `MZRdb` veya `AsyncMZRdb` örneği oluşturur (önerilen) |
| [`new MZRdb(options?)`](/tr/reference/api/configuration#new-mzrdb) | Ana `MZRdb` veritabanı sınıfını başlatır |
| [`db.path(prefix)`](/tr/reference/api/configuration#path) | Belirli bir ön ek altında alt veritabanı görünümü döndürür |
| [`BaseAdapter`](/tr/reference/api/migration-events#baseadapter) | Özel depolama adaptörü yazmak için temel sınıf |
| [`registerAdapter(name, AdapterClass)`](/tr/reference/api/migration-events#registeradapter) | Özel adaptör eklentisini global olarak kaydeder |

## Seçenekler ve Tipler
| Tür | Özet |
| :--- | :--- |
| [`MZRdbOptions`](/tr/reference/api/options#mzrdboptions) | Yerel, MultiFile, Web Panel, şifreleme ve uzak bağlantı için kurucu seçenekleri |
| [`SetOptions`](/tr/reference/api/options#setoptions) | `set`, `update` ve `setMany` için `{ ttl, keepTtl }` (`number \| Date`) süre ayarları |
| [`FindQuery` ve `QueryOperators`](/tr/reference/api/options#findquery-ve-queryoperators) | MongoDB tarzı filtre nesnesi (`$eq`..`$exists`) veya callback fonksiyonu |
| [`FindOptions`](/tr/reference/api/options#findoptions) | `find` için `{ sort, skip, limit }` sıralama ve sayfalama seçenekleri |
| [`MongoOptions`](/tr/reference/api/options#mongooptions) | MongoDB bağlantı yapılandırma nesnesi |
| [`MySQLOptions` ve `FirebaseOptions`](/tr/reference/api/options#mysqloptions-ve-firebaseoptions) | `mysqldb` ve `firebasedb` bağlantı ayarları |
| [`WebPanelOptions`](/tr/reference/api/options#webpaneloptions) | `setWebPanel()` için başlık, kimlik doğrulama, tema ve eylem bayrakları |
| [`PingMetrics` ve `KeyDataPair`](/tr/reference/api/options#pingmetrics-ve-keydatapair) | `.ping` ve ön ek/son ek taramalarının dönüş tipleri |

## Özellikler
- [`.version`](/tr/reference/api/configuration#version) · [`.size`](/tr/reference/api/configuration#size) · [`.ping`](/tr/reference/api/configuration#ping) · [`.webPanelServer`](/tr/reference/api/configuration#webpanelserver)

## Yapılandırma ve Yaşam Döngüsü
- [`setAdapter(adapter, options?)`](/tr/reference/api/configuration#setadapter) · [`setFolder(dir)`](/tr/reference/api/configuration#setfolder) · [`setFile(name)`](/tr/reference/api/configuration#setfile) · [`setSeparator(char)`](/tr/reference/api/configuration#setseparator)
- [`setReadable(bool)`](/tr/reference/api/configuration#setreadable) · [`setNoBlankData(bool)`](/tr/reference/api/configuration#setnoblankdata) · [`setLanguage(lang)`](/tr/reference/api/configuration#setlanguage) · [`setShowSupportLink(bool)`](/tr/reference/api/configuration#setshowsupportlink)
- [`setEncryption(secret)`](/tr/reference/api/configuration#setencryption) (`setEncryptionKey`) · [`setAutoFlush(bool)`](/tr/reference/api/configuration#setautoflush) · [`setCheckUpdates(bool)`](/tr/reference/api/configuration#setcheckupdates) · [`setWebPanel(enabled, portOrOpts, opts)`](/tr/reference/api/configuration#setwebpanel)
- [`path(prefix)`](/tr/reference/api/configuration#path) · [`transaction(fn)`](/tr/reference/api/configuration#transaction) · [`flush()`](/tr/reference/api/configuration#flush) · [`close()`](/tr/reference/api/configuration#close) · [`destroy()`](/tr/reference/api/configuration#destroy)

## Anahtar-Değer, Toplu İşlem ve TTL
- [`set(key, value, options?)`](/tr/reference/api/key-value#set) · [`get(key)`](/tr/reference/api/key-value#get) (`fetch`) · [`has(key)`](/tr/reference/api/key-value#has) (`check`) · [`type(key)`](/tr/reference/api/key-value#type) · [`delete(key)`](/tr/reference/api/key-value#delete) (`del`)
- [`ensure(key, defaultValue)`](/tr/reference/api/key-value#ensure) · [`update(key, updater, options?)`](/tr/reference/api/key-value#update)
- [`setMany(entries, options?)`](/tr/reference/api/key-value#setmany) · [`getMany(keys)`](/tr/reference/api/key-value#getmany) · [`deleteMany(keys)`](/tr/reference/api/key-value#deletemany)
- [`ttl(key)`](/tr/reference/api/key-value#ttl) · [`persist(key)`](/tr/reference/api/key-value#persist) · [`pruneExpired()`](/tr/reference/api/key-value#pruneexpired)

## Sayılar ve Diziler
- [`add(key, value)`](/tr/reference/api/numbers-arrays#add) · [`subtract(key, value)`](/tr/reference/api/numbers-arrays#subtract) (`sub`)
- [`push(key, item)`](/tr/reference/api/numbers-arrays#push) · [`unpush(key, item)`](/tr/reference/api/numbers-arrays#unpush)
- [`setByPriority(key, value, index)`](/tr/reference/api/numbers-arrays#setbypriority) · [`delByPriority(key, index)`](/tr/reference/api/numbers-arrays#delbypriority)

## Sorgular ve Taramalar
- [`find(key, query, options?)`](/tr/reference/api/queries#find) · [`findOne(key, query)`](/tr/reference/api/queries#findone)
- [`findAndUpdate(key, query, update)`](/tr/reference/api/queries#findandupdate) · [`findOneAndUpdate(key, query, update)`](/tr/reference/api/queries#findoneandupdate)
- [`findAndDelete(key, query)`](/tr/reference/api/queries#findanddelete) · [`findOneAndDelete(key, query)`](/tr/reference/api/queries#findoneanddelete)
- [`all(mode?)`](/tr/reference/api/queries#all) (`getAll`, `fetchAll`) · [`deleteAll()`](/tr/reference/api/queries#deleteall) (`clear`) · [`length(type?)`](/tr/reference/api/queries#length)
- [`startsWith(prefix)`](/tr/reference/api/queries#startswith) · [`endsWith(suffix)`](/tr/reference/api/queries#endswith) · [`includes(substring)`](/tr/reference/api/queries#includes)

## Tablo, Yedek, Veri Taşıma ve Olaylar
- [`tables()`](/tr/reference/api/migration-events#tables) · [`registerMigration(name, fn)`](/tr/reference/api/migration-events#registermigration) · [`migrate(...)`](/tr/reference/api/migration-events#migrate)
- [`backup(fileName)`](/tr/reference/api/migration-events#backup) · [`loadBackup(filePath)`](/tr/reference/api/migration-events#loadbackup) · [`export(fileName)`](/tr/reference/api/migration-events#export)
- [`move(quickDB)`](/tr/reference/api/migration-events#move) · [`moveToMongo(source)`](/tr/reference/api/migration-events#movetomongo) · [`moveFromMongo(source)`](/tr/reference/api/migration-events#movefrommongo)
- [`on / once / off`](/tr/reference/api/migration-events#events) (`set`, `delete`, `expire`, `clear`) · [`uptime()`](/tr/reference/api/migration-events#uptime) · [`connection()`](/tr/reference/api/migration-events#connection) · [`disconnect()`](/tr/reference/api/migration-events#disconnect) · [`deleteMongo()`](/tr/reference/api/migration-events#deletemongo)

> Tüm CRUD, TTL, sayı, dizi, sorgu ve tarama metotlarının her zaman `Promise` döndüren `*Async` karşılıkları da (`setAsync`, `getAsync`, `allAsync`, `findAsync` vb.) mevcuttur.