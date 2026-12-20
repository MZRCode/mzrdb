# Contributing to mzrdb
Thank you for considering contributing to **mzrdb**! Community contributions - including bug fixes, custom adapters, language packs, documentation improvements, and benchmarks - are welcome.

## Development Setup
```bash
git clone https://github.com/mzrcode/mzrdb.git
cd mzrdb
npm test
npm run benchmark
```

Requires Node.js `>=18` (Node.js `22.5+` recommended so built-in `node:sqlite` tests run automatically).

## Great Ways to Contribute

### 1. Add a Language Pack (`language/*.json`)
Create `language/<iso-code>.json` matching the keys in `language/en.json`, add the language code to `SUPPORTED_LANGUAGES` in `file/index.js` and `SupportedLanguage` in `typings/index.d.ts`, and include a short test.

### 2. Build a Custom Adapter (`adapters/`)
Extend `BaseAdapter` (`adapters/BaseAdapter.js`) and implement `get`, `set`, `delete`, `getAllData`, and `deleteAll`. All higher-level helpers (`add`, `subtract`, `push`, `unpush`, `find*`, `ensure`, `update`, `startsWith`, `TTL`, `ping`) work automatically.

### 3. Improve Docs, Tests, or Benchmarks
- Docs source lives in `docs/`.
- Unit and integration tests use Node's built-in `node:test` runner in `test/`.

## Pull Request Checklist
1. Keep backwards compatibility with `const db = require('mzrdb')` and `createDatabase()`.
2. Update `typings/index.d.ts`, `README.md`, and `llms-full.txt` if you add or change public methods.
3. Run `npm test` and confirm all tests pass.