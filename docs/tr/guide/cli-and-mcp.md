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

## `mzrdb studio` (Yerel Web Arayüzü)
Tabloları ağaç görünümünde incelemek, anahtarları filtrelemek, canlı JSON renklendirmeli düzenleyiciyle veri eklemek/güncellemek ve sağ tık bağlam menüsüyle grupları yönetmek için yerel web arayüzünü başlatabilirsiniz:

```bash
npx mzrdb studio --adapter multifile-jsondb --folder ./mzrdb --port 4545
```

Ardından tarayıcınızda **`http://127.0.0.1:4545`** adresini açın.

| Bayrak | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `--adapter` | `multifile-jsondb` | Kullanılacak adaptör (`jsondb`, `multifile-jsondb`, `sqlitedb`, `bsondb`, `yamldb` vb.) |
| `--folder` | `mzrdb` | Veritabanı klasörünün yolu |
| `--file` | `mzrdb` | Uzantısız kök dosya adı |
| `--port` | `4545` | Yerel dinleme portu |
| `--separator` | `.` | İç içe anahtar ayırıcı karakteri |
| `--key` | — | Şifreli veritabanları için AES-256-GCM parolası |
| `--readonly` | `false` | Arayüzde ekleme, düzenleme ve silme işlemlerini kapatır |

```bash
# SQLite veritabanını salt okunur modda incelemek için:
npx mzrdb studio --adapter sqlitedb --folder ./mzrdb --file app --readonly
```

**Güvenlik Notu:** Studio yalnızca komutu kendiniz başlattığınızda çalışır, sadece `127.0.0.1` üzerinde dinler ve dış ağa açılmaz. DNS rebinding ile tarayıcı kaynaklı CSRF isteklerine karşı `Host`, `Origin`, `Sec-Fetch-Site`, oturumluk `X-MZRDB-Token` ve `Content-Security-Policy` korumaları yerleşiktir.

## MCP Sunucusu (Yapay Zekâ Ajanları İçin)
Antigravity, Claude Desktop veya Cursor üzerinden yerel veritabanınızı sorgulayın (varsayılan olarak salt okunur):

```bash
npx mzrdb mcp --adapter multifile-jsondb --folder ./mzrdb
```