# Frequently Asked Questions (FAQ)

### How do I split a large JSON database into separate table files in Node.js?
Switch `mzrdb` to `multifile-jsondb` and run `db.migrate()`. Each top-level object (`users`, `economy`, `config`) automatically moves into its own atomic `.json` table file without changing any `get()` or `set()` calls.

### Does mzrdb require C++ build tools like `quick.db` or `better-sqlite3`?
No. `jsondb`, `multifile-jsondb`, and `memorydb` are 100% pure JavaScript. On Node.js 22.5+, `sqlitedb` also runs with zero external installs via built-in `node:sqlite`.

### How do I switch from local JSON to MongoDB without rewriting queries?
Pass `adapter: 'mongodb'` and your `url` to `createDatabase()`, then `await` your operations. All core methods (`set`, `get`, `add`, `push`, `find*`) share the same signature.

### How do I store `0`, `false`, or empty strings safely?
`mzrdb` v1.8+ stores `0`, `false`, and `""` properly instead of rejecting falsy values, so `db.get('flag') ?? true` never resets disabled flags. Enable `noBlankData: true` if you want empty strings and `null` stripped on write.

### Can I remove Discord links from validation errors?
Yes. Pass `showSupportLink: false` in `createDatabase({ showSupportLink: false })` or call `db.setShowSupportLink(false)`.

### Does `mzrdb` support MySQL, Firebase, scoped namespaces, and an embedded web panel?
Yes. Use `adapter: 'mysqldb'` (`mysql2`) or `adapter: 'firebasedb'` (`firebase-admin`), scope prefixes with `db.path('users')`, and open the built-in admin panel directly from your app with `db.setWebPanel(true, 2229, { password })`.