# Sayılar ve Diziler
Sayısal sayaç işlemleri ve dizi yönetimi yardımcıları. Veri değiştiren tüm metotlar `'set'` (veya `subtract` sonucu `<= 0` olduğunda `'delete'`) olayı yayınlar ve `*Async` ikizlerini (`addAsync`, `subtractAsync`, `pushAsync`, `unpushAsync` vb.) destekler.

## `add(key, value)` {#add}
```ts
add(key: string, value: number): number | Promise<number>
```

Sayısal anahtara `value` ekler (anahtar yoksa `0` ile başlatır) ve güncel toplamı döndürür. Boolean veya `NaN` verilirse `TypeError` fırlatır.

```js
const total = db.add('economy.101.coins', 250);
```

---

## `subtract(key, value)` <Badge type="info" text="Takma ad: sub" /> {#subtract}
```ts
subtract(key: string, value: number): number | Promise<number>
```

Sayısal anahtardan `value` düşer ve güncel değeri döndürür. Sonuç `<= 0` olduğunda anahtarı siler, `0` döndürür ve `'delete'` olayı yayınlar.

```js
db.subtract('economy.101.coins', 50);
db.sub('economy.101.coins', 10);
```

---

## `push(key, item)` {#push}
```ts
push<T>(key: string, item: T): T[] | Promise<T[]>
```

Bir dizi anahtarının sonuna `item` ekler (dizi yoksa oluşturur) ve güncel diziyi döndürür.

```js
db.push('users.101.inventory', { id: 'sword', power: 15 });
```

---

## `unpush(key, item)` {#unpush}
```ts
unpush<T>(key: string, item: T): T[] | Promise<T[]>
```

Belirtilen elemanı diziden çıkarır. Hem senkron hem asenkron adaptörlerde yapısal derin eşitlik (`deepEqual`) kullandığı için nesne referansı farklı olsa bile eşdeğer nesneleri siler.

```js
db.unpush('users.101.roles', 'trial');
db.unpush('users.101.inventory', { id: 'sword', power: 15 });
```

---

## `setByPriority(key, value, index)` {#setbypriority}
```ts
setByPriority<T>(key: string, value: T, index: number): T[] | false
```

Dizi içindeki belirtilen sıradaki elemanı günceller veya ekler.

```js
db.setByPriority('queue', 'vip-job', 0);
```

---

## `delByPriority(key, index)` {#delbypriority}
```ts
delByPriority<T>(key: string, index: number): T[] | false
```

Dizi içindeki belirtilen sıradaki elemanı siler ve güncel diziyi döndürür.

```js
db.delByPriority('queue', 0);
```