# Sorgular ve Taramalar
MongoDB tarzı dizi filtreleme, eşleşenleri güncelleme/silme ve anahtar tarama yardımcıları. Tüm metotların `*Async` karşılıkları (`findAsync`, `findOneAsync`, `allAsync`, `deleteAllAsync`, `startsWithAsync` vb.) mevcuttur ve güncelleme/silme yapan `find*` yardımcıları `'set'` olayı yayınlar.

## `find(key, query, options?)` <Badge type="tip" text="MongoDB Tarzı" /> {#find}
```ts
find<T>(key: string, query: FindQuery<T>, options?: FindOptions<T>): T[]
```

`key` altında tutulan nesne dizisini sorgu operatörleri veya callback fonksiyonuyla filtreler; isteğe bağlı sıralama ve sayfalama uygular.

| Parametre | Tür | Açıklama |
| :--- | :--- | :--- |
| `key` | `string` | Nesnelerin bulunduğu dizi anahtarı. |
| `query` | [`FindQuery<T>`](/tr/reference/api/options#findquery-ve-queryoperators) | Operatör filtresi veya `(doc) => boolean` fonksiyonu. |
| `options` | [`FindOptions<T>`](/tr/reference/api/options#findoptions) | İsteğe bağlı `{ sort, skip, limit }` ayarları. |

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

Eşleşen ilk dizi elemanını döndürür; bulunamazsa `null` döner.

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

Sorguyla eşleşen tüm dizi elemanlarını günceller ve her kayıt için `{ old, new }` çiftlerini döndürür.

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

Eşleşen ilk elemanı günceller ve `{ old, new }` sonucunu döndürür.

```js
db.findOneAndUpdate('players', { id: '101' }, { verified: true });
```

---

## `findAndDelete(key, query)` {#findanddelete}
```ts
findAndDelete<T>(key: string, query: FindQuery<T>): T[]
```

Sorguyla eşleşen tüm elemanları diziden siler ve silinen kayıtları döndürür.

```js
const banned = db.findAndDelete('players', { warnings: { $gte: 3 } });
```

---

## `findOneAndDelete(key, query)` {#findoneanddelete}
```ts
findOneAndDelete<T>(key: string, query: FindQuery<T>): T
```

Eşleşen ilk elemanı diziden siler ve döndürür.

```js
const removed = db.findOneAndDelete('players', { id: '101' });
```

---

## `all(modeOrKey?)` <Badge type="info" text="Takma adlar: getAll, fetchAll" /> {#all}
```ts
all(modeOrKey?: 'all' | 'object' | 'keys' | 'values' | string): any
```

Süresi dolmamış tüm kayıtları seçilen biçimde döndürür veya `'users'` / `'users.admins'` gibi bir anahtar verildiğinde doğrudan o anahtarın alt ağacını/tablosunu getirir. `multifile-jsondb` adaptöründe tüm tablo dosyalarını otomatik birleştirir.

| `modeOrKey` | Dönüş Biçimi |
| :--- | :--- |
| `'all'` *(varsayılan)* | Düz nesne `{ key: value }` |
| `'object'` | `[anahtar, değer]` ikililerinden oluşan dizi |
| `'keys'` | Anahtar adları dizisi `string[]` |
| `'values'` | Değerler dizisi `DataValue[]` |
| `'<anahtar>'` *(örn. `'users'`)* | İlgili anahtarın değeri veya alt ağacı (yoksa `undefined`) |

```js
const allKeys = db.all('keys');
const users = db.all('users');
const snapshot = db.all();
```

---

## `deleteAll()` <Badge type="info" text="Takma ad: clear" /> <Badge type="info" text="Olay: clear" /> {#deleteall}
```ts
deleteAll(): true | Promise<true>
```

Dosyaları silmeden veritabanındaki tüm kayıtları ve TTL zamanlayıcılarını temizler.

```js
db.clear();
```

---

## `startsWith(prefix)` {#startswith}
```ts
startsWith<T>(prefix: string): Array<KeyDataPair<T>>
```

Anahtarı `prefix` ile başlayan tüm kayıtları [`KeyDataPair`](/tr/reference/api/options#pingmetrics-ve-keydatapair) dizisi olarak döndürür.

```js
const users = db.startsWith('users.');
```

---

## `endsWith(suffix)` {#endswith}
```ts
endsWith<T>(suffix: string): Array<KeyDataPair<T>>
```

Anahtarı `suffix` ile biten tüm kayıtları döndürür.

```js
const logs = db.endsWith('_log');
```

---

## `includes(substring)` {#includes}
```ts
includes<T>(substring: string): Array<KeyDataPair<T>>
```

Anahtarında `substring` geçen tüm kayıtları döndürür.

```js
const matches = db.includes('premium');
```

---

## `length(type?)` {#length}
```ts
length(type?: 'all' | 'char' | 'object' | 'word'): number
```

Kayıt (`'all'`, varsayılan), nesne (`'object'`), karakter (`'char'`) veya kelime (`'word'`) sayısını döndürür.

```js
console.log(db.length('all'));
```