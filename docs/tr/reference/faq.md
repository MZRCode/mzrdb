# Sık Sorulan Sorular (SSS)

### Büyük bir JSON veritabanını Node.js'te nasıl tablo dosyalarına bölerim?
`multifile-jsondb` adaptörüne geçip `db.migrate()` çağırın. Üst seviyedeki tüm nesneler (`users`, `economy`, `config`) mevcut `get`/`set` kodunuz değişmeden ayrı atomik `.json` dosyalarına bölünür.

### `mzrdb`, `quick.db` veya `better-sqlite3` gibi C++ derleme aracı gerektiriyor mu?
Hayır. `jsondb`, `multifile-jsondb` ve `memorydb` sıfır bağımlılıklı saf JavaScript'tir. Node.js 22.5+ üzerinde `sqlitedb` de yerleşik `node:sqlite` kullandığı için ek derleme gerektirmez.

### Hata mesajlarındaki Discord davet linkini kapatabilir miyim?
Evet. `createDatabase({ showSupportLink: false })` veya `db.setShowSupportLink(false)` kullanabilirsiniz.

### `transaction(fn)` hangi adaptörlerde çalışır?
Tüm adaptörlerde çalışır. `sqlitedb` ve `postgresdb` adaptörlerinde gerçek SQL `BEGIN/COMMIT/ROLLBACK` kullanır, dosya ve bellek adaptörlerinde ise hata durumunda snapshot üzerinden geri döner.