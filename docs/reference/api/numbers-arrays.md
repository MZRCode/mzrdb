# Numbers & Arrays
Numeric counter operations and array list helpers. All mutating methods emit `'set'` (or `'delete'` when `subtract` reaches `<= 0`) and provide `*Async` variants (`addAsync`, `subtractAsync`, `pushAsync`, `unpushAsync`, etc.).

## `add(key, value)` {#add}
```ts
add(key: string, value: number): number | Promise<number>
```

Adds `value` to a numeric key (initializing from `0` if missing) and returns the updated sum. Throws `TypeError` on `NaN` or boolean values.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Numeric key path. |
| `value` | `number` | Number to add (integer or decimal). |

```js
const total = db.add('economy.101.coins', 250);
```

---

## `subtract(key, value)` <Badge type="info" text="Alias: sub" /> {#subtract}
```ts
subtract(key: string, value: number): number | Promise<number>
```

Subtracts `value` from a numeric key and returns the updated number. When the result is `<= 0`, the key is deleted, `0` is returned, and `'delete'` is emitted.

```js
db.subtract('economy.101.coins', 50);
db.sub('economy.101.coins', 10);
```

---

## `push(key, item)` {#push}
```ts
push<T>(key: string, item: T): T[] | Promise<T[]>
```

Appends `item` to an array key (creates the array if it does not exist) and returns the updated array.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Array key path. |
| `item` | `T` | Value or object to append. |

```js
db.push('users.101.inventory', { id: 'sword', power: 15 });
```

---

## `unpush(key, item)` {#unpush}
```ts
unpush<T>(key: string, item: T): T[] | Promise<T[]>
```

Removes matching elements from an array key using structural deep equality across both sync and async adapters (works on objects as well as primitives).

```js
db.unpush('users.101.roles', 'trial');
db.unpush('users.101.inventory', { id: 'sword', power: 15 });
```

---

## `setByPriority(key, value, index)` {#setbypriority}
```ts
setByPriority<T>(key: string, value: T, index: number): T[] | false
```

Replaces or inserts an item at `index` inside an array key. Returns the updated array or `false`.

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `key` | `string` | Target array key path. |
| `value` | `T` | Item value to place. |
| `index` | `number` | Target index position. |

```js
db.setByPriority('queue', 'vip-job', 0);
```

---

## `delByPriority(key, index)` {#delbypriority}
```ts
delByPriority<T>(key: string, index: number): T[] | false
```

Removes the item at `index` from an array key and returns the updated array.

```js
db.delByPriority('queue', 0);
```