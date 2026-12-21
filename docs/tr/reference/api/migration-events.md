# Veri Taşıma, Olaylar ve Eklentiler
MultiFile tabloları, yedekleme, veri taşıma, gerçek zamanlı olaylar, uzak bağlantı yardımcıları ve özel adaptör eklentileri.

## MultiFile Tabloları ve Veri Taşıma

### `tables()` <Badge type="info" text="multifile-jsondb" /> {#tables}
```ts
tables(): string[]
```

`multifile-jsondb` adaptörünün yönettiği tüm tablo dosya adlarını listeler. Diğer adaptörlerde çağrıldığında hata fırlatır.

```js
db.set('users.101.name', 'Kaan');
db.set('economy.101.coins', 500);
console.log(db.tables()); // ['mzrdb', 'users', 'economy']
```

### `migrate(sourcePath?)` <Badge type="info" text="multifile-jsondb" /> {#migrate}
```ts
migrate(sourcePath?: string): true
```

Tek parça bir JSON dosyasını atomik tablo dosyalarına (`.json`) böler, Türkçe/Latin dışı tablo adlarını güvenli ASCII dosya adlarına dönüştürür (`günlük` -> `gunluk.json`) ve özgün dosyanın yedeğini alır.

| Parametre | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `sourcePath` | `string` | `<folder>/<file>.json` | Bölünecek eski JSON dosyasının yolu. |

```js
const db = createDatabase({ adapter: 'multifile-jsondb', folder: './mzrdb', readable: true });
db.migrate('./old/mzrdb.json');
```

### `backup(fileName)` {#backup}
```ts
backup(fileName: string): true | string
```

Desteklenen yerel adaptörlerde veritabanının anlık yedeğini kaydeder.

```js
db.backup('gunluk-yedek');
```

### `loadBackup(filePath)` {#loadbackup}
```ts
loadBackup(filePath: string): true
```

Daha önce oluşturulan yedek dosyasından verileri geri yükler.

```js
db.loadBackup('./mzrdb/gunluk-yedek.json');
```

### `export(fileName)` <Badge type="info" text="Takma ad: exports" /> {#export}
```ts
export(fileName: string): true | Promise<true>
```

Tüm kayıtları ayrı bir JSON dosyasına dışa aktarır.

```js
db.export('./export-2026.json');
```

### `move(quickDB)` <Badge type="info" text="Asenkron" /> {#move}
```ts
move(quickDB: QuickDB): Promise<true>
```

Bir `quick.db` örneğindeki tüm kayıtları (hem eski `fetchAll()` hem de asenkron `all()` biçimleri) `mzrdb` içine taşır.

```js
const quickdb = require('quick.db');
await db.move(quickdb);
```

### `moveToMongo(source)` <Badge type="info" text="Asenkron · mongodb" /> {#movetomongo}
```ts
moveToMongo(source: string | Record<string, any>): Promise<true>
```

Yerel bir JSON dosyasından veya düz nesneden MongoDB koleksiyonuna veri aktarır.

```js
db.setAdapter('mongodb', { url: process.env.MONGO_URL });
await db.moveToMongo('./mzrdb/mzrdb.json');
```

---

## Olaylar

### `on / once / off` <Badge type="tip" text="EventEmitter" /> {#events}
```ts
on(event: 'set' | 'delete' | 'clear' | string, listener: (payload: any) => void): this
once(event: string, listener: (payload: any) => void): this
off(event: string, listener: (payload: any) => void): this
```

Veritabanındaki yazma, silme ve temizleme işlemlerini gerçek zamanlı dinlemenizi sağlar.

| Olay | Veri (`payload`) |
| :--- | :--- |
| `'set'` | `{ key, value, options, result }` |
| `'delete'` | `{ key, result }` |
| `'clear'` | `{ result }` |

```js
db.on('set', ({ key, value }) => {
  console.log(`[SET] ${key} =>`, value);
});

db.once('clear', () => console.log('Veritabanı temizlendi'));
```

---

## Uzak Bağlantı Yardımcıları (`mongodb`, `redisdb`, `postgresdb`)

### `uptime()` <Badge type="info" text="Asenkron" /> {#uptime}
```ts
uptime(): Promise<number>
```

Uzak veritabanı bağlantısının açık kalma süresini milisaniye cinsinden döndürür.

```js
const ms = await db.uptime();
```

### `connection()` <Badge type="info" text="Asenkron · Takma ad: connecetion" /> {#connection}
```ts
connection(): Promise<string | boolean>
```

MongoDB, Redis veya PostgreSQL bağlantısının durumunu kontrol eder.

```js
const state = await db.connection();
```

### `disconnect()` <Badge type="info" text="Asenkron" /> {#disconnect}
```ts
disconnect(): Promise<boolean>
```

Uzak veritabanı istemcisini veya bağlantı havuzunu güvenli şekilde kapatır.

```js
await db.disconnect();
```

### `deleteMongo()` {#deletemongo}
```ts
deleteMongo(): true
```

Aktif MongoDB adaptörünü kapatır ve örneği tekrar yerel `jsondb` adaptörüne döndürür.

```js
db.deleteMongo();
```

---

## Özel Adaptör Eklentileri

### `BaseAdapter` {#baseadapter}
Senkron ve özel adaptörler için temel sınıftır. `get`, `set`, `delete`, `getAllData` ve `deleteAll` metotlarını yazdığınızda `add`, `subtract`, `push`, `find*`, `ensure`, `transaction`, `TTL` ve `ping` özellikleri otomatik olarak çalışır.

### `registerAdapter(name, AdapterClass)` <Badge type="info" text="Statik ve Üst Düzey" /> {#registeradapter}
```ts
MZRdb.registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean
```

Özel bir adaptörü global olarak kaydeder; ardından tüm `MZRdb` örnekleri bu adaptörü adıyla seçebilir.

```js
const { BaseAdapter, registerAdapter, createDatabase } = require('mzrdb');

class CustomMapAdapter extends BaseAdapter {
  constructor(options) { super(options); this.store = new Map(); }
  set(key, val) { this.store.set(key, val); return val; }
  get(key) { return this.store.get(key); }
  delete(key) { return this.store.delete(key); }
  getAllData() { return Object.fromEntries(this.store.entries()); }
  deleteAll() { this.store.clear(); return true; }
}

registerAdapter('custom-map', CustomMapAdapter);
const db = createDatabase({ adapter: 'custom-map' });
```