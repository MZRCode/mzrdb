# Sorgular, TTL, Şifreleme ve Transaction

## Gelişmiş Dizi Sorgulama
```js
const topMods = db.find(
  'players',
  { age: { $gte: 18 }, roles: { $includes: 'mod' } },
  { sort: { score: -1 }, limit: 10 }
);

const filtered = db.find('players', (p) => p.name.startsWith('A'));
```

Desteklenen operatörler: `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$includes`, `$regex`, `$exists`.

## Süreli Veri (TTL)
```js
db.set('cooldown.user_1', true, { ttl: 60_000 }); // 60 saniye sonra silinir
db.ttl('cooldown.user_1');     // Kalan süre (ms)
db.persist('cooldown.user_1'); // Süreyi kaldırır
```

## AES-256-GCM Şifreleme
```js
const db = createDatabase({
  adapter: 'sqlitedb',
  folder: './secure',
  encryptionKey: process.env.MZRDB_SECRET,
});
```

## Atomik Transaction (`db.transaction`)
Hata durumunda yapılan tüm değişiklikleri otomatik geri alır (`sqlitedb` ve `postgresdb`'de yerel SQL transaction, dosya ve bellek adaptörlerinde snapshot rollback kullanır):

```js
db.transaction((tx) => {
  tx.subtract('economy.ali', 100);
  tx.add('economy.veli', 100);
});
```