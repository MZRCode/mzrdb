# Seçenekler ve Tipler
`mzrdb` genelinde kullanılan tüm yapılandırma nesneleri ve sorgu tipleri.

## `MZRdbOptions` {#mzrdboptions}
[`createDatabase(options)`](/tr/reference/api/configuration#createdatabase) veya [`new MZRdb(options)`](/tr/reference/api/configuration#new-mzrdb) çağrısına verilir. Tüm alanlar isteğe bağlıdır.

### Temel ve Yerel Depolama Seçenekleri
| Seçenek | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `adapter` | `'jsondb' \| 'multifile-jsondb' \| 'sqlitedb' \| 'bsondb' \| 'yamldb' \| 'memorydb' \| 'redisdb' \| 'postgresdb' \| 'mysqldb' \| 'firebasedb' \| 'mongodb' \| CustomClass` | `'jsondb'` | Depolama adaptörünün adı (`'mysql'`, `'firebase'`, `'mongo'` gibi kısa adlar dahil) veya özel [`BaseAdapter`](/tr/reference/api/migration-events#baseadapter) sınıfı. |
| `folder` / `dbFolder` | `string` | `'mzrdb'` | Yerel veritabanı dosyalarının ve yedeklerin saklanacağı klasör yolu. |
| `file` / `dbName` | `string` | `'mzrdb'` | Uzantısız ana dosya adı veya kök tablo adı. Bellek içi `sqlitedb` için `':memory:'` verilebilir. |
| `separator` / `seperator` | `string` | `'.'` | Noktalı iç içe anahtar yollarında kullanılan ayırıcı karakter. |
| `readable` | `boolean` | `false` | `true` yapıldığında JSON dosyalarını 2 boşluklu okunabilir biçimde kaydeder. |
| `noBlankData` | `boolean` | `false` | Yazarken boş string (`""`) ve `null` değerlerini temizler (`0` ve `false` her zaman saklanır). |
| `language` | `'en' \| 'tr' \| 'es' \| 'de' \| 'pt'` | `'en'` | Doğrulama ve hata mesajlarının dili. |
| `showSupportLink` | `boolean` | `true` | Doğrulama hatalarına Discord davet bağlantısının eklenip eklenmeyeceğini belirler. |
| `checkUpdates` | `boolean` | `false` | Başlangıçta bir kez arka planda yeni npm sürümü kontrolü yapar. |
| `encryptionKey` | `string \| null` | `null` | Desteklenen yerel adaptörlerde AES-256-GCM şifreleme için kullanılan gizli anahtar. |
| `autoFlush` | `boolean` | `true` | `multifile-jsondb`: `true` her yazmada diske anında kaydeder; `false` RAM'de biriktirir. |
| `writeDelay` | `number` | `100` | `multifile-jsondb`: `autoFlush: false` iken gecikmeli yazma süresi (ms). |
| `webPanel` | `boolean \| WebPanelOptions` | `false` | Kurulum sırasında gömülü Studio Web UI panelini otomatik başlatır. |
| `webPort` | `number` | `2229` | Gömülü Web Panel için dinleme portu. |
| `webPanelOptions` | [`WebPanelOptions`](#webpaneloptions) | `{}` | Gömülü Web Panel için tema, şifre, polling ve işlem izin ayarları. |

### Uzak Adaptör Seçenekleri (`mongodb`, `redisdb`, `postgresdb`, `mysqldb`, `firebasedb`)
| Seçenek | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `url` / `connectionString` | `string` | — | MongoDB, Redis, PostgreSQL, MySQL veya Firebase (`databaseURL`) bağlantı URI adresi. |
| `schema` | `string \| null` | `'mzrdb'` | MongoDB Mongoose model adı veya SQL tablo adı yedeği. |
| `mongoOptions` | [`MongoOptions`](#mongooptions) | — | Ayrı MongoDB yapılandırma nesnesi. |
| `mysqlOptions` | [`MySQLOptions`](#mysqloptions-ve-firebaseoptions) | — | Ayrı MySQL yapılandırma nesnesi. |
| `firebaseOptions` | [`FirebaseOptions`](#mysqloptions-ve-firebaseoptions) | — | Ayrı Firebase yapılandırma nesnesi. |
| `prefix` | `string` | `'mzrdb:'` | `redisdb` anahtarlarına eklenen ad alanı ön eki. |
| `table` / `tableName` | `string` | `'mzrdb_kv'` | PostgreSQL veya MySQL tablo adı (yoksa otomatik oluşturulur). |
| `host` | `string` | `'127.0.0.1'` / `'localhost'` | Redis, PostgreSQL veya MySQL sunucu adresi. |
| `port` | `number` | `6379` / `5432` / `3306` | Redis, PostgreSQL veya MySQL port numarası. |
| `user` | `string` | — | PostgreSQL veya MySQL kullanıcı adı. |
| `password` | `string` | — | Redis, PostgreSQL veya MySQL parolası. |
| `db` / `database` | `number \| string` | `0` | Redis veritabanı numarası (`db`) veya PostgreSQL/MySQL veritabanı adı (`database`). |
| `ssl` | `boolean \| object` | — | `pg.Pool` veya `mysql2` havuzuna iletilen SSL ayarı. |
| `redisOptions` | `Record<string, any>` | `{}` | `ioredis` veya `redis` istemcisine aktarılan ek seçenekler. |
| `client` / `pool` | `any` | — | Mevcut `ioredis`/`redis` istemcinizi, `pg.Pool` veya `mysql2` havuzunuzu doğrudan bağlar. |
| `databaseURL` / `path` / `serviceAccount` | `string \| object` | — | Firebase RTDB adresi, kök düğüm yolu (`'mzrdb'`) ve service account kimliği. |

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  file: 'main',
  readable: true,
  autoFlush: true,
  writeDelay: 100,
  language: 'tr',
  showSupportLink: false,
  encryptionKey: process.env.MZRDB_SECRET,
});
```

---

## `SetOptions` {#setoptions}
[`set()`](/tr/reference/api/key-value#set), [`update()`](/tr/reference/api/key-value#update) ve [`setMany()`](/tr/reference/api/key-value#setmany) için isteğe bağlı süre ayarları.

| Özellik | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `ttl` | `number \| Date` | — | Anahtarın otomatik silinmesine kadar geçecek milisaniye cinsinden pozitif süre veya bitiş `Date` tarihi. |
| `keepTtl` | `boolean` | `false` | Mevcut bir anahtar güncellenirken kalan TTL süresini korur. |

```js
db.set('cooldown.user_1', true, { ttl: 60_000 });
db.set('session.token', 'abc', { ttl: new Date(Date.now() + 3600_000) });
db.update('cooldown.user_1', () => false, { keepTtl: true });
```

---

## `FindQuery` ve `QueryOperators` {#findquery-ve-queryoperators}
[`find()`](/tr/reference/api/queries#find), [`findOne()`](/tr/reference/api/queries#findone), [`findAndUpdate()`](/tr/reference/api/queries#findandupdate), [`findOneAndUpdate()`](/tr/reference/api/queries#findoneandupdate), [`findAndDelete()`](/tr/reference/api/queries#findanddelete) ve [`findOneAndDelete()`](/tr/reference/api/queries#findoneanddelete) metotlarında kullanılır.

Filtre nesnesi ya da `(doc) => boolean` fonksiyonu verebilirsiniz.

| Operatör | Tür | Açıklama |
| :--- | :--- | :--- |
| `$eq` | `any` | Belirtilen değere eşit kayıtları seçer. |
| `$ne` | `any` | Belirtilen değere eşit olmayan kayıtları seçer. |
| `$gt` | `number` | Büyük (`>`) karşılaştırması. |
| `$gte` | `number` | Büyük eşit (`>=`) karşılaştırması. |
| `$lt` | `number` | Küçük (`<`) karşılaştırması. |
| `$lte` | `number` | Küçük eşit (`<=`) karşılaştırması. |
| `$in` | `any[]` | Değer verilen dizide bulunuyorsa eşleşir. |
| `$nin` | `any[]` | Değer verilen dizide bulunmuyorsa eşleşir. |
| `$includes` | `any` | Dizi veya metin alanı belirtilen ögeyi içeriyorsa eşleşir. |
| `$regex` | `RegExp \| string` | Metin alanını düzenli ifadeye göre sınar. |
| `$exists` | `boolean` | Alanın tanımlı (`true`) veya tanımsız (`false`) olduğunu kontrol eder. |

```js
const matches = db.find('players', {
  score: { $gte: 100, $lt: 1000 },
  roles: { $includes: 'mod' },
  name: { $regex: /^K/i },
});
```

---

## `FindOptions` {#findoptions}
[`find()`](/tr/reference/api/queries#find) metodunun isteğe bağlı 3. parametresi.

| Özellik | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `sort` | `Record<string, 1 \| -1 \| 'asc' \| 'desc'> \| ((a, b) => number)` | — | Artan (`1`/`'asc'`), azalan (`-1`/`'desc'`) alan sıralaması veya özel karşılaştırma fonksiyonu. |
| `skip` | `number` | `0` | Baştan atlanacak eşleşen kayıt sayısı (sayfalama). |
| `limit` | `number` | — | Döndürülecek en fazla kayıt sayısı. |

```js
const page2 = db.find('players', { active: true }, {
  sort: { score: -1 },
  skip: 10,
  limit: 10,
});
```

---

## `MongoOptions` {#mongooptions}
| Özellik | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `url` | `string` | *(zorunlu)* | MongoDB bağlantı adresi. |
| `schema` | `string \| null` | `'mzrdb'` | Mongoose model ve koleksiyon adı. |
| `separator` / `seperator` | `string` | `'.'` | İç içe anahtar ayırıcı karakteri. |
| `connectionOptions` | `Record<string, any>` | `{}` | `mongoose.connect()` çağrısına iletilen ek ayarlar. |

---

## `MySQLOptions` ve `FirebaseOptions` {#mysqloptions-ve-firebaseoptions}
| Seçenek | Tür | Adaptör | Açıklama |
| :--- | :--- | :--- | :--- |
| `url` / `host` / `port` / `user` / `password` / `database` | `string \| number` | `mysqldb` | Standart `mysql2/promise` bağlantı havuzu ayarları. |
| `table` / `tableName` | `string` | `mysqldb` | Anahtar-değer tablo adı (varsayılan `'mzrdb_kv'`). |
| `pool` / `client` / `waitForConnections` / `connectionLimit` | `any` | `mysqldb` | Mevcut havuz veya `mysql2` havuz parametreleri. |
| `databaseURL` / `url` | `string` | `firebasedb` | Firebase Realtime Database adresi. |
| `path` / `ref` / `basePath` | `string` | `firebasedb` | Kök RTDB düğüm yolu (varsayılan `'mzrdb'`). |
| `serviceAccount` / `credential` / `app` / `database` | `object` | `firebasedb` | `firebase-admin` kimlik bilgileri veya mevcut app/database örneği. |

---

## `WebPanelOptions` {#webpaneloptions}
| Özellik | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `port` / `host` | `number \| string` | `2229` / `'127.0.0.1'` | `db.setWebPanel()` için dinleme portu ve host adresi. |
| `title` | `string` | `'mzrdb Studio'` | Üst başlık ve tarayıcı sekmesi başlığı. |
| `password` / `token` | `string \| null` | `null` | Giriş ekranını (`HttpOnly` HMAC çerez) ve `Bearer` doğrulamasını açar. |
| `readonly` | `boolean` | `false` | Tüm yazma, içe aktarma ve silme işlemlerini engeller. |
| `pollingInterval` | `number` | `1500` | Canlı olay akışını yenileme aralığı (ms). |
| `actions` | `{ import?: boolean; export?: boolean; deleteAll?: boolean }` | hepsi `true` | Export, Import ve Delete All düğme/endpoint izinleri. |
| `theme` | `{ primary?, background?, surface?, muted?, text? }` | — | Panel arayüzü için özel CSS renk geçersiz kılmaları. |

---

## `PingMetrics` ve `KeyDataPair` {#pingmetrics-ve-keydatapair}
```ts
interface PingMetrics {
  read: string;    // örn. '0ms'
  write: string;   // örn. '1ms'
  average: string; // örn. '0.5ms'
}

interface KeyDataPair<T = DataValue> {
  key: string;
  data: T;
}
```