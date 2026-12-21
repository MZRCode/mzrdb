# Anahtar-Değer, Toplu İşlem ve TTL
Temel okuma-yazma metotları, toplu işlem yardımcıları ve süreli veri (TTL) yönetimi.

## `set(key, value, options?)` <Badge type="info" text="Olay: set" /> <Badge type="info" text="Asenkron: setAsync" /> {#set}
```ts
set<T>(key: string, value: T, options?: SetOptions): T | Promise<T>
```

Belirtilen anahtara (noktalı yol destekli) veri yazar. `0`, `false` ve `""` değerlerini olduğu gibi korur; `__proto__`, `constructor`, `prototype` ve `../` içeren güvensiz anahtarları `TypeError` ile reddeder. `{ ttl: number | Date, keepTtl?: boolean }` kabul eder ve bellek içi önbelleklerde dışarıdan referans mutasyonunu önlemek için deep-clone uygular.

| Parametre | Tür | Varsayılan | Açıklama |
| :--- | :--- | :--- | :--- |
| `key` | `string` | — | Nokta ayırıcılı anahtar yolu (örn. `'users.101.name'`). |
| `value` | `T` | — | Kaydedilecek veri (`object`, `array`, `string`, `number`, `boolean`, `null`). |
| `options` | [`SetOptions`](/tr/reference/api/options#setoptions) | — | İsteğe bağlı `{ ttl, keepTtl }` süre ayarları. |

```js
db.set('users.101', { name: 'Kaan', coins: 0, banned: false });
db.set('cooldown.101', true, { ttl: 60_000 });
```

---

## `get(key)` <Badge type="info" text="Takma ad: fetch" /> <Badge type="info" text="Asenkron: getAsync" /> {#get}
```ts
get<T>(key: string): T | undefined | Promise<T | undefined>
```

Anahtardaki değeri döndürür; kayıt yoksa veya TTL süresi dolmuşsa (`'expire'` olayı yayınlayarak) `undefined` döner. Bellek içi adaptörlerde kopyalanmış (deep-cloned) değer döndürür.

```js
const coins = db.get('users.101.coins') ?? 0;
const name = db.fetch('users.101.name');
```

---

## `has(key)` <Badge type="info" text="Takma ad: check" /> {#has}
```ts
has(key: string): boolean | Promise<boolean>
```

Anahtar mevcutsa ve süresi dolmadıysa `true` döndürür (`0`, `false`, `""` veya `null` değerleri dâhil).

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

Kaydedilen değerin türünü (`'array'`, `'null'`, `'object'`, `'string'`, `'number'`, `'boolean'`) ya da anahtar yoksa `null` döndürür.

```js
db.set('inventory', ['sword', 'shield']);
console.log(db.type('inventory')); // 'array'
```

---

## `delete(key)` <Badge type="info" text="Takma ad: del" /> <Badge type="info" text="Olay: delete" /> {#delete}
```ts
delete(key: string): boolean | Promise<boolean>
```

Anahtarı ve varsa bağlı TTL kaydını siler. Kayıt bulunup silindiyse `true`, yoksa `false` döner.

```js
db.delete('cooldown.101');
db.del('users.101.tempFlag');
```

---

## `ensure(key, defaultValue)` {#ensure}
```ts
ensure<T>(key: string, defaultValue: T): T | Promise<T>
```

Anahtar tanımlıysa mevcut değerini döndürür; yoksa `defaultValue` değerini kaydedip döndürür.

```js
const profile = db.ensure('users.101', { coins: 100, xp: 0 });
```

---

## `update(key, updater, options?)` {#update}
```ts
update<T>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): T | Promise<T>
```

Mevcut değeri okuyup `updater` fonksiyonundan dönen yeni değerle günceller. Fonksiyon `undefined` döndürürse anahtar otomatik silinir.

| Parametre | Tür | Açıklama |
| :--- | :--- | :--- |
| `key` | `string` | Güncellenecek anahtar yolu. |
| `updater` | `(current: T \| undefined) => T` | Yeni değeri hesaplayan fonksiyon. |
| `options` | [`SetOptions`](/tr/reference/api/options#setoptions) | İsteğe bağlı `{ ttl, keepTtl }` ayarları. |

```js
db.update('users.101.coins', (n = 0) => n + 50, { keepTtl: true });
```

---

## `setMany(entries, options?)` <Badge type="tip" text="Hızlı Toplu Yazma" /> {#setmany}
```ts
setMany(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Record<string, any>
```

Birden fazla anahtarı tek bir disk yazımı veya tek SQLite transaction içinde kaydeder. Yerel adaptörlerde tek tek `db.set()` döngüsünden çok daha hızlıdır.

| Parametre | Tür | Açıklama |
| :--- | :--- | :--- |
| `entries` | `Record<string, any> \| Array<[string, any]>` | Anahtar-değer nesnesi veya `[key, value]` dizisi. |
| `options` | [`SetOptions`](/tr/reference/api/options#setoptions) | Tüm kayıtlara uygulanacak isteğe bağlı TTL. |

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

Verilen anahtar listesini okuyup anahtar adlarına göre eşlenmiş bir nesne döndürür.

```js
const res = db.getMany(['config.prefix', 'users.101.coins']);
// { 'config.prefix': '?', 'users.101.coins': 150 }
```

---

## `deleteMany(keys)` <Badge type="info" text="Olay: delete" /> {#deletemany}
```ts
deleteMany(keys: string[]): number | Promise<number>
```

Listede yer alan tüm anahtarları siler ve silinen kayıt sayısını döndürür.

```js
const removed = db.deleteMany(['temp.a', 'temp.b']);
```

---

## `ttl(key)` {#ttl}
```ts
ttl(key: string): number | null | Promise<number | null>
```

Anahtarın kalan ömrünü milisaniye cinsinden döndürür; süre atanmadıysa `null` döner.

```js
const msRemaining = db.ttl('cooldown.101');
```

---

## `persist(key)` {#persist}
```ts
persist(key: string): boolean | Promise<boolean>
```

Anahtardaki TTL süresini kaldırıp veriyi kalıcı yapar.

```js
db.persist('cooldown.101');
```

---

## `pruneExpired()` {#pruneexpired}
```ts
pruneExpired(): number | Promise<number>
```

Süresi dolmuş tüm TTL kayıtlarını hemen temizler, her biri için `'expire'` olayı yayınlar ve silinen kayıt sayısını döndürür.

> **Asenkron İkizler (`*Async`):** Bu sayfadaki her metodun her zaman `Promise` döndüren `*Async` sürümü de mevcuttur (`setAsync`, `getAsync`, `fetchAsync`, `hasAsync`, `checkAsync`, `typeAsync`, `deleteAsync`, `delAsync`, `ensureAsync`, `updateAsync`, `setManyAsync`, `getManyAsync`, `deleteManyAsync`, `ttlAsync`, `persistAsync`, `pruneExpiredAsync`).

```js
const cleaned = db.pruneExpired();
```