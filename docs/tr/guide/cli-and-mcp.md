# CLI, Studio Web UI ve MCP Sunucusu

## Terminal CLI
```bash
npx mzrdb info --adapter multifile-jsondb --folder ./mzrdb
npx mzrdb tables --folder ./mzrdb
npx mzrdb get users.123 --adapter multifile-jsondb
npx mzrdb set config.theme '"dark"' --adapter sqlitedb
npx mzrdb find players '{"score":{"$gte":100}}'
npx mzrdb migrate --source ./mzrdb/mzrdb.json --readable
```

## `mzrdb studio` (Yerel Web Arayüzü ve Gömülü Web Panel)
Tabloları ağaç görünümünde incelemek, anahtarları filtrelemek, canlı JSON renklendirmeli düzenleyiciyle veri eklemek/güncellemek, canlı olayları izlemek, JSON içe/dışa aktarmak ve sağ tık bağlam menüsüyle grupları yönetmek için yerel web arayüzünü başlatabilirsiniz:

```bash
npx mzrdb studio --adapter multifile-jsondb --folder ./mzrdb --port 4545
```

Aynı paneli çalışan Node.js uygulamanızın (ör. `memorydb` veya bot süreci) içinden doğrudan açmak için `db.setWebPanel()` kullanabilirsiniz:

```js
db.setWebPanel(true, 2229, {
  title: 'Bot Yönetim Paneli',
  password: process.env.PANEL_SECRET,
  actions: { import: true, export: true, deleteAll: false },
});
```

Ardından tarayıcınızda **`http://127.0.0.1:4545`** (veya ayarladığınız port) adresini açın.

| Bayrak | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `--adapter` | `multifile-jsondb` | Kullanılacak adaptör (`jsondb`, `multifile-jsondb`, `sqlitedb`, `bsondb`, `yamldb`, `memorydb`, `redisdb`, `postgresdb`, `mysqldb`, `firebasedb`, `mongodb`) |
| `--folder` | `mzrdb` | Veritabanı klasörünün yolu |
| `--file` | `mzrdb` | Uzantısız kök dosya adı |
| `--url` | — | Uzak adaptörler (`redisdb`, `postgresdb`, `mysqldb`, `mongodb`, `firebasedb`) için bağlantı URI adresi |
| `--table` | — | SQL veya MongoDB adaptörleri için tablo/koleksiyon adı |
| `--port` | `4545` | Dinleme portu (`db.setWebPanel` varsayılanı `2229`) |
| `--host` | `127.0.0.1` | Bağlanılacak IP/host adresi |
| `--password` | — | Studio arayüzü için isteğe bağlı giriş parolası |
| `--separator` | `.` | İç içe anahtar ayırıcı karakteri |
| `--key` | — | Şifreli veritabanları için AES-256-GCM parolası |
| `--readonly` | `false` | Arayüzde ekleme, düzenleme, içe aktarma ve silme işlemlerini kapatır |

```bash
# SQLite veritabanını salt okunur modda incelemek için:
npx mzrdb studio --adapter sqlitedb --folder ./mzrdb --file app --readonly
```

**Güvenlik ve Otomatik Yedek Notu:** Studio varsayılan olarak sadece `127.0.0.1` üzerinde dinler. DNS rebinding ve tarayıcı kaynaklı CSRF saldırılarına karşı `Host`, `Origin`, `Sec-Fetch-Site`, oturumluk `X-MZRDB-Token`, isteğe bağlı `HttpOnly` HMAC çerez / `Bearer` doğrulaması ve `Content-Security-Policy` korumaları yerleşiktir. `Delete All` veya `replace: true` ile `Import` çalıştırılmadan önce veritabanı boş değilse otomatik olarak `<folder>/.backups/` içine (bellek/uzak adaptörlerde sistem temp `mzrdb-backups/` klasörüne) JSON güvenlik yedeği alınır.

## MCP Sunucusu (Yapay Zekâ Ajanları İçin)
Antigravity, Claude Desktop veya Cursor üzerinden yerel veya uzak veritabanınızı sorgulayın (varsayılan olarak salt okunur):

```bash
npx mzrdb mcp --adapter multifile-jsondb --folder ./mzrdb
```