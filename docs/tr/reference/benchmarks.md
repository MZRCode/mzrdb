# Benchmark Sonuçları
**Node.js v26.13.0** (`linux x64`) üzerinde `node benchmarks/run.js` ile ölçüldü:

## Tüm Adaptör Ölçümleri (11 Adaptörün Tamamı)
> `redisdb`, `postgresdb`, `mysqldb` ve `mongodb` değerleri `127.0.0.1` (`localhost` TCP gecikmesi) adresindeki yerel Docker konteynerlerinde; `firebasedb` ise yerel Firebase RTDB Emülatörü (`127.0.0.1`) üzerinde ölçüldü. Gerçek uzak sunucu performansı donanım ve ağ RTT değerine bağlıdır.

| Adaptör | Toplu Yazma (5.000) | Cold Read | Hot Read (50x ort.) | Artımlı Yazma (300) | `setMany` (300) | Depolama / Boyut |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`jsondb`** | 7.61 ms | 7.77 ms | 2.825 ms | 93.83 ms | 1.12 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: true`)** | 1.32 ms | **2.84 ms** | **0.008 ms** | 23.50 ms | 1.65 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: false`)** | **0.88 ms** | 3.41 ms | **0.009 ms** | **1.89 ms** | 0.98 ms | 424.54 Kb |
| **`sqlitedb` (`node:sqlite`, WAL)** | 4.78 ms | 3.07 ms | 2.826 ms | 91.40 ms | **0.80 ms** | 498.73 Kb |
| **`memorydb`** | 0.09 ms | — | 0.000 ms | 0.46 ms | 0.51 ms | 424.54 Kb |
| **`bsondb`** (`bson`) | 9.47 ms | 6.91 ms | **0.000 ms** | 53.41 ms | 1.67 ms | 486.13 Kb |
| **`yamldb`** (`yaml`) | 355.15 ms | 206.68 ms | 180.291 ms | 4188.14 ms | 22.65 ms | 527.07 Kb |
| **`redisdb`** (`ioredis`, Docker localhost) | 1.32 ms | 5.20 ms | 3.110 ms | 93.44 ms | 80.51 ms | Remote (redis) |
| **`postgresdb`** (`pg`, Docker localhost) | 15.50 ms | 18.29 ms | 6.601 ms | 1939.35 ms | 1815.28 ms | Remote (postgres) |
| **`mysqldb`** (`mysql2`, Docker localhost) | 385.76 ms | 24.00 ms | 6.723 ms | 5907.24 ms | 5535.50 ms | Remote (mysql) |
| **`mongodb`** (`mongoose`, Docker localhost) | 85.50 ms | 9.95 ms | 4.274 ms | 374.28 ms | 329.92 ms | Remote (MongoDB) |
| **`firebasedb`** (`firebase-admin`, RTDB Emülatör) | 231.27 ms | 84.94 ms | 40.416 ms | 1630.05 ms | 1234.51 ms | Remote (firebase) |

## Uzak Adaptörler (`redisdb`, `postgresdb`, `mysqldb`, `mongodb`, `firebasedb`)
Kendi Redis, PostgreSQL, MySQL, MongoDB veya Firebase Realtime Database sunucularınıza karşı ölçmek için:

```bash
node benchmarks/run.js \
  --redis-url redis://127.0.0.1:6379 \
  --postgres-url postgres://user:pass@127.0.0.1:5432/db \
  --mysql-url mysql://user:pass@127.0.0.1:3306/db \
  --mongo-url mongodb://127.0.0.1:27017/mzrdb \
  --firebase-url https://your-project-default-rtdb.firebaseio.com \
  --firebase-service-account ./serviceAccount.json
```

> Not: `redisdb`, `postgresdb` ve `mongodb` adaptörlerinde `AsyncBaseAdapter`, `setMany` çağrısını her anahtar için TCP üzerinden sırayla `await` ederek çalıştırır. Bu yüzden tek düğümlü işlemlerde yerel `sqlitedb` ve `multifile-jsondb` öne çıkar. Uzak adaptörler ise dağıtık ve çok sunuculu ölçekleme içindir.