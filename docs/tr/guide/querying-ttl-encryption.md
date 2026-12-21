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
Tüm yerel adaptörlerin yanı sıra `redisdb`, `postgresdb`, `mysqldb` ve `firebasedb` adaptörlerinde hem milisaniye hem `Date` nesnesi ile otomatik süre sonu tanımlayabilirsiniz. Süresi dolan anahtarlar `'expire'` olayı yayınlar:

```js
db.on('expire', ({ key }) => console.log('Süresi doldu:', key));

db.set('cooldown.user_1', true, { ttl: 60_000 }); // 60 saniye sonra silinir
db.set('promo.banner', 'sale', { ttl: new Date(Date.now() + 3600_000) });
db.ttl('cooldown.user_1');     // Kalan süre (ms)
db.persist('cooldown.user_1'); // Süreyi kaldırır
```

## AES-256-GCM Şifreleme
Yerel dosya adaptörleri (`jsondb`, `multifile-jsondb`, `sqlitedb`, `bsondb`, `yamldb`) ile `redisdb`, `postgresdb`, `mysqldb` ve `firebasedb` üzerinde verileri AES-256-GCM ile şifreleyebilirsiniz:

```js
const db = createDatabase({
  adapter: 'sqlitedb',
  folder: './secure',
  encryptionKey: process.env.MZRDB_SECRET,
});
```

## Atomik Transaction (`db.transaction`)
Hata durumunda yapılan tüm değişiklikleri otomatik geri alır (`sqlitedb`, `postgresdb` ve `mysqldb`'de gerçek SQL transaction, dosya ve bellek adaptörlerinde snapshot rollback kullanır):

```js
db.transaction((tx) => {
  tx.subtract('economy.ali', 100);
  tx.add('economy.veli', 100);
});
```