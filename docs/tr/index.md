---
layout: home

hero:
  name: mzrdb
  text: Yerel ve Bulut Node.js Veritabanları İçin Tek Arayüz
  tagline: Sıfır bağımlılıklı JSON veya tablo bazlı MultiFile JSON ile başlayın. Kodunuzu baştan yazmadan SQLite, Redis, PostgreSQL, MySQL, Firebase ya da MongoDB'ye geçebilirsiniz.
  image:
    src: /logo.svg
    alt: mzrdb
  actions:
    - theme: brand
      text: Hemen Başla
      link: /tr/guide/getting-started
    - theme: alt
      text: Adaptörleri Karşılaştır
      link: /tr/guide/adapters
    - theme: alt
      text: Benchmark Sonuçları
      link: /tr/reference/benchmarks

features:
  - title: Tablo Bazlı MultiFile JSON
    details: Tek büyük JSON dosyasını atomik tablo dosyalarına (users.json, config.json) böler, Türkçe ve Latin dışı dosya adlarını da otomatik normalize eder.
  - title: Yerleşik SQLite, Redis, SQL ve Firebase
    details: Node 22.5+ üzerinde C++ derlemesi gerektirmeden yerleşik node:sqlite WAL moduyla çalışır. Ayrıca redisdb, postgresdb, mysqldb, firebasedb ve memorydb adaptörlerini de içerir.
  - title: TTL, Şifreleme, Scoped Path ve Transaction
    details: 'Süreli anahtarlar ({ ttl: ms | Date }, expire olayı), AES-256-GCM şifreleme, db.path() alt kapsamları, atomik transaction(fn) geri alma ve MongoDB tarzı sorgular içerir.'
  - title: Gömülü Web Panel, Studio UI, CLI ve MCP
    details: db.setWebPanel() ile uygulama içinden panel açın, npx mzrdb studio (canlı olaylar, import/export, şifreli giriş) kullanın veya npx mzrdb mcp ile yapay zekâ ajanlarına bağlayın.
---

## Saniyeler İçinde Kurulum

```bash
npm install mzrdb
```

```js
const { createDatabase } = require('mzrdb');

const db = createDatabase({
  adapter: 'multifile-jsondb',
  folder: './mzrdb',
  readable: true,
});

db.set('users.123.name', 'Kaan');
db.add('users.123.coins', 100);
db.set('cooldown.123', true, { ttl: 60_000 });
```

## Ölçülen Performans (Node.js v26.13.0)

| Adaptör | Toplu Yazma (5.000) | Cold Read | Hot Read (ort.) | Artımlı Yazma (300) | `setMany` (300) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `jsondb` | 7.61 ms | 7.77 ms | 2.825 ms | 93.83 ms | 1.12 ms |
| `multifile-jsondb` (`autoFlush: true`) | 1.32 ms | **2.84 ms** | **0.008 ms** | 23.50 ms | 1.65 ms |
| `multifile-jsondb` (`autoFlush: false`) | **0.88 ms** | 3.41 ms | **0.009 ms** | **1.89 ms** | 0.98 ms |
| `sqlitedb` (`node:sqlite` WAL) | 4.78 ms | 3.07 ms | 2.826 ms | 91.40 ms | **0.80 ms** |
| `memorydb` | 0.09 ms | — | 0.000 ms | 0.46 ms | 0.51 ms |
| `bsondb` (`bson`) | 9.47 ms | 6.91 ms | **0.000 ms** | 53.41 ms | 1.67 ms |
| `yamldb` (`yaml`) | 355.15 ms | 206.68 ms | 180.291 ms | 4188.14 ms | 22.65 ms |
| `redisdb` (`ioredis`, Docker localhost) | 1.32 ms | 5.20 ms | 3.110 ms | 93.44 ms | 80.51 ms |
| `postgresdb` (`pg`, Docker localhost) | 15.50 ms | 18.29 ms | 6.601 ms | 1939.35 ms | 1815.28 ms |
| `mongodb` (`mongoose`, Docker localhost) | 85.50 ms | 9.95 ms | 4.274 ms | 374.28 ms | 329.92 ms |

> `redisdb`, `postgresdb` ve `mongodb` değerleri, `127.0.0.1` adresindeki yerel Docker konteynerlerinde ölçüldü. Ayrıntılar için [Benchmark Sonuçları](/tr/reference/benchmarks) ve [Adaptörler](/tr/guide/adapters) sayfalarına bakın.