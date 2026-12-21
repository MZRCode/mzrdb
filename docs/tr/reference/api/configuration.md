# MZRdb, Özellikler ve Yaşam Döngüsü
`MZRdb` kurucuları, salt okunur özellikler, çalışma zamanı yapılandırma metotları ve transaction yönetimi.

## `createDatabase(options?)` <Badge type="tip" text="Önerilen" /> {#createdatabase}
```ts
createDatabase(options?: MZRdbOptions): MZRdb
```

Kendi adaptörü, klasörü, dili, şifrelemesi ve olay yayıcısına sahip izole bir `MZRdb` örneği oluşturur.

| Parametre | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `options` | [`MZRdbOptions`](/tr/reference/api/options#mzrdboptions) | `{}` | Adaptör, klasör, biçimlendirme, flush, şifreleme ve uzak bağlantı ayarları. |

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
});
```

---

## `new MZRdb(options?)` {#new-mzrdb}
```ts
new MZRdb(options?: MZRdbOptions): MZRdb
```

Node.js `EventEmitter` sınıfını genişleten ana veritabanı sınıfıdır. `createDatabase(options)` ile aynı işi yapar.

```ts
import { MZRdb } from 'mzrdb';

const db = new MZRdb({
  adapter: 'sqlitedb',
  folder: './mzrdb',
  file: 'store',
});
```

---

## Özellikler

### `.version` <Badge type="info" text="readonly string" /> {#version}
Kurulu `mzrdb` paketinin sürüm numarasını döndürür.

```js
console.log(db.version); // '1.9.0'
```

### `.size` <Badge type="info" text="readonly string" /> {#size}
Yerel adaptörlerde disk boyutunu (örn. `'424.54 Kb'`), `multifile-jsondb`'de tüm tablo dosyalarının toplamını, uzak adaptörlerde ise `'Remote (redis)'` gibi altyapı bilgisini döndürür.

```js
console.log(db.size);
```

### `.ping` <Badge type="info" text="readonly PingMetrics" /> {#ping}
Aktif adaptörün okuma, yazma ve ortalama yanıt süresini [`PingMetrics`](/tr/reference/api/options#pingmetrics-ve-keydatapair) olarak döndürür.

```js
console.log(db.ping); // { read: '0ms', write: '1ms', average: '0.5ms' }
```

---

## Çalışma Zamanı Yapılandırması

### `setAdapter(adapter, options?)` {#setadapter}
```ts
setAdapter(adapter: AdapterName | CustomClass, options?: Record<string, any>): true
```

Depolama adaptörünü değiştirir ve önceki adaptörü temiz şekilde kapatır.

| Parametre | Tür | Açıklama |
| :--- | :--- | :--- |
| `adapter` | `AdapterName \| CustomClass` | Yerleşik adaptör adı, kayıtlı özel ad veya [`BaseAdapter`](/tr/reference/api/migration-events#baseadapter) sınıfı. |
| `options` | `Record<string, any>` | Adaptöre özel isteğe bağlı ayarlar (`url`, `schema`, `autoFlush`, `writeDelay`, `encryptionKey` vb.). |

```js
const db = require('mzrdb');
db.setAdapter('multifile-jsondb', { autoFlush: false });
```

### `setFolder(folderName)` {#setfolder}
```ts
setFolder(folderName: string): true
```

Yerel dosya tabanlı adaptörlerin kullanacağı klasörü belirler (yoksa otomatik oluşturur).

```js
db.setFolder('./mzrdb');
```

### `setFile(fileName)` {#setfile}
```ts
setFile(fileName: string): true
```

Uzantısız ana dosya adını veya kök tablo adını ayarlar. Bellek içi `sqlitedb` için `':memory:'` verebilirsiniz.

```js
db.setFile('economy');
```

### `setSeparator(separator)` <Badge type="info" text="Takma ad: setSeperator" /> {#setseparator}
```ts
setSeparator(separator: string): true
```

İç içe anahtar yollarındaki ayırıcı karakteri belirler (varsayılan `'.'`). Boş metin verilirse `TypeError` fırlatır.

```js
db.setSeparator('/');
db.set('users/101/coins', 250);
```

### `setReadable(readable)` {#setreadable}
```ts
setReadable(readable: boolean): boolean
```

JSON dosyalarının 2 boşluklu okunabilir girintiyle yazılıp yazılmayacağını ayarlar.

```js
db.setReadable(true);
```

### `setNoBlankData(noBlankData)` {#setnoblankdata}
```ts
setNoBlankData(noBlankData: boolean): boolean
```

`true` yapıldığında yazma sırasında boş string (`""`) ve `null` değerlerini temizler. `0` ve `false` değerlerini silmez.

```js
db.setNoBlankData(true);
```

### `setLanguage(language)` {#setlanguage}
```ts
setLanguage(language: 'en' | 'tr' | 'es' | 'de' | 'pt'): string
```

Doğrulama ve hata mesajlarının dilini değiştirir (`'en'`, `'tr'`, `'es'`, `'de'`, `'pt'`).

```js
db.setLanguage('tr');
```

### `setShowSupportLink(showSupportLink)` {#setshowsupportlink}
```ts
setShowSupportLink(showSupportLink: boolean): boolean
```

Hata mesajlarına eklenen Discord destek bağlantısını kapatır (`false`) veya açar (`true`).

```js
db.setShowSupportLink(false);
```

### `setEncryption(encryptionKey)` {#setencryption}
```ts
setEncryption(encryptionKey: string | null): boolean
```

Desteklenen yerel adaptörlerde AES-256-GCM şifreleme anahtarını ayarlar veya `null` ile kapatır.

```js
db.setEncryption(process.env.MZRDB_SECRET);
```

### `setAutoFlush(autoFlush)` {#setautoflush}
```ts
setAutoFlush(autoFlush: boolean): boolean
```

`multifile-jsondb` adaptöründe her değişiklikte anında diske yazma (`true`) ile gecikmeli RAM biriktirme (`false`) arasında geçiş yapar.

```js
db.setAutoFlush(false);
```

### `setCheckUpdates(bool)` {#setcheckupdates}
```ts
setCheckUpdates(bool: boolean): boolean
```

Başlangıçta bir kez yapılan npm güncelleme kontrolünü açar veya kapatır (varsayılan `false`).

```js
db.setCheckUpdates(false);
```

---

## Yaşam Döngüsü ve Transaction

### `transaction(fn)` <Badge type="tip" text="Atomik" /> {#transaction}
```ts
transaction<R>(fn: (tx: MZRdb) => R): R | Promise<R>
```

Blok içindeki tüm işlemleri atomik olarak çalıştırır. Hata fırlatılırsa tüm yazmalar geri alınır (`sqlitedb` ve `postgresdb` adaptörlerinde gerçek SQL `BEGIN/COMMIT/ROLLBACK`, dosya ve bellek adaptörlerinde snapshot rollback).

| Parametre | Tür | Açıklama |
| :--- | :--- | :--- |
| `fn` | `(tx: MZRdb) => R` | Transaction gövdesi. Hata fırlatıldığında tüm işlemler geri döner. |

```js
db.transaction((tx) => {
  if ((tx.get('economy.ali') ?? 0) < 100) throw new Error('Yetersiz bakiye');
  tx.subtract('economy.ali', 100);
  tx.add('economy.veli', 100);
});
```

### `flush()` {#flush}
```ts
flush(): boolean
```

RAM önbelleğinde bekleyen tüm değişiklikleri anında diske yazar. `multifile-jsondb` ile `autoFlush: false` kullanıyorsanız çıkıştan önce çağırın.

```js
db.flush();
```

### `close()` {#close}
```ts
close(): boolean
```

Bekleyen yazmaları diske kaydeder ve açık dosya/SQLite bağlantılarını güvenli şekilde kapatır.

```js
process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});
```

### `destroy()` <Badge type="warning" text="Kalıcı Silme" /> {#destroy}
```ts
destroy(): true
```

Veritabanı dosyalarını diskten kalıcı olarak siler ve bellek içi durumu sıfırlar. Dosyaları koruyup sadece kayıtları temizlemek için [`deleteAll()`](/tr/reference/api/queries#deleteall) kullanın.

```js
db.destroy();
```